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

import { groupPage } from '../../providers/agent-groups.js';
import { agentRunResult } from '../../providers/support-agents/service.js';
import {
  queueGroupBrief,
  queueInvestigationAgain,
  queueSimilar,
  type SuggestionStatus,
  writeSimilarOutcome,
} from '../../support/agent-runs.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import {
  type AgentContext,
  handleTickets,
  Id,
  IN_GROUP,
  NotFound,
  readAgents,
  tags,
  TicketParams,
  viewable,
  viewTickets,
} from './agent-context.js';
import { Page, PageSize, str, SUPPORT_DOMAIN, userIdOf } from './shared.js';
import {
  handleDenied,
  reachesTicket,
  ticketNotFound,
  ticketPolicy,
} from './ticket-access.js';
export function registerGroups({
  routes,
  root,
  database,
  authenticate,
  authorization,
  service,
}: AgentContext) {
  const GroupTicketState = ['found', 'person', 'out'] as const;
  const AgentGroupRow = z
    .object({
      id: z.string(),
      runId: z.string(),
      theme: z.string(),
      reason: z.string().meta({
        description:
          'What the group’s tickets share. Empty for a group a person just made by their word, until it is written.',
      }),
      describing: z.boolean().meta({
        description:
          'Its tickets changed and what they share is being written again: `reason` speaks of the tickets before.',
      }),
      confirmedBy: z
        .array(z.object({ id: z.string(), name: z.string() }))
        .meta({
          description:
            'The people whose word put tickets in the group. Empty where a look found every ticket.',
        }),
      at: z.iso.datetime(),
      updatedAt: z.iso.datetime().meta({
        description:
          'When its tickets last changed: a look put one in, a person said one is the same problem, or a person took one out. When it was made, where nothing has changed since.',
      }),
      lastLook: z
        .object({
          runId: z.string(),
          ticket: z.object({
            id: z.string(),
            number: z.number(),
            title: z.string(),
          }),
        })
        .nullable()
        .meta({
          description:
            'The latest look that put a ticket in the group, with the ticket it ran on: its process is read as that ticket’s, and concludes with the group as it stood then. Null once the run or the ticket is gone.',
        }),
      tickets: z.array(
        z.object({
          id: z.string(),
          number: z.number(),
          title: z.string(),
          state: z.enum(GroupTicketState).meta({
            description:
              'How it stands in the group: put there by the look (`found`), put there by a person who said a doubted ticket is the same problem (`person`), or taken out by a person (`out`).',
          }),
          decidedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
          decidedAt: z.iso.datetime().nullable(),
        }),
      ),
    })
    .meta({ ref: 'SupportAgentGroup' });

  routes.get(
    '/supportAgentGroups',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List the groups of tickets found to report one problem',
      operationId: 'listSupportAgentGroups',
      description: `The one whose tickets changed last first, each with every ticket that stands in it or was taken out of it, and by whom; all of them, or only those a person took a ticket out of. For the page of what the look for the same problem did. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': listResponse(AgentGroupRow),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({
        page: Page,
        pageSize: PageSize,
        takenOut: z.enum(['true']).optional().meta({
          description:
            'Only the groups a person took a ticket out of: where the look was wrong, which is what its rules are adjusted by.',
        }),
      }),
    ),
    async (c) => {
      const { page, pageSize, takenOut } = c.req.valid('query');
      return c.json(await groupPage(root, page, pageSize, takenOut));
    },
  );

  routes.post(
    '/tickets/:ticketId/agentGroups/:suggestionId/exclude',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary:
        'Say another ticket of a grouping does not report the same problem',
      operationId: 'excludeTicketAgentGroupMember',
      description:
        'Takes `otherTicketId` out of the grouping this ticket stands in (`suggestionId` is this ticket’s place in it): it was found to report the same problem and a person says it does not. That ticket is not put back in this grouping, and stays open to any other. It counts as the suggestion turned down, in the figures of how often what the agents found held. Requires `support.tickets` `handle` on this ticket and `view` on the other.',
      responses: {
        '200': dataResponse(z.object({ excluded: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
        '409': apiErrorResponse(
          409,
          'This ticket, or the other, is no longer in the grouping (`SUGGESTION_DECIDED`).',
        ),
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, suggestionId: Id })),
    apiValidator('json', z.strictObject({ otherTicketId: Id })),
    async (c) => {
      const { ticketId, suggestionId } = c.req.valid('param');
      const { otherTicketId } = c.req.valid('json');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      // Only a ticket this person may open: whether it stands in the group is not learnt, or changed, from here.
      await viewable(root, c, otherTicketId);
      const me = userIdOf(c);
      const excluded = await database.transaction(async (tx) => {
        const place = await tx.query
          .selectFrom('supportAgentSuggestions')
          .select(['status', 'value'])
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'linkTask')
          .executeTakeFirst();
        if (!place) throw ticketNotFound(ticketId);
        const result =
          (IN_GROUP as readonly string[]).includes(str(place.status)) &&
          otherTicketId !== ticketId
            ? await tx.query
                .updateTable('supportAgentSuggestions')
                .set({
                  status: 'rejected' satisfies SuggestionStatus,
                  decidedById: me,
                  decidedAt: new Date(),
                })
                .where('action', '=', 'linkTask')
                .where('value', '=', str(place.value))
                .where('ticketId', '=', otherTicketId)
                .where('status', 'in', [...IN_GROUP])
                .execute()
            : { updatedCount: 0 };
        if (result.updatedCount !== 1)
          throw new ApiError({
            status: 'ABORTED',
            reason: 'SUGGESTION_DECIDED',
            domain: SUPPORT_DOMAIN,
            message: 'That ticket is no longer in the grouping.',
          });
        // One ticket fewer: what the others share is written again.
        await queueGroupBrief(tx, str(place.value), new Date(), me);
        return true;
      });
      // What the others share is written again now, not at the next check.
      if (excluded) service().kick();
      return c.json({ data: { excluded } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentGroups/:suggestionId/leave',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Say this ticket does not report the problem of its grouping',
      operationId: 'leaveTicketAgentGroup',
      description:
        'Takes this ticket out of the grouping it stands in (`suggestionId` is its place in it), leaving the other tickets together: for the ticket that is the odd one of several, where taking the others out one by one would part tickets that do report one problem. The ticket is not put back in this grouping, and stays open to any other. It counts as one judgement turned down. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ left: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
        '409': apiErrorResponse(
          409,
          'This ticket is no longer in the grouping (`SUGGESTION_DECIDED`).',
        ),
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, suggestionId: Id })),
    async (c) => {
      const { ticketId, suggestionId } = c.req.valid('param');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const me = userIdOf(c);
      await database.transaction(async (tx) => {
        const result = await tx.query
          .updateTable('supportAgentSuggestions')
          .set({
            status: 'rejected' satisfies SuggestionStatus,
            decidedById: me,
            decidedAt: new Date(),
          })
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'linkTask')
          .where('status', 'in', [...IN_GROUP])
          .execute();
        if (result.updatedCount === 1) {
          // The others stay together, one ticket fewer: what they share is written again.
          const left = await tx.query
            .selectFrom('supportAgentSuggestions')
            .select('value')
            .where('id', '=', suggestionId)
            .executeTakeFirst();
          if (left) await queueGroupBrief(tx, str(left.value), new Date(), me);
          return;
        }
        const place = await tx.query
          .selectFrom('supportAgentSuggestions')
          .select('id')
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'linkTask')
          .executeTakeFirst();
        if (!place) throw ticketNotFound(ticketId);
        throw new ApiError({
          status: 'ABORTED',
          reason: 'SUGGESTION_DECIDED',
          domain: SUPPORT_DOMAIN,
          message: 'This ticket is no longer in the grouping.',
        });
      });
      service().kick();
      return c.json({ data: { left: true } });
    },
  );

  const maybeSameDecided = () =>
    new ApiError({
      status: 'ABORTED',
      reason: 'SUGGESTION_DECIDED',
      domain: SUPPORT_DOMAIN,
      message: 'That ticket is no longer in doubt.',
    });

  routes.post(
    '/tickets/:ticketId/agentMaybeSame/:suggestionId/confirm',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Say a ticket the look doubted reports the same problem',
      operationId: 'confirmTicketAgentMaybeSame',
      description:
        'A look was not sure the ticket `suggestionId` names reports the same problem as this one, and a person says it does: the two are put together, in the group either stands in already or a new one, for everyone who may see them. A ticket of the two that a person took out of the other’s group is put back by it: the later word stands. It is a person’s word, so a later look that doubts it again does not take either out, and it counts as the doubt answered yes in the figures. Requires `support.tickets` `handle` on this ticket and `view` on the other.',
      responses: {
        '200': dataResponse(z.object({ confirmed: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
        '409': apiErrorResponse(
          409,
          'Already answered, or overtaken by a later look (`SUGGESTION_DECIDED`); or the two stand in groups that cannot be made one, because a person took another ticket of one out of the other (`GROUP_REFUSED`).',
        ),
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, suggestionId: Id })),
    async (c) => {
      const { ticketId, suggestionId } = c.req.valid('param');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const me = userIdOf(c);
      const policy = await ticketPolicy(c.get('authz'), 'view');
      if (!policy) throw ticketNotFound(ticketId);
      await database.transaction(async (tx) => {
        const doubt = await tx.query
          .selectFrom('supportAgentSuggestions')
          .select(['runId', 'value', 'reason', 'status'])
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'maybeSame')
          .executeTakeFirst();
        if (!doubt) throw ticketNotFound(ticketId);
        if (doubt.status !== 'pending') throw maybeSameDecided();
        const otherId = str(doubt.value);
        // Only a ticket this person may open: its existence is not learnt, or acted on, from here.
        const [other] = (await tx
          .repository('tickets')
          .withPolicy(policy)
          .findMany({
            filter: (f) => f.string('id').eq(otherId),
          })) as readonly Record<string, unknown>[];
        if (!other || other.mergedIntoId) throw ticketNotFound(ticketId);
        const run = await tx.query
          .selectFrom('supportAgentRuns')
          .select('result')
          .where('id', '=', str(doubt.runId))
          .executeTakeFirst();
        const theme = str(
          (
            agentRunResult(run?.result)?.unsure as
              { theme?: unknown } | undefined
          )?.theme,
        );
        const now = new Date();
        // Answered first: writing the group drops what is still unanswered between its tickets, and this answer is
        // to be kept. A refusal below undoes it with the rest of the transaction.
        await tx.query
          .updateTable('supportAgentSuggestions')
          .set({
            status: 'accepted' satisfies SuggestionStatus,
            decidedById: me,
            decidedAt: now,
          })
          .where('id', '=', suggestionId)
          .execute();
        const written = await writeSimilarOutcome(
          tx,
          str(doubt.runId),
          ticketId,
          {
            // The look's name for the problem; an older run kept none, and the other ticket's title stands in.
            theme: theme || str(other.title),
            // No description of the look's: what it wrote was why it was not sure, which a person's word answers.
            // Until the two are described anew (`queueGroupBrief`), the card says who said so in its place.
            reason: '',
            ticketIds: [otherId],
            confidence: 'certain',
          },
          now,
          me,
        );
        if (!written) {
          // Nothing to write when the two stand together by now. Otherwise their two groups could not be made one: a
          // person took another ticket of one out of the other, which this word about these two does not take back.
          const places = await tx.query
            .selectFrom('supportAgentSuggestions')
            .select(['ticketId', 'value'])
            .where('action', '=', 'linkTask')
            .where('status', 'in', [...IN_GROUP])
            .where('ticketId', 'in', [ticketId, otherId])
            .execute();
          const together =
            places.length === 2 && places[0].value === places[1].value;
          if (!together)
            throw new ApiError({
              status: 'ABORTED',
              reason: 'GROUP_REFUSED',
              domain: SUPPORT_DOMAIN,
              message:
                'These tickets stand in two groups a person keeps apart: another ticket of one was taken out of the other.',
            });
        }
      });
      service().kick();
      return c.json({ data: { confirmed: true } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentMaybeSame/:suggestionId/dismiss',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Say a ticket the look doubted does not report the same problem',
      operationId: 'dismissTicketAgentMaybeSame',
      description:
        'A look was not sure the ticket `suggestionId` names reports the same problem as this one, and a person says it does not. It is remembered: no later look, on either ticket, names the two together again, sure or not. It counts as the doubt answered no in the figures. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ dismissed: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
        '409': apiErrorResponse(
          409,
          'Already answered, or overtaken by a later look (`SUGGESTION_DECIDED`).',
        ),
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, suggestionId: Id })),
    async (c) => {
      const { ticketId, suggestionId } = c.req.valid('param');
      await viewable(root, c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const me = userIdOf(c);
      await database.transaction(async (tx) => {
        const result = await tx.query
          .updateTable('supportAgentSuggestions')
          .set({
            status: 'rejected' satisfies SuggestionStatus,
            decidedById: me,
            decidedAt: new Date(),
          })
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'maybeSame')
          .where('status', '=', 'pending')
          .execute();
        if (result.updatedCount === 1) return;
        const doubt = await tx.query
          .selectFrom('supportAgentSuggestions')
          .select('id')
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'maybeSame')
          .executeTakeFirst();
        if (!doubt) throw ticketNotFound(ticketId);
        throw maybeSameDecided();
      });
      return c.json({ data: { dismissed: true } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentSimilar',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      tags,
      summary: 'Look for other tickets reporting the same problem',
      operationId: 'findTicketAgentSimilar',
      description:
        'Queues one look for other recent tickets, open or finished, that report the same problem as this one, on the word of whoever asks, unless one is on its way. A new ticket is looked at by itself as it comes in; this is for a ticket whose problem became clear only later. Requires `support.tickets` `view` on this ticket. Answers whether one was queued; read what it found from `agentInsights`.',
      responses: {
        '200': dataResponse(z.object({ queued: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      await viewable(root, c, ticketId);
      const queued = await queueSimilar(root(), ticketId, new Date(), {
        personId: userIdOf(c),
      });
      // Whoever asked is looking at the page: taken up without waiting for the schedule.
      if (queued) service().kick();
      return c.json({ data: { queued } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentInvestigation',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      tags,
      summary: 'Investigate a ticket again',
      operationId: 'investigateTicketAgain',
      description:
        'Queues one investigation of the ticket on the word of whoever asks, read under their own grants, unless one is on its way: for a ticket whose customer said more since it was looked into, one a colleague entered, or one that came in before investigation was on. A ticket a customer sends is investigated by itself as it comes in, after its triage and its look for the same problem. It writes a new internal note and leaves the earlier one. Requires `support.tickets` `view` on this ticket. Answers whether one was queued, false too while investigation is off or no model is chosen; read what it found from `agentInsights`.',
      responses: {
        '200': dataResponse(z.object({ queued: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      await viewable(root, c, ticketId);
      const queued = await queueInvestigationAgain(
        root(),
        ticketId,
        new Date(),
        userIdOf(c),
      );
      // Whoever asked is looking at the page: taken up without waiting for the schedule.
      if (queued) service().kick();
      return c.json({ data: { queued } });
    },
  );
}
