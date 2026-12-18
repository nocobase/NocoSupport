import { createHash } from 'node:crypto';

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

/** When the window `now` falls in ends. */
export function windowEnd(now: number) {
  return Math.floor(now / MINUTE_MS) * MINUTE_MS + MINUTE_MS;
}

function windowOf(scope: string, kind: ApiLimitKind, now: number) {
  const windowStart = windowEnd(now) - MINUTE_MS;
  return {
    id: `${scope}:${kind}:${windowStart}`,
    windowStart,
    retryAfter: Math.ceil((windowStart + MINUTE_MS - now) / 1000),
  };
}

let keysGeneration = 0;

/**
 * Tells this process's guards that a key an API access holds was issued, replaced or revoked, so their next
 * look at a held address reads the keys again. Call it once the change is stored.
 */
export function apiAccessKeysChanged() {
  keysGeneration++;
}

type KnownHashes = {
  hashes: Set<string>;
  loadedAt: number;
  generation: number;
};

/**
 * Addresses over their failed-key quota, held in this process until their window ends. While an address is
 * here, a request from it reaches authentication only with a key whose hash matches one an API access
 * holds, so a stream of made-up keys costs a SHA-256 and a lookup in memory instead of Better Auth's
 * hashing, its query and our count. Valid keys behind the same address, used before or not, still pass.
 * Nothing here is read or written for an address that is not over its quota.
 *
 * The known hashes are read at most once per `refreshMs` while some address is held, and again at once
 * after `apiAccessKeysChanged` in this process; another process sees an issued, replaced or revoked key
 * within `refreshMs`.
 */
export class FailedKeyGuard {
  private readonly blocked = new Map<string, number>();
  private known: KnownHashes | null = null;
  private loading: { generation: number; hashes: Promise<KnownHashes> } | null =
    null;

  constructor(
    private readonly loadHashes: () => Promise<Set<string>>,
    /** How old the known hashes may be before a key, found among them or not, reads them again. */
    readonly refreshMs = 1_000,
  ) {}

  /** Seconds until `address` may present any key again, or null when it is not over its quota. */
  blockedFor(address: string, now: number): number | null {
    const until = this.blocked.get(address);
    if (until === undefined) return null;
    if (until > now) return Math.ceil((until - now) / 1000);
    this.blocked.delete(address);
    return null;
  }

  /**
   * Holds `address` until the end of the window `take` refused it in, given the `now` `take` was given. A
   * refusal from an earlier window that finishes late never shortens a later hold.
   */
  block(address: string, now: number) {
    // Entries go in roughly in expiry order, so the expired ones are at the front.
    for (const [held, until] of this.blocked) {
      if (until > now) break;
      this.blocked.delete(held);
    }
    const until = windowEnd(now);
    if ((this.blocked.get(address) ?? 0) >= until) return;
    this.blocked.delete(address);
    this.blocked.set(address, until);
  }

  /** Whether `key` is one an API access holds, by the hash Better Auth stores. */
  async isKnownKey(key: string, now: number): Promise<boolean> {
    const hash = hashApiKey(key);
    const generation = keysGeneration;
    let known = this.known;
    if (
      !known ||
      known.generation !== generation ||
      now - known.loadedAt >= this.refreshMs
    ) {
      // A read that began before the latest change may have missed it, so it is not shared.
      let loading = this.loading;
      if (loading?.generation !== generation) {
        const started = {
          generation,
          hashes: this.loadHashes().then((hashes) => {
            const loaded = { hashes, loadedAt: now, generation };
            if (!this.known || this.known.loadedAt <= now) this.known = loaded;
            return loaded;
          }),
        };
        this.loading = loading = started;
        void started.hashes
          .finally(() => {
            if (this.loading === started) this.loading = null;
          })
          .catch(() => undefined);
      }
      known = await loading.hashes;
    }
    return known.hashes.has(hash);
  }
}

/** Better Auth's default key hash: SHA-256, base64url without padding. */
export function hashApiKey(key: string) {
  return createHash('sha256').update(key).digest('base64url');
}

/** The stored hashes of the keys held by API accesses that are not revoked. */
export async function apiAccessKeyHashes(
  connection: DatabaseConnection,
): Promise<Set<string>> {
  const accesses = await connection.query
    .selectFrom('supportApiClients')
    .select('keyId')
    .where('revokedAt', 'is', null)
    .where('keyId', 'is not', null)
    .execute();
  const ids = accesses.map((row) => String(row.keyId));
  if (!ids.length) return new Set();
  const keys = await connection.query
    .selectFrom('apikey')
    .select('key')
    .where('id', 'in', ids)
    .where('enabled', '=', true)
    .execute();
  return new Set(keys.map((row) => String(row.key)));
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

/** Count the same uploads the uploader could still attach. */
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
