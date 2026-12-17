import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';

import { parseJson, toDate } from '../../support/ticket-rows.js';
import {
  subscribesTo,
  type WebhookEvent,
} from '../../support/webhook-events.js';
import { guardedLookup, TARGET_BLOCKED, targetProblem } from './target.js';

// Sends what `emitTicketWebhooks` wrote. A delivery is claimed by a conditional update, so several processes can drain
// the same table, and a claim that outlives its process expires, which means a receiver may see a notice twice: delivery
// is at least once, and receivers drop what they have seen by its id.

type Row = Record<string, unknown>;

/** The wait before each further attempt: eight attempts over about 22 hours. */
const BACKOFF_MINUTES = [1, 5, 15, 60, 180, 360, 720] as const;
export const MAX_ATTEMPTS = BACKOFF_MINUTES.length + 1;
const REQUEST_TIMEOUT_MS = 10_000;
const CLAIM_MS = 2 * 60_000;
const BATCH = 50;
const RETENTION_DAYS = 30;
const DAY_MS = 86_400_000;
export const WEBHOOK_SECRET_PURPOSE = 'support.webhook';

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

export type AttemptError =
  | 'TARGET_BLOCKED'
  | 'TIMEOUT'
  | 'CONNECTION_FAILED'
  | 'BAD_STATUS'
  | 'NOT_CONFIGURED'
  | 'SECRET_UNAVAILABLE';

export interface AttemptResult {
  readonly delivered: boolean;
  readonly statusCode: number | null;
  readonly error: AttemptError | null;
}

export interface WebhookLogger {
  warn(bindings: Record<string, unknown>, message: string): void;
}

/** The domain the demo dataset's webhook receivers are under: `.example` is reserved, so no real receiver is there. */
export const DEMO_WEBHOOK_DOMAIN = 'demo.example';

/** Whether an address is one of the demo dataset's made-up receivers. */
export function isDemoWebhookTarget(target: string): boolean {
  try {
    const { hostname } = new URL(target);
    return (
      hostname === DEMO_WEBHOOK_DOMAIN ||
      hostname.endsWith(`.${DEMO_WEBHOOK_DOMAIN}`)
    );
  } catch {
    return false;
  }
}

export function newWebhookSecret(): string {
  return `whsec_${randomBytes(32).toString('base64url')}`;
}

/** The signature a receiver recomputes: HMAC-SHA256 of `<timestamp>.<raw body>` with the secret, in hex. */
export function webhookSignature(
  secret: string,
  timestamp: string,
  body: string,
): string {
  return createHmac('sha256', secret)
    .update(`${timestamp}.${body}`)
    .digest('hex');
}

export class SupportWebhookService {
  private draining: Promise<void> | null = null;

  constructor(
    private readonly database: DatabaseManager,
    private readonly secrets: SecretsService,
    readonly allowPrivateTargets: boolean,
    private readonly logger: WebhookLogger,
  ) {}

  private root(): DatabaseConnection {
    return this.database.connection();
  }

  private sealOptions(clientId: string) {
    return { purpose: WEBHOOK_SECRET_PURPOSE, aad: [clientId] };
  }

  /** The secret to keep, encrypted for this access alone. Throws when the application has no master keys. */
  seal(clientId: string, secret: string): string {
    return this.secrets.seal(secret, this.sealOptions(clientId));
  }

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  /** Sends what is due until nothing is. Concurrent calls in this process share one run. */
  drain(): Promise<void> {
    this.draining ??= this.run().finally(() => {
      this.draining = null;
    });
    return this.draining;
  }

  private async run(): Promise<void> {
    for (;;) {
      const now = new Date();
      const due = await this.root()
        .query.selectFrom('supportWebhookDeliveries')
        .selectAll()
        .where((eb) =>
          eb.or([
            eb.and([
              eb('state', '=', 'pending'),
              eb('nextAttemptAt', '<=', now),
            ]),
            eb.and([
              eb('state', '=', 'delivering'),
              eb('claimedUntil', '<=', now),
            ]),
          ]),
        )
        .orderBy('nextAttemptAt', 'asc')
        .limit(BATCH)
        .execute();
      if (!due.length) return;
      await Promise.all(due.map((row) => this.attemptClaimed(row, now)));
      if (due.length < BATCH) return;
    }
  }

