const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';
import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import type { DatabaseManager } from '@nocobase/db';
import { taskPolicy } from '../routes/support/task-access.js';
import { ticketPolicy } from '../routes/support/ticket-access.js';
import { parseJson } from './ticket-rows.js';

export interface TraceRef {
  type: 'doc' | 'ticket' | 'entry' | 'task';
  id: string;
  /** Number of timeline characters actually supplied when only a prefix was read. */
  readCharacters?: number;
}
export interface TraceStep {
  seq: number;
  tool: string;
  status: string;
  failureCode?: string;
  resultCount?: number;
  input?: { q?: string };
  refs: TraceRef[];
}
export interface AgentTrace {
  instruction: {
    skill?: string;
    skillVersion?: string;
    settingVersion: number;
    backgroundIncluded: boolean;
    /** An automatic reply's: whether the help center was open, so its articles were searched. */
    helpCenterOpen?: boolean;
    readFrom?: string | null;
    readUpTo?: string | null;
    entryCount?: number;
    inputs?: Record<string, readonly string[]>;
  };
  steps: TraceStep[];
}
/**
 * Each record once, in the order first met: a search can return several passages of one article, which the process
 * shows as the article, not once per passage.
 */
export function uniqueRefs(refs: readonly TraceRef[]): TraceRef[] {
  const seen = new Set<string>();
  return refs.filter((ref) => {
    const key = `${ref.type}:${ref.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const traceOf = (value: unknown): AgentTrace | null =>
  parseJson<AgentTrace>(value) ?? null;

export function traceRead(
  trace: AgentTrace,
  tool: string,
  refs: TraceRef[],
  input?: { q?: string },
): TraceStep {
  const step: TraceStep = {
    seq: trace.steps.length + 1,
    tool,
    status: 'completed',
    ...(input ? { input } : {}),
    refs: uniqueRefs(refs),
  };
  trace.steps.push(step);
  const entries = step.refs.filter((ref) => ref.type === 'entry');
  if (entries.length)
    Object.assign(trace.instruction, {
      readFrom: entries[0].id,
      readUpTo: entries.at(-1)!.id,
      entryCount: entries.length,
    });
  return step;
}

/** Deduplicate authorization work for the whole drawer, while retaining every ordered tool step. */
export async function projectTrace(
  database: DatabaseManager,
  knowledge: Knowledge,
  authz: AuthorizationContext,
  userId: string,
  ticketId: string,
  steps: readonly TraceStep[],
  hideInputs = false,
) {
  const refs = [
    ...new Map(
      steps
        .flatMap((step) => step.refs)
        .map((ref) => [`${ref.type}:${ref.id}`, ref]),
    ).values(),
  ];
  const visible = new Map<
    string,
    {
      type: string;
      id: string;
      /** A ticket's or a task's number, as people name it. */
      number?: number;
      title?: string;
      excerpt?: string;
      excerptTruncated?: boolean;
      content?: string;
    }
  >();
  const docs = refs.filter((ref) => ref.type === 'doc');
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, docs.length) }, async () => {
      while (cursor < docs.length) {
        const ref = docs[cursor++];
        const doc = await knowledge.docs
          .get({ userId }, ref.id)
          .catch(() => null);
        if (doc && !doc.archivedAt)
          visible.set(`doc:${ref.id}`, {
            ...ref,
            title: doc.title,
            excerpt: doc.content.slice(0, 1000),
            excerptTruncated: doc.content.length > 1000,
          });
      }
    }),
  );
  const tickets = refs
    .filter((ref) => ref.type === 'ticket')
    .map((ref) => ref.id);
  const policy = tickets.length ? await ticketPolicy(authz, 'view') : undefined;
  if (policy) {
    const rows = await database
      .repository('tickets')
      .withPolicy(policy)
      .findMany({
        filter: (f) => f.or(tickets.map((id) => f.string('id').eq(id))),
      });
    for (const row of rows)
      visible.set(`ticket:${str(row.id)}`, {
        type: 'ticket',
        id: str(row.id),
        number: Number(row.number),
        title: str(row.title),
      });
  }
  // An investigation's linked tasks, under the viewer's own task policy.
  const tasks = refs.filter((ref) => ref.type === 'task').map((ref) => ref.id);
  const tasksPolicy = tasks.length
    ? await taskPolicy(authz, 'view')
    : undefined;
  if (tasksPolicy) {
    const rows = await database
      .repository('tasks')
      .withPolicy(tasksPolicy)
      .findMany({
        filter: (f) => f.or(tasks.map((id) => f.string('id').eq(id))),
      });
    for (const row of rows)
      visible.set(`task:${str(row.id)}`, {
        type: 'task',
        id: str(row.id),
        number: Number(row.number),
        title: str(row.title),
      });
  }
  const entries = refs
    .filter((ref) => ref.type === 'entry')
    .map((ref) => ref.id);
  if (entries.length) {
    const rows = await database
      .connection()
      .query.selectFrom('ticketEntries')
      .select(['id', 'content'])
      .where('ticketId', '=', ticketId)
      .where('id', 'in', entries)
      .execute();
    for (const row of rows)
      visible.set(`entry:${str(row.id)}`, {
        type: 'entry',
        id: str(row.id),
        content: typeof row.content === 'string' ? row.content : '',
      });
  }
  // What is no longer there, told apart from what the viewer may not see: a ticket, a task or an entry deleted since
  // the run read it is gone for everyone, and counting it as one the viewer has no access to sends them asking for
  // access nobody can give. Only that it is gone is said, never what it was. An article is asked of the knowledge
  // base, which answers the same for one that is gone and one that is closed to the viewer, so it stays hidden.
  const gone = new Set<string>();
  for (const [type, table, ids] of [
    ['ticket', 'tickets', tickets],
    ['task', 'tasks', tasks],
    ['entry', 'ticketEntries', entries],
  ] as const) {
    const missing = ids.filter((id) => !visible.has(`${type}:${id}`));
    if (!missing.length) continue;
    const rows = await database
      .connection()
      .query.selectFrom(table)
      .select('id')
      .where('id', 'in', missing)
      .execute();
    const there = new Set(rows.map((row) => str(row.id)));
    for (const id of missing) if (!there.has(id)) gone.add(`${type}:${id}`);
  }
  const unseen = (step: TraceStep, deleted: boolean): number =>
    step.refs.filter((ref) => {
      const key = `${ref.type}:${ref.id}`;
      return !visible.has(key) && gone.has(key) === deleted;
    }).length;
  return steps.map((step) => ({
    seq: step.seq,
    tool: step.tool,
    status: step.status,
    ...(step.failureCode ? { failureCode: step.failureCode } : {}),
    ...(step.resultCount === undefined
      ? {}
      : { resultCount: step.resultCount }),
    ...(!hideInputs && step.input ? { input: step.input } : {}),
    refs: step.refs.flatMap((ref) => {
      const found = visible.get(`${ref.type}:${ref.id}`);
      if (!found) return [];
      return [
        {
          ...found,
          ...(ref.readCharacters !== undefined
            ? {
                readCharacters: ref.readCharacters,
                contentTruncated: true,
                ...(found.content !== undefined
                  ? { content: found.content.slice(0, ref.readCharacters) }
                  : {}),
              }
            : {}),
        },
      ];
    }),
    hidden: unseen(step, false),
    // Left out when nothing is gone, which is nearly always.
    ...(unseen(step, true) ? { gone: unseen(step, true) } : {}),
  }));
}
