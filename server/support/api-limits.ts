import {
  isUniqueConstraintViolation,
  type DatabaseConnection,
} from '@nocobase/db';

import { FILES_COLLECTION, UNATTACHED_RETENTION_HOURS } from './files.js';

const WINDOWS = 'supportApiRateWindows';
const MINUTE_MS = 60_000;
const RETAIN_MS = 5 * MINUTE_MS;

export type ApiLimitKind = 'read' | 'write' | 'upload' | 'auth';

type LimitDecision =
  | { allowed: true }
  | { allowed: false; retryAfter: number; firstRefusal: boolean };

function windowOf(scope: string, kind: ApiLimitKind, now: number) {
  const windowStart = Math.floor(now / MINUTE_MS) * MINUTE_MS;
  return {
    id: `${scope}:${kind}:${windowStart}`,
    windowStart,
    retryAfter: Math.ceil((windowStart + MINUTE_MS - now) / 1000),
  };
}

/**
 * Marks `scope` refused for the rest of the window, in the same table as `take`, so the next request with
 * it is answered by `refusedUntil` alone. `owner` is the window `take` refused, and pass the `now` it was
 * given: the mark lands in the window that refusal counted, even when the request crosses the minute.
 * Each mark claims one slot past `limit` on the owner's counter first, so an owner keeps at most `cap`
 * marks per window. Without a slot nothing is written and the key is simply authenticated next time.
 * Returns whether the mark was written. Rows expire with the window's retention.
 */
export async function markRefused(
  connection: DatabaseConnection,
  owner: string,
  scope: string,
  kind: ApiLimitKind,
  limit: number,
  cap: number,
  now: number,
): Promise<boolean> {
  const { id, windowStart } = windowOf(scope, kind, now);
  const client = await connection.client<{
    raw(sql: string, bindings: readonly (string | number)[]): unknown;
  }>();
  // `take` refuses at any count at or past `limit`, so counting marks on the same row changes no decision.
  const claimed = await connection.query
    .updateTable(WINDOWS)
    .set({ count: client.raw('?? + ?', ['count', 1]) })
    .where('id', '=', windowOf(owner, kind, now).id)
    .where('count', '>=', limit)
    .where('count', '<', limit + cap)
    .execute();
  if (claimed.updatedCount !== 1) return false;
  try {
    await connection.query
      .insertInto(WINDOWS)
      .values({ id, count: 1, windowStart: new Date(windowStart) })
      .execute();
  } catch (error) {
    if (!isUniqueConstraintViolation(error)) throw error;
  }
  return true;
}

/** Seconds until the window ends when `markRefused` marked `scope` in it, else null. One primary-key read. */
export async function refusedUntil(
  connection: DatabaseConnection,
  scope: string,
  kind: ApiLimitKind,
  now = Date.now(),
): Promise<number | null> {
  const { id, retryAfter } = windowOf(scope, kind, now);
  const marked = await connection.query
    .selectFrom(WINDOWS)
    .where('id', '=', id)
    .exists();
  return marked ? retryAfter : null;
}

/** The connection is the root: every statement commits independently of the request's business transaction. */
export async function take(
  connection: DatabaseConnection,
  scope: string,
  kind: ApiLimitKind,
  limit: number,
  now = Date.now(),
): Promise<LimitDecision> {
  const { id, windowStart, retryAfter } = windowOf(scope, kind, now);
  const query = connection.query;
  // QueryAdapter maps the table name and binds the predicates. Its driver client supplies the arithmetic expression.
  const client = await connection.client<{
    raw(sql: string, bindings: readonly (string | number)[]): unknown;
  }>();
  const increment = query
    .updateTable(WINDOWS)
    .set({ count: client.raw('?? + ?', ['count', 1]) })
    .where('id', '=', id)
    .where('count', '<', limit);

  for (;;) {
    if ((await increment.execute()).updatedCount === 1)
      return { allowed: true };
    if (kind !== 'auth') {
      const noted = await query
        .updateTable(WINDOWS)
        .set({ noted: true })
        .where('id', '=', id)
        .where('count', '>=', limit)
        .where('noted', '=', false)
        .execute();
      if (noted.updatedCount === 1)
        return { allowed: false, retryAfter, firstRefusal: true };
    }
    const existing = await query
      .selectFrom(WINDOWS)
      .select(['count', 'noted'])
      .where('id', '=', id)
      .executeTakeFirst();
    if (existing) {
      if (
        Number(existing.count) >= limit &&
        (kind === 'auth' || existing.noted)
      )
        return { allowed: false, retryAfter, firstRefusal: false };
      // A peer inserted or filled the window since our last update. Recheck the conditions atomically.
      continue;
    }
    try {
      await query
        .insertInto(WINDOWS)
        .values({ id, count: 1, windowStart: new Date(windowStart) })
        .execute();
    } catch (error) {
      if (isUniqueConstraintViolation(error)) continue;
      throw error;
    }
    await query
      .deleteFrom(WINDOWS)
      .where('windowStart', '<', new Date(now - RETAIN_MS))
      .execute();
    return { allowed: true };
  }
}

/** Count the same uploads the service account could still attach. */
export async function pendingUploads(
  connection: DatabaseConnection,
  uploaderId: string,
) {
  const oldest = new Date(Date.now() - UNATTACHED_RETENTION_HOURS * 3600_000);
  const row = await connection.query
    .selectFrom(FILES_COLLECTION)
    .select(({ fn }) => [fn.countAll().as('count'), fn.sum('size').as('bytes')])
    .where('uploadedById', '=', uploaderId)
    .where('ownerType', 'is', null)
    .where('createdAt', '>=', oldest)
    .executeTakeFirstOrThrow();
  return { count: Number(row.count), bytes: Number(row.bytes ?? 0) };
}
