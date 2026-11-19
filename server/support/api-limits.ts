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

/** The connection is the root: every statement commits independently of the request's business transaction. */
export async function take(
  connection: DatabaseConnection,
  scope: string,
  kind: ApiLimitKind,
  limit: number,
  now = Date.now(),
): Promise<LimitDecision> {
  const windowStart = Math.floor(now / MINUTE_MS) * MINUTE_MS;
  const id = `${scope}:${kind}:${windowStart}`;
  const retryAfter = Math.ceil((windowStart + MINUTE_MS - now) / 1000);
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
