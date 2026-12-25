import type { DatabaseConnection } from '@nocobase/db';

type Row = Record<string, unknown>;

const FIRST_TICKET_NUMBER = 1;

export const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';
export const unique = (values: readonly unknown[]): string[] => [
  ...new Set(
    values.filter((v): v is string => typeof v === 'string' && v !== ''),
  ),
];

export interface Named {
  id: string;
  name: string;
}

// Lookups read once for a whole list.

export async function byIds(
  connection: DatabaseConnection,
  table: string,
  columns: readonly string[],
  ids: readonly unknown[],
): Promise<Map<string, Row>> {
  const wanted = unique(ids);
  if (!wanted.length) return new Map();
  const rows = await connection.query
    .selectFrom(table)
    .select([...columns])
    .where('id', 'in', wanted)
    .execute();
  return new Map(rows.map((row) => [str(row.id), row]));
}

export async function userNames(
  connection: DatabaseConnection,
  ids: readonly unknown[],
): Promise<Map<string, Named>> {
  const rows = await byIds(connection, 'user', ['id', 'name'], ids);
  return new Map(
    [...rows].map(([id, row]) => [id, { id, name: str(row.name) }]),
  );
}

/** The users that exist, are enabled people and are not customers: who may own or take part in a ticket or task. */
export async function activeUsers(
  connection: DatabaseConnection,
  ids: readonly string[],
): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await connection.query
    .selectFrom('user')
    .select('id')
    .where('id', 'in', [...ids])
    .where('kind', '=', 'person')
    .where('disabledAt', 'is', null)
    .where('deletedAt', 'is', null)
    .where((eb) =>
      eb(
        'id',
        'not in',
        eb
          .selectFrom('contacts')
          .select('userId')
          .where('userId', 'is not', null),
      ),
    )
    // The account stays a customer's when its contact is deleted.
    .where((eb) =>
      eb(
        'id',
        'not in',
        eb.selectFrom('supportCustomerAccounts').select('userId'),
      ),
    )
    .execute();
  return new Set(rows.map((row) => str(row.id)));
}

/**
 * The next number of a counter (`supportCounters`), taken inside the creating transaction so a rollback gives it back.
 * A conditional increment: a concurrent taker makes this one read again.
 */
export async function allocateNumber(
  connection: DatabaseConnection,
  key: string,
  first: number = FIRST_TICKET_NUMBER,
): Promise<number> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const row = await connection.query
      .selectFrom('supportCounters')
      .select('value')
      .where('key', '=', key)
      .executeTakeFirst();
    if (!row) {
      // Seeded on install; recreated here if it went missing. A savepoint keeps a concurrent insert from
      // aborting the surrounding transaction.
      try {
        await connection.transaction(async (nested) => {
          await nested.query
            .insertInto('supportCounters')
            .values({ key, value: first - 1 })
            .execute();
        });
      } catch {
        // Another request created it; read it again.
      }
      continue;
    }
    const current = Number(row.value);
    const result = await connection.query
      .updateTable('supportCounters')
      .set({ value: current + 1 })
      .where('key', '=', key)
      .where('value', '=', current)
      .execute();
    if (Number(result.updatedCount ?? 0) > 0) return current + 1;
  }
  throw new Error(`Could not allocate a number from ${key}.`);
}
