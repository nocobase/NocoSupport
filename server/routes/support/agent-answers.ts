import {
  apiErrorResponses,
  apiValidator,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import { z } from 'zod';

import {
  AGENT_ACTIONS,
  SUGGESTION_STATUSES,
  type SuggestionStatus,
} from '../../support/agent-runs.js';
import { byIds, userNames } from '../../support/records.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import { toDate } from '../../support/ticket-rows.js';
import { PRIORITIES } from '../../support/values.js';
import {
  type AgentContext,
  readAgents,
  tags,
  TagView,
} from './agent-context.js';
import { Page, PageSize, str } from './shared.js';
export function registerAnswers({
  routes,
  root,
  authenticate,
  authorization,
}: AgentContext) {
  /** The actions whose answers a capability's page lists one by one. */
  const ANSWERED_ACTIONS = [
    'addTag',
    'setPriority',
    'linkTask',
    'maybeSame',
  ] as const satisfies readonly (typeof AGENT_ACTIONS)[number][];
  const TicketRef = z.object({
    id: z.string(),
    number: z.number(),
    title: z.string(),
  });
  const AgentAnswer = z
    .object({
      id: z.string(),
      runId: z.string(),
      action: z.enum(ANSWERED_ACTIONS),
      status: z.enum(SUGGESTION_STATUSES),
      ticket: TicketRef.nullable(),
      tag: TagView.nullable().meta({
        description: 'For `addTag`, the tag triage set; null once deleted.',
      }),
      priority: z.enum(PRIORITIES).nullable().meta({
        description: 'For `setPriority`, the priority triage set.',
      }),
      group: z.object({ id: z.string(), theme: z.string() }).nullable().meta({
        description: 'For `linkTask`, the group the ticket was put in.',
      }),
      other: TicketRef.nullable().meta({
        description:
          'For `maybeSame`, the ticket the look was not sure reports the same problem.',
      }),
      reason: z.string(),
      decidedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
      decidedAt: z.iso.datetime().nullable(),
      createdAt: z.iso.datetime(),
    })
    .meta({ ref: 'SupportAgentAnswer' });

  routes.get(
    '/supportAgentAnswers',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List what the agents set or found, with how people answered',
      operationId: 'listSupportAgentAnswers',
      description: `One action’s suggestions, newest first, each with its ticket, what it set or found, why, and who answered it when: what a person took back of what triage set (\`addTag\`, \`setPriority\` with \`status=rejected\`), the tickets taken out of a group (\`linkTask\` with \`status=rejected\`), and the tickets a look was not sure of with their answers (\`maybeSame\`). The figures of \`supportAgentStats\` one by one, for choosing what to make an eval case of. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': listResponse(AgentAnswer),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({
        page: Page,
        pageSize: PageSize,
        action: z
          .string()
          .transform((value) => value.split(',').filter(Boolean))
          .pipe(z.array(z.enum(ANSWERED_ACTIONS)).min(1))
          .meta({ description: 'One action, or several joined by commas.' }),
        status: z.enum(SUGGESTION_STATUSES).optional(),
      }),
    ),
    async (c) => {
      const { page, pageSize, action, status } = c.req.valid('query');
      const base = () => {
        const query = root()
          .query.selectFrom('supportAgentSuggestions')
          .where('action', 'in', action);
        return status ? query.where('status', '=', status) : query;
      };
      const counted = await base()
        .select((eb) => [eb.fn.countAll<number>().as('total')])
        .executeTakeFirst();
      const total = Number(counted?.total ?? 0);
      const listed = base().select([
        'id',
        'runId',
        'ticketId',
        'action',
        'value',
        'reason',
        'status',
        'decidedById',
        'decidedAt',
        'createdAt',
      ]);
      // Of one status that people give, by when they gave it; otherwise by when it was found, since what nobody
      // answered has no such time and databases place those differently.
      const rows = await (
        status === 'rejected' || status === 'accepted' || status === 'edited'
          ? listed.orderBy('decidedAt', 'desc').orderBy('id', 'desc')
          : listed.orderBy('id', 'desc')
      )
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .execute();
      const valuesOf = (wanted: (typeof ANSWERED_ACTIONS)[number]) =>
        rows
          .filter((row) => row.action === wanted)
          .map((row) => str(row.value));
      const [tickets, people, tagRows, groups] = await Promise.all([
        byIds(
          root(),
          'tickets',
          ['id', 'number', 'title'],
          [...rows.map((row) => str(row.ticketId)), ...valuesOf('maybeSame')],
        ),
        userNames(
          root(),
          rows.map((row) => str(row.decidedById)).filter(Boolean),
        ),
        byIds(root(), 'tags', ['id', 'name', 'color'], valuesOf('addTag')),
        byIds(
          root(),
          'supportAgentGroups',
          ['id', 'theme'],
          valuesOf('linkTask'),
        ),
      ]);
      const ticketOf = (id: unknown) => {
        const ticket = tickets.get(str(id));
        return ticket
          ? {
              id: str(ticket.id),
              number: Number(ticket.number),
              title: str(ticket.title),
            }
          : null;
      };
      return c.json({
        data: rows.map((row) => {
          const tag =
            row.action === 'addTag' ? tagRows.get(str(row.value)) : null;
          const group =
            row.action === 'linkTask' ? groups.get(str(row.value)) : null;
          return {
            id: str(row.id),
            runId: str(row.runId),
            action: row.action as (typeof ANSWERED_ACTIONS)[number],
            status: row.status as SuggestionStatus,
            ticket: ticketOf(row.ticketId),
            tag: tag
              ? { id: str(tag.id), name: str(tag.name), color: str(tag.color) }
              : null,
            priority:
              row.action === 'setPriority' &&
              (PRIORITIES as readonly string[]).includes(str(row.value))
                ? (row.value as (typeof PRIORITIES)[number])
                : null,
            group: group
              ? { id: str(group.id), theme: str(group.theme) }
              : null,
            other: row.action === 'maybeSame' ? ticketOf(row.value) : null,
            reason: str(row.reason),
            decidedBy: people.get(str(row.decidedById)) ?? null,
            decidedAt: toDate(row.decidedAt)?.toISOString() ?? null,
            createdAt: toDate(row.createdAt)!.toISOString(),
          };
        }),
        meta: { total, page, pageSize },
      });
    },
  );
}
