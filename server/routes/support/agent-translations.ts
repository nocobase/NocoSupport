import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import { z } from 'zod';

import { ReplyTranslationFailed } from '../../providers/support-agents/service.js';
import { foundCustomerLanguage } from '../../providers/support-agents/translate.js';
import { MAILBOX_SETTINGS } from '../../providers/support-mail/contracts.js';
import { ACK_LANGUAGES, AckTexts } from '../../support/acknowledgements.js';
import { queueTranslation } from '../../support/agent-runs.js';
import { wordsLanguage } from '../../support/im-auto-replies.js';
import { WEB_FORM_SETTINGS } from '../../support/resources.js';
import { agentWorking, readSetting } from '../../support/settings.js';
import {
  type AgentContext,
  handleTickets,
  Id,
  NotFound,
  tags,
  TicketParams,
  viewable,
  viewTickets,
} from './agent-context.js';
import { str, SUPPORT_DOMAIN, userIdOf } from './shared.js';
import { handleDenied, reachesTicket } from './ticket-access.js';
export function registerTranslations({
  routes,
  root,
  database,
  authenticate,
  authorization,
  service,
}: AgentContext) {
  routes.get(
    '/tickets/:ticketId/translations',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'What the customer wrote on a ticket, translated',
      operationId: 'listTicketTranslations',
      description:
        'What colleagues had translated of the ticket’s description (`sourceKey` `ticket`; older ones carry its title too), its title (`title`) and its customer messages, one item for each language a piece was translated into (`targetLanguage`; the team’s working language unless they chose another), kept for everyone, with the language the customer wrote it in, for the staff timeline. Nothing is translated until asked for (`POST …/translations/:sourceKey`). Only pieces in another language than the team’s carry a translation; one on its way is `pending`. Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': listResponse(
          z.object({
            sourceKey: z.string(),
            runId: z.string().nullable(),
            trigger: z.string().nullable(),
            authorizedBy: z
              .object({ id: z.string(), name: z.string() })
              .nullable(),
            state: z.enum(['pending', 'ready', 'failed']),
            targetLanguage: z.string().meta({
              description:
                'The language it is translated into: the team’s working language unless the colleague who asked chose another.',
            }),
            language: z.string().nullable(),
            title: z.string().nullable(),
            text: z.string().nullable(),
          }),
          z.object({
            enabled: z.boolean().meta({
              description: 'Whether translating is on.',
            }),
            teamLanguage: z.string(),
            customerLanguage: z.string().nullable().meta({
              description:
                'The language the reply box starts in: the one found in what the customer wrote, or asked for by them; before anything was translated, told from their latest message by its script and words, with no model. A language a person chose for the ticket (`PUT …/customerLanguage`) is not it: the box starts from the customer each time, and a colleague chooses another for one reply there.',
            }),
            customerLanguageSource: z
              .enum(['detected', 'requested'])
              .nullable()
              .meta({
                description:
                  'Whether that language was found in what the customer wrote or asked for by them.',
              }),
          }),
        ),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const ticket = await viewable(root, c, ticketId);
      const { values } = await readSetting(root(), 'agent');
      const works = await agentWorking(root(), values);
      const team = values.workingLanguage;
      const [rows, runs] = await Promise.all([
        // Every language a piece was translated into; the latest of each is the one shown.
        root()
          .query.selectFrom('supportTranslations')
          .selectAll()
          .where('ticketId', '=', ticketId)
          .orderBy('id')
          .execute(),
        root()
          .query.selectFrom('supportAgentRuns')
          .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
          .select([
            'supportAgentRuns.id as id',
            'sourceEntryId',
            'targetLanguage',
            'status',
            'trigger',
            'authorizedById',
            'user.name as authorizedByName',
          ])
          .where('ticketId', '=', ticketId)
          .where('capability', '=', 'translate')
          .orderBy('supportAgentRuns.id')
          .execute(),
      ]);
      // Each piece in each language it was translated into, kept for everyone, so a colleague who chooses a language
      // already asked for reads it rather than asking the model again. The latest run of each piece and language says
      // whether one is on its way or the last one failed.
      const keyOf = (sourceKey: string, target: string) =>
        `${sourceKey}\u0000${target}`;
      const latest = new Map<
        string,
        { sourceKey: string; target: string; status: string }
      >();
      for (const run of runs) {
        const sourceKey = str(run.sourceEntryId) || 'ticket';
        const target = str(run.targetLanguage) || team;
        latest.set(keyOf(sourceKey, target), {
          sourceKey,
          target,
          status: str(run.status),
        });
      }
      const items = new Map<
        string,
        {
          sourceKey: string;
          state: 'pending' | 'ready' | 'failed';
          targetLanguage: string;
          language: string | null;
          title: string | null;
          text: string | null;
        }
      >();
      const shown = new Map<string, (typeof rows)[number]>();
      for (const row of rows) {
        const key = keyOf(str(row.sourceKey), str(row.targetLanguage));
        shown.set(key, row);
        items.set(key, {
          sourceKey: str(row.sourceKey),
          state: 'ready',
          targetLanguage: str(row.targetLanguage),
          language: str(row.language) || null,
          title: str(row.title) || null,
          text: str(row.text) || null,
        });
      }
      for (const [key, { sourceKey, target, status }] of latest) {
        const state =
          status === 'queued' || status === 'running'
            ? 'pending'
            : status === 'failed' && !items.has(key)
              ? 'failed'
              : null;
        if (state)
          items.set(key, {
            ...(items.get(key) ?? {
              sourceKey,
              targetLanguage: target,
              language: null,
              title: null,
              text: null,
            }),
            state,
          });
      }
      const detectLanguage = async () => {
        const source = str(ticket.customerLanguageSource);
        // What the customer's messages say, not what a person chose for the ticket: the reply box starts from the customer.
        let found =
          source === 'person'
            ? await foundCustomerLanguage(root(), ticketId)
            : {
                customerLanguage: str(ticket.customerLanguage) || null,
                customerLanguageSource:
                  source === 'detected' || source === 'requested'
                    ? source
                    : null,
              };
        // Nothing translated yet, as nothing is until a colleague asks: told with no model from the customer's latest
        // message, or the description when that is too short to tell, so the reply box still knows to offer translating.
        if (!found.customerLanguage) {
          const latest = await root()
            .query.selectFrom('ticketEntries')
            .select('content')
            .where('ticketId', '=', ticketId)
            .where('type', '=', 'customerMessage')
            .where('deletedAt', 'is', null)
            .orderBy('at', 'desc')
            .limit(1)
            .executeTakeFirst();
          const guessed =
            wordsLanguage(str(latest?.content)) ??
            wordsLanguage(str(ticket.description));
          if (guessed)
            found = {
              customerLanguage: guessed,
              customerLanguageSource: 'detected',
            };
        }
        return found;
      };
      const found = await detectLanguage();
      return c.json({
        data: [...items.entries()].map(([key, item]) => {
          const saved = shown.get(key);
          const run = saved?.runId
            ? runs.find((run) => run.id === saved.runId)
            : [...runs]
                .reverse()
                .find(
                  (run) =>
                    (str(run.sourceEntryId) || 'ticket') === item.sourceKey &&
                    (str(run.targetLanguage) || team) === item.targetLanguage,
                );
          return {
            ...item,
            runId: str(run?.id) || null,
            trigger: str(run?.trigger) || null,
            authorizedBy: run?.authorizedById
              ? { id: str(run.authorizedById), name: str(run.authorizedByName) }
              : null,
          };
        }),
        meta: {
          enabled: works && values.translate === 'on',
          teamLanguage: team,
          ...found,
        },
      });
    },
  );

  routes.put(
    '/tickets/:ticketId/customerLanguage',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Choose the language to answer a ticket’s customer in',
      operationId: 'setTicketCustomerLanguage',
      description:
        'A person’s choice stands over what is found in what the customer writes, until it is cleared with `null`, when the language is found again. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(
          z.object({
            customerLanguage: z.string().nullable(),
            customerLanguageSource: z
              .enum(['detected', 'requested', 'person'])
              .nullable(),
          }),
        ),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator(
      'json',
      z.strictObject({
        language: z
          .string()
          .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u)
          .max(16)
          .nullable(),
      }),
    ),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { language } = c.req.valid('json');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const values = language
        ? {
            customerLanguage: language,
            customerLanguageSource: 'person' as const,
          }
        : await foundCustomerLanguage(root(), ticketId);
      await root()
        .query.updateTable('tickets')
        .set(values)
        .where('id', '=', ticketId)
        .execute();
      return c.json({ data: values });
    },
  );

  routes.post(
    '/tickets/:ticketId/replyTranslation',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Translate a reply into the customer’s language',
      operationId: 'translateTicketReply',
      description:
        'Translates what the caller wrote into `language` while they wait, for them to check before they send it; nothing is sent. Recorded as an agent run on their word. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ runId: z.string(), text: z.string() })),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The agents or translating are off (`AGENT_OFF`), or no model is chosen (`AGENT_MODEL_REQUIRED`).',
        ),
        '404': NotFound,
        '503': apiErrorResponse(
          503,
          'The model did not translate it (`TRANSLATION_FAILED`); asking again may do.',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator(
      'json',
      z.strictObject({
        text: z.string().trim().min(1).max(30000),
        language: z
          .string()
          .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u)
          .max(16),
      }),
    ),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { text, language } = c.req.valid('json');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      try {
        return c.json({
          data: await service().translateReply({
            ticketId,
            authorizedById: userIdOf(c),
            text,
            target: language,
          }),
        });
      } catch (error) {
        if (!(error instanceof ReplyTranslationFailed)) throw error;
        if (error.code === 'agentDisabled' || error.code === 'config')
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason:
              error.code === 'config' ? 'AGENT_MODEL_REQUIRED' : 'AGENT_OFF',
            domain: SUPPORT_DOMAIN,
            message: 'Translating is not available.',
          });
        throw new ApiError({
          status: 'UNAVAILABLE',
          reason: 'TRANSLATION_FAILED',
          domain: SUPPORT_DOMAIN,
          message: 'The reply could not be translated.',
        });
      }
    },
  );

  routes.get(
    '/tickets/:ticketId/textTranslations',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Which of what the agents wrote is kept translated',
      operationId: 'listTicketTextTranslations',
      description:
        'The languages what the agents wrote on the ticket is kept translated into, by the SHA-256 of the words (hex), so the page can mark them in the translate menu; the translations themselves are read with `POST …/textTranslations`, which reads a kept one with no model call. Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': listResponse(
          z.object({ textHash: z.string(), targetLanguage: z.string() }),
        ),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      await viewable(root, c, ticketId);
      const rows = await root()
        .query.selectFrom('supportTextTranslations')
        .select(['textHash', 'targetLanguage'])
        .where('ticketId', '=', ticketId)
        .orderBy('id')
        .execute();
      return c.json({
        data: rows.map((row) => ({
          textHash: str(row.textHash),
          targetLanguage: str(row.targetLanguage),
        })),
      });
    },
  );

  routes.post(
    '/tickets/:ticketId/textTranslations',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Translate what the agents wrote, to read',
      operationId: 'translateTicketText',
      description:
        'Translates what the agents wrote on the ticket (a draft, a handover’s note, a reply they sent, a summary) into `language` for the caller to read, while they wait; nothing they wrote changes. Kept by the words and the language: asking again for the same reads the kept translation with no model call (`kept`), unless `again` asks for a new one. A translation is recorded as an agent run on the caller’s word. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(
          z.object({
            runId: z.string().nullable(),
            text: z.string(),
            kept: z.boolean(),
            unchanged: z.boolean().optional().meta({
              description:
                'The words came back as they were: they are already in `language`, and nothing is kept.',
            }),
          }),
        ),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The agents or translating are off (`AGENT_OFF`), or no model is chosen (`AGENT_MODEL_REQUIRED`).',
        ),
        '404': NotFound,
        '503': apiErrorResponse(
          503,
          'The model did not translate it (`TRANSLATION_FAILED`); asking again may do.',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator(
      'json',
      z.strictObject({
        text: z.string().trim().min(1).max(30000),
        language: z
          .string()
          .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u)
          .max(16),
        again: z.boolean().optional(),
      }),
    ),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { text, language, again } = c.req.valid('json');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      try {
        return c.json({
          data: await service().translateText({
            ticketId,
            authorizedById: userIdOf(c),
            text,
            target: language,
            again,
          }),
        });
      } catch (error) {
        if (!(error instanceof ReplyTranslationFailed)) throw error;
        if (error.code === 'agentDisabled' || error.code === 'config')
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason:
              error.code === 'config' ? 'AGENT_MODEL_REQUIRED' : 'AGENT_OFF',
            domain: SUPPORT_DOMAIN,
            message: 'Translating is not available.',
          });
        throw new ApiError({
          status: 'UNAVAILABLE',
          reason: 'TRANSLATION_FAILED',
          domain: SUPPORT_DOMAIN,
          message: 'It could not be translated.',
        });
      }
    },
  );

  routes.post(
    '/tickets/:ticketId/translations/:sourceKey',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Translate what the customer wrote',
      operationId: 'translateTicketMessage',
      description:
        'Queues the translation of the ticket’s description (`sourceKey` `ticket`), its title (`title`) or of one customer message (its entry id) into `language`, the team’s working language when it is left out: nothing is translated until a colleague asks. Asking again, as when it failed or reads poorly, translates it once more, the earlier translation standing while it is on its way. Nothing is queued twice. Recorded as an agent run. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(
          z.object({
            sourceKey: z.string(),
            state: z.literal('pending'),
          }),
        ),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The agents or translating are off (`AGENT_OFF`).',
        ),
        '404': apiErrorResponse(
          404,
          'The ticket does not exist (`TICKET_NOT_FOUND`), or the message is not one of its customer’s (`MESSAGE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator(
      'param',
      TicketParams.extend({
        sourceKey: z.union([z.literal('ticket'), z.literal('title'), Id]),
      }),
    ),
    // In the query, so asking with no body at all, as for the team's language, stays as it was.
    apiValidator(
      'query',
      z.object({
        language: z
          .string()
          .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u)
          .optional()
          .meta({
            description:
              'A BCP 47 tag to translate into; the team’s working language when left out.',
          }),
      }),
    ),
    async (c) => {
      const { ticketId, sourceKey } = c.req.valid('param');
      const { language } = c.req.valid('query');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      // The title is named on its run as the source entry, as no entry is it.
      const entryId = sourceKey === 'ticket' ? null : sourceKey;
      if (entryId && entryId !== 'title') {
        const entry = await root()
          .query.selectFrom('ticketEntries')
          .select('type')
          .where('id', '=', entryId)
          .where('ticketId', '=', ticketId)
          .executeTakeFirst();
        if (entry?.type !== 'customerMessage')
          throw new ApiError({
            status: 'NOT_FOUND',
            reason: 'MESSAGE_NOT_FOUND',
            domain: SUPPORT_DOMAIN,
            message: 'The customer message does not exist on this ticket.',
          });
      }
      const queued = await database.transaction((tx) =>
        queueTranslation(
          tx,
          ticketId,
          entryId,
          new Date(),
          userIdOf(c),
          language ?? null,
        ),
      );
      if (!queued)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'AGENT_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'Translating is off.',
        });
      service().kick();
      return c.json({ data: { sourceKey, state: 'pending' as const } });
    },
  );

  routes.post(
    '/supportAcknowledgements/translate',
    authenticate,
    authorization,
    describeRoute({
      tags,
      summary: 'Translate an acknowledgement into the other languages',
      operationId: 'translateSupportAcknowledgement',
      description: `A new ticket's acknowledgement as a person changed it in \`language\`, translated into each of the other languages it is kept in, for them to check before they save it; nothing is saved. A language the model did not translate is listed in \`failed\`. Requires \`${MAILBOX_SETTINGS}\` \`update\` for a mailbox's (\`kind\` \`mail\`), \`${WEB_FORM_SETTINGS}\` \`update\` for the web form's, and the channel's settings \`update\` (\`support.<channel>\`) for a group channel's automatic replies (\`kind\` \`channel\`, with \`channel\`).`,
      responses: {
        '200': dataResponse(
          z.object({
            texts: AckTexts,
            failed: z.array(z.enum(ACK_LANGUAGES)),
          }),
        ),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The agents are off (`AGENT_OFF`), or no model is chosen (`AGENT_MODEL_REQUIRED`).',
        ),
      },
    }),
    apiValidator(
      'json',
      z.strictObject({
        kind: z.enum(['mail', 'webForm', 'channel']),
        // Whose automatic replies, for `channel`.
        channel: z
          .enum(['feishu', 'slack', 'discord', 'teams', 'whatsapp', 'wechat'])
          .optional(),
        language: z.enum(ACK_LANGUAGES),
        text: z.string().trim().min(1).max(10000),
      }),
    ),
    async (c) => {
      const { kind, channel, language, text } = c.req.valid('json');
      if (kind === 'channel' && !channel)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'CHANNEL_REQUIRED',
          domain: SUPPORT_DOMAIN,
          message: 'Name the channel whose automatic reply this is.',
          fieldViolations: [
            {
              field: 'channel',
              reason: 'CHANNEL_REQUIRED',
              description: 'Required with kind channel.',
            },
          ],
        });
      await c.get('authz').require({
        resource: {
          type: 'resource',
          id:
            kind === 'mail'
              ? MAILBOX_SETTINGS
              : kind === 'webForm'
                ? WEB_FORM_SETTINGS
                : `support.${channel}`,
        },
        action: 'update',
      });
      try {
        const result = await service().translateAcknowledgementText({
          text,
          targets: ACK_LANGUAGES.filter((other) => other !== language),
        });
        return c.json({ data: result });
      } catch (error) {
        if (!(error instanceof ReplyTranslationFailed)) throw error;
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason:
            error.code === 'config' ? 'AGENT_MODEL_REQUIRED' : 'AGENT_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'Translating is not available.',
        });
      }
    },
  );
}
