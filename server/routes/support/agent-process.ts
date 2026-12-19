import type { AppAuthorization } from '@nocobase/app-plugin-authorization/server';
import type {
  OnlineAgentService,
  AppUIMessage,
} from '@nocobase/app-plugin-agents/server/online-agent';
import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import {
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import {
  projectTrace,
  traceOf,
  uniqueRefs,
  type TraceStep,
  type TraceRef,
} from '../../support/agent-trace.js';
import { answerText } from '../../support/assistant-answer.js';
import { TICKETS_RESOURCE } from '../../support/resources.js';
import { parseJson, toDate } from '../../support/ticket-rows.js';
import { userNames } from '../../support/tickets.js';
import { requireAction, str, userIdOf, type SupportEnv } from './shared.js';
import { ticketNotFound, viewableTicket } from './ticket-access.js';

const Step = z.object({
  seq: z.number(),
  tool: z.string(),
  status: z.string(),
  failureCode: z.string().optional(),
  resultCount: z.number().int().nonnegative().optional().meta({
    description:
      'Number of GitHub search results returned to the investigation.',
  }),
  input: z.object({ q: z.string().optional() }).optional(),
  refs: z.array(
    z.object({
      type: z.string(),
      id: z.string(),
      number: z.number().optional(),
      title: z.string().optional(),
      excerpt: z.string().optional(),
      excerptTruncated: z.boolean().optional(),
      content: z.string().optional(),
      readCharacters: z.number().optional(),
      contentTruncated: z.boolean().optional(),
    }),
  ),
  hidden: z.number().meta({
    description: 'How many more items it read that the viewer may not see.',
  }),
  gone: z.number().optional().meta({
    description:
      'How many more items it read that have been deleted since; absent when none.',
  }),
});
const Process = z.object({
  id: z.string(),
  status: z.string(),
  capability: z.string().nullable().meta({
    description:
      'What kind of work a queued run did, such as `triage`; null for an answer of the ticket assistant.',
  }),
  trigger: z.string().nullable(),
  triggerInferred: z.boolean(),
  authorizedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
  at: z.string().nullable(),
  instruction: z.unknown().nullable(),
  steps: z.array(Step),
  conclusion: z.unknown().nullable(),
  legacy: z.boolean(),
  shared: z.boolean(),
});
const Id = z.string().min(1).max(64);

/** Translate saved public SDK parts; never query plugin tables or privileged model history. */
export function assistantExecutionOf(
  history: readonly AppUIMessage[],
  executionId: string,
  running: boolean,
) {
  const answer = history.find(
    (message) =>
      message.role === 'assistant' &&
      message.metadata?.executionId === executionId,
  );
  if (!answer) return null;
  const lastAnswer = history
    .filter((message) => message.role === 'assistant')
    .at(-1);
  const latestUser = history
    .filter((message) => message.role === 'user')
    .at(-1);
  const currentTurn =
    !answer.metadata?.sourceUserMessageId ||
    latestUser?.id === answer.metadata.sourceUserMessageId;
  const terminal = answer.parts
    .flatMap((part) =>
      part.type === 'data-notice'
        ? [part.data.type]
        : part.type === 'data-turn' && part.data.outcome
          ? [part.data.outcome]
          : [],
    )
    .at(-1);
  const status =
    running && currentTurn && lastAnswer?.id === answer.id
      ? 'running'
      : ['completed', 'failed', 'cancelled'].includes(terminal ?? '')
        ? terminal!
        : 'running';
  const question = history.find(
    (message) =>
      message.id === answer.metadata?.sourceUserMessageId &&
      message.role === 'user',
  );
  const text = (message: AppUIMessage | undefined) =>
    message?.parts
      .flatMap((part) => (part.type === 'text' ? [part.text] : []))
      .join('') ?? '';
  const steps: TraceStep[] = [];
  for (const part of answer.parts) {
    if (!part.type.startsWith('tool-') && part.type !== 'dynamic-tool')
      continue;
    const tool = part as unknown as {
      type: string;
      toolName?: string;
      state: string;
      input?: { q?: string; docId?: string };
      output?: { refs?: TraceRef[]; error?: string };
    };
    // The article a read names comes first; then what the tool returned, each record once.
    const refs = uniqueRefs([
      ...(tool.input?.docId
        ? [{ type: 'doc' as const, id: tool.input.docId }]
        : []),
      ...(tool.output?.refs ?? []),
    ]);
    steps.push({
      seq: steps.length + 1,
      tool: tool.toolName ?? tool.type.slice(5),
      status:
        tool.state === 'output-error' || tool.output?.error
          ? 'failed'
          : tool.state === 'output-available'
            ? 'completed'
            : 'running',
      ...(tool.input?.q ? { input: { q: tool.input.q } } : {}),
      refs,
    });
  }
  return {
    status,
    at: answer.metadata?.createdAt ?? null,
    question: text(question),
    answer: status === 'completed' ? answerText(answer.parts) : null,
    steps,
  };
}

/** What a triage set on its ticket: the tags it added and the priority it moved, from its own entries. */
async function triageSet(
  connection: DatabaseConnection,
  ticketId: string,
  runId: string,
) {
  const entries = await connection.query
    .selectFrom('ticketEntries')
    .select(['action', 'changes'])
    .where('ticketId', '=', ticketId)
    .where('agentRunId', '=', runId)
    .where('actorType', '=', 'agent')
    .where('action', 'in', ['tagsChanged', 'priorityChanged'])
    .orderBy('id')
    .execute();
  const change = (field: string) =>
    entries
      .flatMap(
        (entry) =>
          parseJson<{ field: string; from: unknown; to: unknown }[]>(
            entry.changes,
          ) ?? [],
      )
      .find((item) => item.field === field);
  const ids = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((id): id is string => typeof id === 'string')
      : [];
  const tags = change('tagIds');
  const before = ids(tags?.from);
  const added = ids(tags?.to).filter((id) => !before.includes(id));
  const rows = added.length
    ? await connection.query
        .selectFrom('tags')
        .select(['id', 'name', 'color'])
        .where('id', 'in', added)
        .execute()
    : [];
  const priority = change('priority');
  return {
    // In the order it added them; one deleted since has no name left to show.
    tags: added.flatMap((id) => {
      const tag = rows.find((row) => row.id === id);
      return tag ? [{ id, name: str(tag.name), color: str(tag.color) }] : [];
    }),
    priority: priority
      ? { from: str(priority.from) || null, to: str(priority.to) || null }
      : null,
  };
}

/**
 * What a look for the same problem was not sure of, for this viewer: the tickets they may see, by number, and why
 * only when they may see every one of them, since the reason speaks of what each ticket says.
 */
function unsureOf(
  result: Record<string, unknown> | null,
  visible: ReadonlyMap<string, { readonly number?: number }>,
): { unsure: { tickets: number[]; reason?: string } } | null {
  const unsure = result?.unsure as
    { readonly tickets?: unknown; readonly reason?: unknown } | undefined;
  if (!unsure || !Array.isArray(unsure.tickets)) return null;
  const seen = new Set([...visible.values()].map((ref) => ref.number));
  const tickets = unsure.tickets.filter(
    (number): number is number =>
      typeof number === 'number' && seen.has(number),
  );
  if (!tickets.length) return null;
  const all = tickets.length === unsure.tickets.length;
  return {
    unsure: {
      tickets,
      ...(all && typeof unsure.reason === 'string' && unsure.reason
        ? { reason: unsure.reason }
        : {}),
    },
  };
}

export function agentProcessRoutes(deps: {
  database: DatabaseManager;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  online: () => OnlineAgentService;
  knowledge: () => Knowledge;
  authz: () => AppAuthorization;
}): Hono<SupportEnv> {
  const { database, authenticate, authorization } = deps;
  const root = () => database.connection();
  const routes = new Hono<SupportEnv>();
  const viewing = requireAction(
    { resource: TICKETS_RESOURCE, action: 'view' },
    ['tickets'],
  );
  const description = {
    tags: ['Agents'],
    responses: {
      '200': dataResponse(Process),
      ...apiErrorResponses,
      '404': apiErrorResponse(
        404,
        'The ticket or this execution is not visible.',
      ),
    },
  };
  routes.get(
    '/tickets/:ticketId/agentRuns/:runId',
    authenticate,
    authorization,
    viewing,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      ...description,
      summary: 'Read one ticket agent run and its authorized evidence',
      operationId: 'getTicketAgentRunProcess',
    }),
    apiValidator('param', z.object({ ticketId: Id, runId: Id })),
    async (c) => {
      const { ticketId, runId } = c.req.valid('param');
      if (!(await viewableTicket(database, c.get('authz'), ticketId)))
        throw ticketNotFound(ticketId);
      const run = await root()
        .query.selectFrom('supportAgentRuns')
        .selectAll()
        .where('id', '=', runId)
        .executeTakeFirst();
      const result = parseJson<Record<string, unknown>>(run?.result) ?? null;
      if (
        !run ||
        result?.mode === 'test' ||
        (run.capability === 'reply' && !result)
      )
        throw ticketNotFound(ticketId);
      if (run.ticketId !== ticketId) {
        if (run.capability !== 'grouping') throw ticketNotFound(ticketId);
        const link = await root()
          .query.selectFrom('supportAgentSuggestions')
          .select('id')
          .where('runId', '=', runId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'linkTask')
          .executeTakeFirst();
        if (!link) throw ticketNotFound(ticketId);
      }
      const trace = traceOf(run.trace);
      const grouping = run.capability === 'grouping';
      const steps = await projectTrace(
        database,
        deps.knowledge(),
        c.get('authz'),
        userIdOf(c),
        ticketId,
        trace?.steps ?? [],
        grouping,
      );
      const people = await userNames(root(), [run.authorizedById]);
      // Group themes/reasons can quote a hidden ticket. Only authorized ticket references are shared.
      const visibleDocs = new Set(
        steps.flatMap((step) =>
          step.refs.filter((ref) => ref.type === 'doc').map((ref) => ref.id),
        ),
      );
      const hiddenDocs = (trace?.steps ?? []).some((step) =>
        step.refs.some((ref) => ref.type === 'doc' && !visibleDocs.has(ref.id)),
      );
      let conclusion: unknown = hiddenDocs ? { redacted: true } : result;
      // A triage that says whether it set anything (`applied`) concluded with what it set, read from the changes it
      // wrote on the timeline, and why; one from before that keeps its result as it stands.
      if (run.capability === 'triage' && typeof result?.applied === 'boolean')
        conclusion = {
          triage: await triageSet(root(), ticketId, runId),
          reason: str(result.reason),
        };
      if (grouping) {
        const placed = await root()
          .query.selectFrom('supportAgentSuggestions')
          .select([
            'value',
            'ticketId',
            'decidedById',
            'decidedAt',
            'createdAt',
          ])
          .where('runId', '=', runId)
          .where('action', '=', 'linkTask')
          .execute();
        // A place a person made, by saying a ticket this look doubted reports the same problem, is theirs and not
        // what the look concluded: it was written already answered, by them (`writeSimilarOutcome` with a person).
        // The look's own places are those it wrote unanswered, whatever was said of them since.
        const byPerson = (row: (typeof placed)[number]): boolean =>
          Boolean(row.decidedById) &&
          toDate(row.decidedAt)?.getTime() === toDate(row.createdAt)?.getTime();
        const members = placed.filter((row) => !byPerson(row));
        const confirmedRows = placed.filter(byPerson);
        const confirmers = await userNames(
          root(),
          confirmedRows.map((row) => row.decidedById),
        );
        // A run from before processes were recorded has no steps that name its tickets: project its members
        // directly, under the same view policy, so an old group still shows the tickets this person may see.
        const projected = trace
          ? steps
          : await projectTrace(
              database,
              deps.knowledge(),
              c.get('authz'),
              userIdOf(c),
              ticketId,
              [
                {
                  seq: 1,
                  tool: 'groupMembers',
                  status: 'completed',
                  refs: uniqueRefs(
                    placed.map((row) => ({
                      type: 'ticket' as const,
                      id: str(row.ticketId),
                    })),
                  ),
                },
              ],
              true,
            );
        const visibleTickets = new Map(
          projected.flatMap((step) =>
            step.refs
              .filter((ref) => ref.type === 'ticket')
              .map((ref) => [ref.id, ref] as const),
          ),
        );
        // Who said so since, and of which tickets: one line per person, apart from what the look found.
        const confirmed = [
          ...new Set(confirmedRows.map((row) => str(row.decidedById))),
        ].map((personId) => {
          const rows = confirmedRows.filter(
            (row) => str(row.decidedById) === personId,
          );
          return {
            by: confirmers.get(personId) ?? null,
            at: toDate(rows[0]?.decidedAt)?.toISOString() ?? null,
            tickets: rows.flatMap((row) => {
              const ref = visibleTickets.get(str(row.ticketId));
              // The ticket the look was on is the page read: the tickets said to be the same are the others.
              return ref && str(row.ticketId) !== str(run.ticketId)
                ? [ref]
                : [];
            }),
          };
        });
        // What the look found is the tickets it named that stood with this one once it was written, which it
        // recorded (`found`): a look that joins a group places only its own ticket, and one that finds again the
        // tickets it already stands with places none, so the places it wrote would tell one ticket or nothing. A
        // run from before that was recorded tells the tickets it placed.
        const found = Array.isArray(result?.found)
          ? (result.found as unknown[]).map((id) => str(id))
          : null;
        const numbered = (id: string): number =>
          visibleTickets.get(id)?.number ?? Number.MAX_SAFE_INTEGER;
        conclusion = {
          groups: found
            ? found.length
              ? [
                  {
                    id: str(members[0]?.value) || runId,
                    tickets: [str(run.ticketId), ...found]
                      .sort((a, b) => numbered(a) - numbered(b))
                      .flatMap((id) => {
                        const ref = visibleTickets.get(id);
                        return ref ? [ref] : [];
                      }),
                  },
                ]
              : []
            : [...new Set(members.map((row) => str(row.value)))].map((id) => ({
                id,
                tickets: members
                  .filter((row) => row.value === id)
                  .flatMap((row) => {
                    const ref = visibleTickets.get(str(row.ticketId));
                    return ref ? [ref] : [];
                  }),
              })),
          ...(confirmed.length ? { confirmed } : {}),
          // What the look did besides grouping: took the ticket out of a group it no longer found, or was not sure
          // of what it found, naming only the tickets this person may see.
          ...(result?.left === true ? { left: true } : {}),
          ...(unsureOf(result, visibleTickets) ?? {}),
        };
      }
      return c.json({
        data: {
          id: runId,
          status: str(run.status),
          capability: str(run.capability),
          trigger:
            str(run.trigger) ||
            (['summary', 'draft', 'nextStep', 'translateReply'].includes(
              str(run.capability),
            )
              ? 'person'
              : 'schedule'),
          triggerInferred: !run.trigger,
          authorizedBy: people.get(str(run.authorizedById)) ?? null,
          at:
            toDate(
              run.finishedAt ?? run.startedAt ?? run.createdAt,
            )?.toISOString() ?? null,
          // An old run recorded no instruction: it shows only its conclusion, without a misleading "read 0 tickets".
          instruction: grouping
            ? trace && {
                readTickets: trace?.instruction.inputs?.ticketIds?.length ?? 0,
                // Of the tickets it was compared with, those this person may see: the ticket itself, which the
                // first step read, is not one of them.
                visibleTickets: new Set(
                  steps.flatMap((step) =>
                    step.refs
                      .filter(
                        (ref) =>
                          ref.type === 'ticket' && ref.id !== str(run.ticketId),
                      )
                      .map((ref) => ref.id),
                  ),
                ).size,
              }
            : (trace?.instruction ?? null),
          steps,
          conclusion,
          legacy: !trace,
          shared: false,
        },
      });
    },
  );
  routes.get(
    '/tickets/:ticketId/assistant/executions/:executionId',
    authenticate,
    authorization,
    viewing,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      ...description,
      summary: 'Read one assistant execution or its shared evidence projection',
      operationId: 'getTicketAssistantExecution',
    }),
    apiValidator('param', z.object({ ticketId: Id, executionId: Id })),
    async (c) => {
      const { ticketId, executionId } = c.req.valid('param');
      if (!(await viewableTicket(database, c.get('authz'), ticketId)))
        throw ticketNotFound(ticketId);
      const userId = userIdOf(c);
      const linked = await root()
        .query.selectFrom('ticketEntries')
        .select(['id', 'actorId', 'agentRunId'])
        .where('ticketId', '=', ticketId)
        .where('agentExecutionId', '=', executionId)
        .orderBy('id')
        .execute();
      const sessions = await root()
        .query.selectFrom('supportAssistantSessions')
        .select(['sessionId', 'userId'])
        .where('ticketId', '=', ticketId)
        .where('userId', 'in', [
          ...new Set([userId, ...linked.map((entry) => str(entry.actorId))]),
        ])
        .execute();
      // Search the viewer's own conversation first, then only conversations with an explicitly shared output.
      sessions.sort(
        (a, b) => Number(b.userId === userId) - Number(a.userId === userId),
      );
      for (const session of sessions) {
        const ownerId = str(session.userId);
        const shared = ownerId !== userId;
        if (shared && !linked.some((entry) => entry.actorId === ownerId))
          continue;
        const chat = await deps.online().realtime(
          {
            user: { id: ownerId },
            authorization: shared
              ? deps.authz().for({ principal: { type: 'user', id: ownerId } })
              : c.get('authz'),
            credentials: { issuer: 'nocosupport', userId: ownerId },
            business: { ticketId },
          },
          { sessionId: str(session.sessionId) },
        );
        const running = (await chat.status()) === 'running';
        const execution = assistantExecutionOf(
          await chat.history(),
          executionId,
          running,
        );
        if (!execution) {
          if (running && linked.some((entry) => entry.actorId === ownerId))
            return c.json({
              data: {
                id: executionId,
                status: 'running',
                capability: null,
                trigger: 'person',
                triggerInferred: false,
                authorizedBy:
                  (await userNames(root(), [ownerId])).get(ownerId) ?? null,
                at: null,
                instruction: null,
                steps: [],
                conclusion: null,
                legacy: false,
                shared,
              },
            });
          continue;
        }
        const steps = await projectTrace(
          database,
          deps.knowledge(),
          c.get('authz'),
          userId,
          ticketId,
          execution.steps,
          shared,
        );
        return c.json({
          data: {
            id: executionId,
            status: execution.status,
            capability: null,
            trigger: 'person',
            triggerInferred: false,
            authorizedBy:
              (await userNames(root(), [ownerId])).get(ownerId) ?? null,
            at: execution.at,
            instruction: shared ? null : { question: execution.question },
            steps,
            conclusion: shared
              ? {
                  entries: linked
                    .filter((entry) => entry.actorId === ownerId)
                    .map((entry) => str(entry.id)),
                }
              : execution.answer,
            legacy: false,
            shared,
          },
        });
      }
      throw ticketNotFound(ticketId);
    },
  );
  return routes;
}