  private async claim(row: Row, now: Date): Promise<boolean> {
    let claim = this.root()
      .query.updateTable('supportWebhookDeliveries')
      .set({
        state: 'delivering',
        claimedUntil: new Date(now.getTime() + CLAIM_MS),
      })
      .where('id', '=', str(row.id))
      .where('state', '=', str(row.state))
      .where('attempts', '=', Number(row.attempts));
    // Reclaiming an expired lease changes neither state nor attempts.
    if (row.state === 'delivering')
      claim = claim.where('claimedUntil', '<=', now);
    const result = await claim.execute();
    return result.updatedCount === 1;
  }

  private async attemptClaimed(row: Row, now: Date): Promise<void> {
    try {
      if (await this.claim(row, now)) await this.attempt(row);
    } catch (error) {
      // One delivery's bad day must not stop the others; the claim expires and it is tried again.
      this.logger.warn(
        { deliveryId: str(row.id), error: String(error) },
        'A webhook delivery failed unexpectedly.',
      );
    }
  }

  /** Sends one claimed delivery and records what happened. A test send is tried once. */
  private async attempt(row: Row): Promise<AttemptResult> {
    const id = str(row.id);
    const client = await this.root()
      .query.selectFrom('supportApiClients')
      .selectAll()
      .where('id', '=', str(row.clientId))
      .executeTakeFirst();
    const company = client
      ? await this.root()
          .query.selectFrom('companies')
          .select('status')
          .where('id', '=', str(client.companyId))
          .executeTakeFirst()
      : undefined;
    const ping = row.event === 'ping';
    const stands =
      client &&
      !client.revokedAt &&
      client.webhookUrl &&
      client.webhookSecret &&
      company?.status === 'active' &&
      (ping ||
        (client.webhookEnabled &&
          subscribesTo(client.webhookEvents, str(row.event))));
    if (!stands) {
      // The access, company or subscription may have changed since this notice was queued.
      await this.finish(id, {
        state: 'cancelled',
        nextAttemptAt: null,
        lastError: 'NOT_CONFIGURED',
        lastStatusCode: null,
      });
      return { delivered: false, statusCode: null, error: 'NOT_CONFIGURED' };
    }
    let secret: string;
    try {
      secret = this.secrets.open(
        str(client.webhookSecret),
        this.sealOptions(str(client.id)),
      );
    } catch {
      await this.finish(id, {
        state: 'failed',
        lastError: 'SECRET_UNAVAILABLE',
        lastStatusCode: null,
      });
      return {
        delivered: false,
        statusCode: null,
        error: 'SECRET_UNAVAILABLE',
      };
    }
    const payload = parseJson<unknown>(row.payload);
    const body = JSON.stringify(payload);
    const result = await this.send(str(client.webhookUrl), {
      id,
      event: str(row.event),
      secret,
      body,
    });
    const attempts = Number(row.attempts) + 1;
    if (result.delivered) {
      await this.finish(id, {
        state: 'delivered',
        attempts,
        deliveredAt: new Date(),
        lastStatusCode: result.statusCode,
        lastError: null,
      });
      return result;
    }
    const wait = ping ? undefined : BACKOFF_MINUTES[attempts - 1];
    await this.finish(id, {
      state: wait === undefined ? 'failed' : 'pending',
      attempts,
      nextAttemptAt:
        wait === undefined ? null : new Date(Date.now() + wait * 60_000),
      lastStatusCode: result.statusCode,
      lastError: result.error,
    });
    return result;
  }

  private async finish(id: string, values: Row): Promise<void> {
    await this.root()
      .query.updateTable('supportWebhookDeliveries')
      .set({ claimedUntil: null, ...values })
      .where('id', '=', id)
      .execute();
  }

