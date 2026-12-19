import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import { z } from 'zod';
import { nextStepOf, summaryOf } from '../../support/ai-state.js';

import { agentRunResult } from '../../providers/support-agents/service.js';
import { type SuggestionStatus } from '../../support/agent-runs.js';
import { byIds, userNames } from '../../support/records.js';
import { TICKETS_RESOURCE } from '../../support/resources.js';
import { agentWorking, readSetting } from '../../support/settings.js';
import { sortableId, toDate } from '../../support/ticket-rows.js';
import { PRIORITIES } from '../../support/values.js';
import {
  type AgentContext,
  Id,
  NotFound,
  SummaryAgain,
  tags,
  TicketParams,
  Triage,
  viewable,
  viewTickets,
} from './agent-context.js';
import { requireAction, str, userIdOf } from './shared.js';
import { handleDenied, reachesTicket } from './ticket-access.js';
export function registerTriage({
  routes,
  root,
  database,
  authenticate,
  authorization,
  service,
}: AgentContext) {
  routes.get(
    '/tickets/:ticketId/agentTriages',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'What triage proposed on a ticket',
      operationId: 'listTicketAgentTriages',
      description:
        'Every finished triage on the ticket, oldest first, with what became of each proposal, for the staff timeline. Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': listResponse(
          Triage,
          z.object({
            pending: z.boolean().meta({
              description: 'Whether a triage is queued or running on it now.',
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
      await viewable(root, c, ticketId);
      const runs = await root()
        .query.selectFrom('supportAgentRuns')
        .select([
          'id',
          'status',
          'result',
          'finishedAt',
          'trigger',
          'authorizedById',
          'sourceEntryId',
        ])
        .where('ticketId', '=', ticketId)
        .where('capability', '=', 'triage')
        .where('status', 'in', ['succeeded', 'queued', 'running'])
        .orderBy('id')
        .execute();
      const pending = runs.some((run) => str(run.status) !== 'succeeded');
      const done = runs.filter((run) => str(run.status) === 'succeeded');
      const suggestions = done.length
        ? await root()
            .query.selectFrom('supportAgentSuggestions')
            .selectAll()
            .where('ticketId', '=', ticketId)
            .where(
              'runId',
              'in',
              done.map((run) => str(run.id)),
            )
            .where('action', 'in', ['addTag', 'setPriority'])
            .orderBy('id')
            .execute()
        : [];
      const [tagRows, people] = await Promise.all([
        byIds(
          root(),
          'tags',
          ['id', 'name', 'color'],
          suggestions
            .filter((row) => row.action === 'addTag')
            .map((row) => row.value),
        ),
        userNames(
          root(),
          [
            ...suggestions.map((row) => str(row.decidedById)),
            ...done.map((run) => str(run.authorizedById)),
          ].filter(Boolean),
        ),
      ]);
      return c.json({
        meta: { pending },
        data: done.map((run) => {
          const result = agentRunResult(run.result);
          const priority = result?.priority;
          return {
            runId: str(run.id),
            at: toDate(run.finishedAt)!.toISOString(),
            trigger: str(run.trigger) || null,
            sourceEntryId: str(run.sourceEntryId) || null,
            authorizedBy: people.get(str(run.authorizedById)) ?? null,
            applied: result?.applied === true,
            priority: (PRIORITIES as readonly unknown[]).includes(priority)
              ? (priority as (typeof PRIORITIES)[number])
              : null,
            reason: str(result?.reason),
            suggestions: suggestions
              .filter((row) => str(row.runId) === str(run.id))
              .flatMap((row) => {
                const tag = tagRows.get(str(row.value));
                // A tag deleted since has nothing left to name.
                if (row.action === 'addTag' && !tag) return [];
                const decidedAt = toDate(row.decidedAt);
                return [
                  {
                    id: str(row.id),
                    action: row.action as 'addTag' | 'setPriority',
                    value: str(row.value),
                    tag: tag
                      ? {
                          id: str(tag.id),
                          name: str(tag.name),
                          color: str(tag.color),
                        }
                      : null,
                    status: row.status as SuggestionStatus,
                    decidedBy: people.get(str(row.decidedById)) ?? null,
                    decidedAt: decidedAt ? decidedAt.toISOString() : null,
                  },
                ];
              }),
          };
        }),
      });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentNextStep',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      tags,
      summary: 'Ask where a ticket stands and what to do next',
      operationId: 'requestTicketAgentNextStep',
      description:
        'Queues one run that writes the ticket’s summary and its next step together, unless the ticket has both up to date or a run on its way; with `again`, also over up-to-date ones, on the word of whoever asks, as when a person finds them wanting; without it, the run is recorded as started by the timeline changing (`timelineChanged`), since every page that has the ticket open asks at once. A finished ticket gets its summary alone, and none when it is too short to need one. Requires `support.tickets` `view` on this ticket. Answers whether one was queued; read both from `agentInsights`.',
      responses: {
        '200': dataResponse(z.object({ queued: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('query', SummaryAgain),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { again } = c.req.valid('query');
      const ticket = await viewable(root, c, ticketId);
      const setting = await readSetting(root(), 'agent');
      const on =
        (await agentWorking(root(), setting.values)) &&
        setting.values.nextStep === 'on';
      const version = await service().skillVersion('ticket-brief');
      const [step, summary] = await Promise.all([
        nextStepOf(root(), ticket, on, version),
        summaryOf(root(), ticket, on, version),
      ]);
      // An unfinished ticket is asked for by its next step, which brings the summary with it. A finished one has no
      // next step: it is asked for by its summary alone.
      const wanted = ticket.status === 'done' ? summary.state : step.state;
      const asked =
        (wanted === 'needed' ||
          wanted === 'failed' ||
          (again === 'true' && wanted === 'ready')) &&
        step.state !== 'pending' &&
        summary.state !== 'pending';
      if (!asked) return c.json({ data: { queued: false } });
      const now = new Date();
      // Written again by hand, on the asker's word; otherwise because the timeline changed, on no one's: every open
      // page asks the moment it reads the change, and whichever asks first queues the one run all of them then show.
      const person = again === 'true';
      const id = sortableId();
      await root()
        .query.insertInto('supportAgentRuns')
        .values({
          id,
          capability: 'nextStep',
          ticketId,
          status: 'queued',
          trigger: person ? 'person' : 'timelineChanged',
          settingVersion: setting.version,
          authorizedById: person ? userIdOf(c) : setting.updatedById,
          attempts: 0,
          nextAttemptAt: now,
          createdAt: now,
        })
        .execute();
      // Pages asking at once may each have found none on its way: the earliest run stays, and the others are taken
      // back before anything carries them out.
      const first = await root()
        .query.selectFrom('supportAgentRuns')
        .select('id')
        .where('ticketId', '=', ticketId)
        .where('capability', '=', 'nextStep')
        .where('status', 'in', ['queued', 'running'])
        .orderBy('id')
        .executeTakeFirst();
      if (first && str(first.id) !== id) {
        await root()
          .query.deleteFrom('supportAgentRuns')
          .where('id', '=', id)
          .where('status', '=', 'queued')
          .execute();
        return c.json({ data: { queued: false } });
      }
      // Everyone with the ticket open shows it being written, whoever asked.
      service().announce(ticketId);
      service().kick();
      return c.json({ data: { queued: true } });
    },
  );

  const NextStepParams = z.object({
    ticketId: z.string(),
    suggestionId: z.string(),
    decision: z.enum(['take', 'dismiss']),
  });
  routes.post(
    '/tickets/:ticketId/agentNextStep/:suggestionId/:decision',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      tags,
      summary: 'Take or dismiss a next step',
      operationId: 'decideTicketAgentNextStep',
      description:
        'Records that whoever asks took the action (`take`, before doing it on the page) or set it aside (`dismiss`), which counts for or against the next steps. It changes nothing on the ticket. Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ decided: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', NextStepParams),
    async (c) => {
      const { ticketId, suggestionId, decision } = c.req.valid('param');
      await viewable(root, c, ticketId);
      const { updatedCount } = await root()
        .query.updateTable('supportAgentSuggestions')
        .set({
          status: decision === 'take' ? 'accepted' : 'rejected',
          decidedById: userIdOf(c),
          decidedAt: new Date(),
        })
        .where('id', '=', suggestionId)
        .where('ticketId', '=', ticketId)
        .where('action', '=', 'nextStep')
        .where('status', '=', 'pending')
        .execute();
      return c.json({ data: { decided: Number(updatedCount ?? 0) > 0 } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentSuggestions/:suggestionId/reject',
    authenticate,
    authorization,
    requireAction({ resource: TICKETS_RESOURCE, action: 'handle' }, [
      'tickets',
    ]),
    describeRoute({
      tags,
      summary: 'Reject what an agent suggested',
      operationId: 'rejectTicketAgentSuggestion',
      description:
        'For a grouping, rejects suggestions for the same problem on this ticket. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ rejected: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, suggestionId: Id })),
    async (c) => {
      const { ticketId, suggestionId } = c.req.valid('param');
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
        .where('id', '=', suggestionId)
        .where('ticketId', '=', ticketId)
        .where('status', '=', 'pending')
        .execute();
      return c.json({ data: { rejected: updatedCount === 1 } });
    },
  );
}
