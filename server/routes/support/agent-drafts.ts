import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import { z } from 'zod';

import { draftView } from '../../providers/agent-draft.js';
import {
  AGENT_RUN_STATUSES,
  customerTrustOf,
  HELD_REASONS,
  REPLY_ACTIONS,
  type SuggestionStatus,
} from '../../support/agent-runs.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import { readSetting } from '../../support/settings.js';
import { sortableId } from '../../support/ticket-rows.js';
import {
  type AgentContext,
  Citation,
  handleTickets,
  Id,
  NotFound,
  readAgents,
  tags,
  TicketParams,
  viewable,
  viewTickets,
} from './agent-context.js';
import { SUPPORT_DOMAIN, userIdOf } from './shared.js';
import {
  handleDenied,
  reachesTicket,
  ticketNotFound,
} from './ticket-access.js';
export function registerDrafts({
  routes,
  root,
  database,
  authenticate,
  authorization,
  service,
}: AgentContext) {
  const readDraft = async (ticketId: string, runId: string) => {
    const draft = await draftView(root, ticketId, runId);
    if (!draft) throw ticketNotFound(ticketId);
    return draft;
  };
  const DraftView = z
    .object({
      id: z.string(),
      trigger: z.string().nullable(),
      authorizedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
      kind: z.enum(['draft', 'reply', 'followUp']).meta({
        description:
          'Asked for by a person, prepared when the customer wrote, or a follow-up once a task was done.',
      }),
      level: z.enum(['suggest', 'auto']).nullable().meta({
        description:
          'For a reply the customer agent prepared: its level then, on trial (`suggest`) or sending by itself (`auto`), where this one was held for a person. Null for any other draft.',
      }),
      held: z.enum(HELD_REASONS).nullable().meta({
        description:
          'For a reply the customer agent prepared: why it would not, or did not, go out by itself. On trial only its words give one (`notGrounded`, `askedBefore`); sending adds the figures falling short (`trust`) and a person having answered (`personReplied`). Null where it would have gone, and for any other draft.',
      }),
      taskTitle: z.string().nullable().meta({
        description: 'For a follow-up, the task it reports on.',
      }),
      approval: z
        .object({
          number: z.number(),
          status: z.enum(['approved', 'rejected']),
        })
        .nullable()
        .meta({
          description:
            'For a follow-up, the approval whose decision it reports.',
        }),
      status: z.enum(AGENT_RUN_STATUSES),
      failureCode: z.string().nullable(),
      finishedAt: z.iso.datetime().nullable().meta({
        description: 'When it was written; null while it is still running.',
      }),
      stale: z.boolean(),
      draft: z
        .object({
          text: z.string(),
          answerable: z.boolean(),
          courtesy: z.boolean().meta({
            description:
              'It only answers a greeting, thanks or an acknowledgement, and needs no source.',
          }),
          asks: z.boolean().meta({
            description:
              'It only asks the customer for what the team needs to answer, and needs no source.',
          }),
          gap: z.string().nullable(),
          citations: z.array(Citation),
          basis: z
            .object({
              investigationRunId: z.string(),
              at: z.string().nullable(),
            })
            .optional()
            .meta({
              description:
                'The investigation the draft was written to agree with, whenever one was given to it, also when it was already out of date. Whether it is out of date now is `agentInsights.investigation.stale`.',
            }),
          solvedBefore: z
            .array(z.object({ id: z.string(), number: z.number() }))
            .optional()
            .meta({
              description:
                'The done tickets reporting the same problem whose last replies the draft was shown, when it was shown any. A ticket the viewer may not open still opens only to who may see it.',
            }),
        })
        .nullable(),
    })
    .meta({ ref: 'SupportTicketAgentDraft' });
  routes.post(
    '/tickets/:ticketId/agentDrafts',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Ask an agent to draft a reply',
      operationId: 'createTicketAgentDraft',
      description:
        'Queues a draft on the word of whoever asks, reading the knowledge base as them. Requires `support.tickets` `handle` on this ticket. Nothing is sent: read it from `GET …/agentDrafts/{runId}`.',
      responses: {
        '200': dataResponse(DraftView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The agents are off (`AGENT_OFF`), or drafting a reply is (`AGENT_DRAFT_OFF`).',
        ),
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const setting = await readSetting(root(), 'agent');
      if (!setting.values.enabled)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'AGENT_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'The agents are off.',
        });
      if (setting.values.draft === 'off')
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'AGENT_DRAFT_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'Drafting a reply is turned off.',
        });
      const now = new Date();
      const id = sortableId();
      await root()
        .query.insertInto('supportAgentRuns')
        .values({
          id,
          capability: 'draft',
          ticketId,
          status: 'queued',
          trigger: 'person',
          settingVersion: setting.version,
          authorizedById: userIdOf(c),
          attempts: 0,
          nextAttemptAt: now,
          createdAt: now,
        })
        .execute();
      service().kick();
      return c.json({ data: await readDraft(ticketId, id) });
    },
  );

  routes.get(
    '/tickets/:ticketId/agentDrafts/:runId',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Read a drafted reply',
      operationId: 'getTicketAgentDraft',
      description: 'Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': dataResponse(DraftView),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, runId: Id })),
    async (c) => {
      const { ticketId, runId } = c.req.valid('param');
      await viewable(root, c, ticketId);
      return c.json({ data: await readDraft(ticketId, runId) });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentDrafts/:runId/reject',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Set a drafted reply aside',
      operationId: 'rejectTicketAgentDraft',
      description: 'Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ rejected: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, runId: Id })),
    async (c) => {
      const { ticketId, runId } = c.req.valid('param');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const { updatedCount } = await root()
        .query.updateTable('supportAgentSuggestions')
        .set({
          status: 'rejected' satisfies SuggestionStatus,
          decidedById: userIdOf(c),
          decidedAt: new Date(),
        })
        .where('runId', '=', runId)
        .where('ticketId', '=', ticketId)
        .where('action', 'in', [...REPLY_ACTIONS])
        .where('status', '=', 'pending')
        .execute();
      return c.json({ data: { rejected: updatedCount === 1 } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentReplies/:runId/flag',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Mark a reply the agent sent as wrong',
      operationId: 'flagTicketAgentReply',
      description:
        'Requires `support.tickets` `handle` on this ticket. The reply stays with the customer; it counts against the customer agent’s figures, which decide whether it keeps sending.',
      responses: {
        '200': dataResponse(z.object({ flagged: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, runId: Id })),
    async (c) => {
      const { ticketId, runId } = c.req.valid('param');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const { updatedCount } = await root()
        .query.updateTable('supportAgentSuggestions')
        .set({
          status: 'rejected' satisfies SuggestionStatus,
          decidedById: userIdOf(c),
          decidedAt: new Date(),
        })
        .where('runId', '=', runId)
        .where('ticketId', '=', ticketId)
        .where('action', '=', 'customerReply')
        .where('status', '=', 'sent' satisfies SuggestionStatus)
        .execute();
      return c.json({ data: { flagged: updatedCount === 1 } });
    },
  );

  routes.delete(
    '/tickets/:ticketId/agentReplies/:runId/flag',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Take back marking a reply the agent sent as wrong',
      operationId: 'unflagTicketAgentReply',
      description:
        'Requires `support.tickets` `handle` on this ticket. A reply a person marked wrong stands again, and no longer counts against the customer agent’s figures; one followed by the customer asking for a person is not changed, since nobody marked it. Answers whether it was marked and now is not.',
      responses: {
        '200': dataResponse(z.object({ unflagged: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, runId: Id })),
    async (c) => {
      const { ticketId, runId } = c.req.valid('param');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const { updatedCount } = await root()
        .query.updateTable('supportAgentSuggestions')
        .set({
          status: 'sent' satisfies SuggestionStatus,
          decidedById: null,
          decidedAt: null,
        })
        .where('runId', '=', runId)
        .where('ticketId', '=', ticketId)
        .where('action', '=', 'customerReply')
        .where('status', '=', 'rejected' satisfies SuggestionStatus)
        .where('decidedById', 'is not', null)
        .execute();
      return c.json({ data: { unflagged: updatedCount === 1 } });
    },
  );

  routes.get(
    '/supportAgentTrust',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Whether the customer agent may send',
      operationId: 'getSupportAgentTrust',
      description: `The latest decided customer replies against the bar in the \`agent\` settings: drafts sent unchanged count for it, drafts changed or set aside, sent replies marked wrong and replies followed by a handover count against it. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(
          z
            .object({
              sample: z.number().int(),
              unchangedPercent: z.number().int(),
              decided: z.number().int(),
              unchanged: z.number().int(),
              met: z.boolean(),
            })
            .meta({ ref: 'SupportAgentTrust' }),
        ),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const { values } = await readSetting(root(), 'agent');
      return c.json({
        data: await customerTrustOf(root(), values.customerTrust),
      });
    },
  );

  routes.get(
    '/supportAgentSkills',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Where the agents’ skills are in the skill library',
      operationId: 'listSupportAgentSkills',
      description:
        'The skills this application put in the skill library, each by the name the agents follow it under with the library’s id it was given and the name the library shows it under, so the Agent settings can link what an agent does to the method it follows and name it as the library does. A skill deleted from the library since is not listed. Requires `support.agent` `read`.',
      responses: {
        '200': dataResponse(
          z
            .array(
              z.object({
                slug: z.string(),
                skillId: z.string(),
                name: z.string().meta({
                  description: 'The name the skill library shows it under.',
                }),
              }),
            )
            .meta({ ref: 'SupportAgentSkills' }),
        ),
        ...apiErrorResponses,
      },
    }),
    async (c) => c.json({ data: await service().skillPlaces() }),
  );
}