  /** One POST. Never follows a redirect, reads no response body, and gives up after the timeout. */
  private send(
    target: string,
    message: {
      readonly id: string;
      readonly event: string;
      readonly secret: string;
      readonly body: string;
    },
  ): Promise<AttemptResult> {
    // The demo dataset's receivers are made up, under a domain nobody can hold: nothing is sent to one and it counts
    // as delivered, as what is owed to the demo's chat connections counts as sent.
    if (isDemoWebhookTarget(target))
      return Promise.resolve({ delivered: true, statusCode: 204, error: null });
    if (targetProblem(target, this.allowPrivateTargets))
      return Promise.resolve({
        delivered: false,
        statusCode: null,
        error: 'TARGET_BLOCKED',
      });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const url = new URL(target);
    const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
    return new Promise<AttemptResult>((resolve) => {
      let timedOut = false;
      const outgoing = request(
        url,
        {
          method: 'POST',
          agent: false,
          headers: {
            'content-type': 'application/json',
            'content-length': Buffer.byteLength(message.body),
            'user-agent': 'NocoSupport-Webhook/1',
            'x-nocosupport-event': message.event,
            'x-nocosupport-delivery': message.id,
            'x-nocosupport-timestamp': timestamp,
            'x-nocosupport-signature': `v1=${webhookSignature(message.secret, timestamp, message.body)}`,
          },
          ...(this.allowPrivateTargets ? {} : { lookup: guardedLookup }),
        },
        (response) => {
          const statusCode = response.statusCode ?? null;
          response.destroy();
          const delivered =
            statusCode !== null && statusCode >= 200 && statusCode < 300;
          clearTimeout(timer);
          resolve({
            delivered,
            statusCode,
            error: delivered ? null : 'BAD_STATUS',
          });
        },
      );
      const timer = setTimeout(() => {
        timedOut = true;
        outgoing.destroy();
      }, REQUEST_TIMEOUT_MS);
      outgoing.on('error', (error: NodeJS.ErrnoException) => {
        clearTimeout(timer);
        resolve({
          delivered: false,
          statusCode: null,
          error:
            error.code === TARGET_BLOCKED
              ? 'TARGET_BLOCKED'
              : timedOut
                ? 'TIMEOUT'
                : 'CONNECTION_FAILED',
        });
      });
      outgoing.end(message.body);
    });
  }

  /** Sends a test notice now and answers how it went. It appears in the log like any other, and is not retried. */
  async sendTest(clientId: string): Promise<AttemptResult> {
    const id = randomUUID();
    const now = new Date();
    const row = {
      id,
      clientId,
      event: 'ping',
      ticketId: null,
      payload: { id, type: 'ping', occurredAt: now.toISOString() },
      state: 'delivering',
      attempts: 0,
      nextAttemptAt: null,
      claimedUntil: new Date(now.getTime() + CLAIM_MS),
      createdAt: now,
    };
    await this.root()
      .query.insertInto('supportWebhookDeliveries')
      .values(row)
      .execute();
    return this.attempt(row);
  }

  /** A failed delivery goes round again from the first attempt; false when it is not a failed one. */
  async retry(clientId: string, deliveryId: string): Promise<boolean> {
    const result = await this.root()
      .query.updateTable('supportWebhookDeliveries')
      .set({
        state: 'pending',
        attempts: 0,
        nextAttemptAt: new Date(),
        lastError: null,
        lastStatusCode: null,
      })
      .where('id', '=', deliveryId)
      .where('clientId', '=', clientId)
      .where('state', '=', 'failed')
      .where('event', '!=', 'ping')
      .execute();
    return result.updatedCount === 1;
  }

  /** Cancel pending deliveries for the specified events, or all when the webhook is off. */
  async cancelPending(
    clientId: string,
    connection = this.root(),
    events?: readonly WebhookEvent[],
  ): Promise<void> {
    if (events?.length === 0) return;
    let pending = connection.query
      .updateTable('supportWebhookDeliveries')
      .set({ state: 'cancelled', claimedUntil: null, nextAttemptAt: null })
      .where('clientId', '=', clientId)
      .where('state', '=', 'pending');
    if (events) pending = pending.where('event', 'in', events);
    await pending.execute();
  }

  /** Finished deliveries are kept for a month. */
  async prune(now = new Date()): Promise<void> {
    await this.root()
      .query.deleteFrom('supportWebhookDeliveries')
      .where('state', 'in', ['delivered', 'failed', 'cancelled'])
      .where(
        'createdAt',
        '<',
        new Date(now.getTime() - RETENTION_DAYS * DAY_MS),
      )
      .execute();
  }
}

/** When a delivery row's next attempt is, as the log shows it. */
export function nextAttemptOf(row: Row): string | null {
  return row.state === 'pending'
    ? (toDate(row.nextAttemptAt)?.toISOString() ?? null)
    : null;
}
