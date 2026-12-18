import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import {
  LifecycleRuntime,
  MemoryLifecycleStore,
  StoredLifecycleParameters,
  LIFECYCLE_PARAMETER_COLLECTIONS,
  parameterIdentity,
  type ParameterUsage,
} from '@nocobase/lifecycle';
import { registerLifecycles } from '../../providers/lifecycles.js';

type Row = Record<string, unknown>;

export async function insert(
  db: DatabaseConnection,
  table: string,
  rows: Row[],
) {
  for (let start = 0; start < rows.length; start += 250)
    await db.query
      .insertInto(table)
      .values(rows.slice(start, start + 250))
      .execute();
}

// Run the application's definitions on the empty installation's defaults. Buffering their writes avoids
// thousands of nested savepoints and repository reads while preserving snapshots and workflow history.
export async function createWork(
  database: DatabaseManager,
  db: DatabaseConnection,
  tables: Record<string, Row[]>,
  admin: string,
) {
  const store = new MemoryLifecycleStore();
  let clock = new Date();
  const runtime = new LifecycleRuntime({ store, clock: () => clock });
  const collections = LIFECYCLE_PARAMETER_COLLECTIONS;
  registerLifecycles(
    runtime,
    database,
    new StoredLifecycleParameters(store, collections),
  );
  const transitions: Row[] = [];
  for (const [table, key] of [
    ['tickets', 'ticketNumber'],
    ['tasks', 'taskNumber'],
    ['approvals', 'approvalNumber'],
  ] as const) {
    const rows = tables[table];
    const records: Row[] = [];
    for (const row of rows) {
      clock = row.createdAt as Date;
      const { record, entry } = await runtime.create(table, row, {
        actor: { id: admin },
      });
      records.push({ ...record, statusChangedAt: clock });
      const { id: _id, ...transition } = entry;
      transitions.push({
        ...transition,
        at: clock,
        requestKey: `$v:${entry.version}`,
      });
    }
    await insert(db, table, records);
    await db.query
      .updateTable('supportCounters')
      .set({ value: rows.length })
      .where('key', '=', key)
      .execute();
  }
  await insert(db, 'lifecycleTransitions', transitions);
  await insert(
    db,
    collections.snapshots,
    store.records(collections.snapshots).map((row) => ({
      id: row.id,
      payload: row.payload,
    })),
  );
  // The database owns transition ids. Rebind usage facts even if its sequence didn't start at one.
  const saved = await db.query
    .selectFrom('lifecycleTransitions')
    .select(['id', 'recordId'])
    .execute();
  const ids = new Map(
    saved.map((row) => [String(row.recordId), String(row.id)]),
  );
  await insert(
    db,
    collections.usages,
    store.records(collections.usages).map((row) => {
      const usage = row.payload as ParameterUsage;
      const associationId = ids.get(usage.recordId);
      if (!associationId)
        throw new Error('Missing performance lifecycle transition.');
      return {
        id: parameterIdentity(usage.lifecycle, usage.kind, associationId, 0),
        recordKey: row.recordKey,
        at: new Date(usage.at),
        payload: { ...usage, associationId },
      };
    }),
  );
}
