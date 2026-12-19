import type { Knex } from 'knex';

// QueryAdapter has no derived tables, window functions, JSON extraction or casts.
// Keep naming and binding in the adapter and compose only the outer read in Knex.
export function derived(
  client: Knex,
  query: { compile(): { sql: string; parameters: readonly unknown[] } },
  alias: string,
) {
  const { sql, parameters } = query.compile();
  return client.raw('(?) as ??', [
    client.raw(sql, parameters as Knex.RawBinding[]),
    alias,
  ]);
}
