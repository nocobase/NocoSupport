import {
  defineMigration,
  type MigrationContext,
  type MigrationDefinition,
} from '@nocobase/db';

// A ticket waiting on the team was `pending` in the code while people read Open, so its lifecycle state and its status
// become `open`, with every record that names them: the tickets, the status dictionary, the transition log and the
// timeline. The transition log's `input` stays as it was sent. Only the tickets lifecycle: tasks and approvals have
// states of their own, and an approval's `pending` is another thing.

type Names = {
  readonly state: readonly [from: string, to: string];
  readonly substatusKey: readonly [from: string, to: string];
  readonly substatusId: readonly [from: string, to: string];
  readonly transition: readonly [from: string, to: string];
};

const parse = (value: unknown): unknown => {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
};

async function rename(
  query: MigrationContext['query'],
  { state, substatusKey, substatusId, transition }: Names,
): Promise<void> {
  const row = await query
    .selectFrom('ticketSubstatuses')
    .selectAll()
    .where('id', '=', substatusId[0])
    .executeTakeFirst();
  if (row) {
    await query
      .insertInto('ticketSubstatuses')
      .values({ ...row, id: substatusId[1], key: substatusKey[1] })
      .execute();
    await query
      .updateTable('tickets')
      .set({ substatusId: substatusId[1] })
      .where('substatusId', '=', substatusId[0])
      .execute();
    await query
      .deleteFrom('ticketSubstatuses')
      .where('id', '=', substatusId[0])
      .execute();
  }
  await query
    .updateTable('tickets')
    .set({ status: state[1] })
    .where('status', '=', state[0])
    .execute();
  await query
    .updateTable('ticketSubstatuses')
    .set({ status: state[1] })
    .where('status', '=', state[0])
    .execute();

  for (const column of ['from', 'to'] as const)
    await query
      .updateTable('lifecycleTransitions')
      .set({ [column]: state[1] })
      .where('lifecycle', '=', 'tickets')
      .where(column, '=', state[0])
      .execute();
  await query
    .updateTable('lifecycleTransitions')
    .set({ transition: transition[1] })
    .where('lifecycle', '=', 'tickets')
    .where('transition', '=', transition[0])
    .execute();

  const entries = await query
    .selectFrom('ticketEntries')
    .select(['id', 'changes'])
    .where('changes', 'is not', null)
    .execute();
  for (const entry of entries) {
    const changes = parse(entry.changes);
    if (!Array.isArray(changes)) continue;
    let changed = false;
    const swap = (field: unknown, value: unknown): unknown => {
      const names =
        field === 'status'
          ? state
          : field === 'substatusId'
            ? substatusId
            : null;
      if (!names || value !== names[0]) return value;
      changed = true;
      return names[1];
    };
    const next = (changes as Record<string, unknown>[]).map((change) => ({
      ...change,
      from: swap(change.field, change.from),
      to: swap(change.field, change.to),
    }));
    if (changed)
      await query
        .updateTable('ticketEntries')
        .set({ changes: next })
        .where('id', '=', entry.id)
        .execute();
  }
}

const migration: MigrationDefinition = defineMigration({
  name: '202611050003_rename_ticket_pending_to_open',
  async up({ query }) {
    await rename(query, {
      state: ['pending', 'open'],
      substatusKey: ['pending', 'open'],
      substatusId: ['substatus-pending', 'substatus-open'],
      transition: ['changePendingSubstatus', 'changeOpenSubstatus'],
    });
  },
  async down({ query }) {
    await rename(query, {
      state: ['open', 'pending'],
      substatusKey: ['open', 'pending'],
      substatusId: ['substatus-open', 'substatus-pending'],
      transition: ['changeOpenSubstatus', 'changePendingSubstatus'],
    });
  },
});

export default migration;
