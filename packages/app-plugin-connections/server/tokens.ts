import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';
import type { ZodType } from 'zod';

/** A connection's state as its settings page shows it. */
export type ConnectionState = 'off' | 'ok' | 'error';

/** A connection as server code reads it: settings, never secrets. */
export interface ConnectionRecord {
  readonly id: string;
  readonly platform: string;
  readonly name: string;
  readonly enabled: boolean;
  readonly settings: Readonly<Record<string, unknown>>;
  /** What the last successful test found, such as the bot's id and name. */
  readonly identity: Readonly<Record<string, unknown>> | null;
  readonly state: ConnectionState;
  readonly lastError: string | null;
  readonly checkedAt: Date | null;
  readonly failures: number;
  readonly pausedUntil: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** A connection with its secrets unsealed. Server code only; never sent to a browser. */
export interface OpenConnection extends ConnectionRecord {
  readonly secrets: Readonly<Record<string, string>>;
}

/** What a platform's test answers: who the credentials are, as the platform says. */
export interface ConnectionTestResult {
  readonly identity: Readonly<Record<string, unknown>>;
}

/** A webhook request as the inbox stored it. */
export interface StoredWebhookEvent {
  readonly id: string;
  readonly connectionId: string;
  readonly externalId: string | null;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  readonly attempts: number;
  readonly receivedAt: Date;
}

/** A webhook request as it arrived, before it is stored. */
export interface IncomingWebhook {
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  readonly url: string;
}

/**
 * What the platform answers a webhook request it accepted: the delivery id that makes a redelivery a duplicate, and,
 * for a platform that expects one, the response body to answer with at once (such as a URL verification challenge).
 */
export interface WebhookAcceptance {
  readonly externalId?: string | null;
  readonly respond?: { readonly status?: number; readonly body: unknown };
  /** True for a request that only answers the platform, such as a challenge: answered and not stored. */
  readonly skip?: boolean;
}

/** What receiving a webhook request came to: stored once, a redelivery, or answered only. */
export interface WebhookReceipt {
  readonly stored: boolean;
  readonly duplicate: boolean;
  readonly eventId: string | null;
  readonly respond?: { readonly status?: number; readonly body: unknown };
}

export interface ConnectionWebhookHandler {
  /** Checks the signature, timestamp or one-time state; throws to refuse the request. */
  verify(
    request: IncomingWebhook,
    connection: OpenConnection,
  ): Promise<WebhookAcceptance>;
  /** Handles a stored event later, from the inbox; a throw retries it with backoff. */
  handle(event: StoredWebhookEvent, connection: OpenConnection): Promise<void>;
}

/** What a platform plugin registers. */
export interface ConnectionPlatform {
  /** Stable id stored on every connection, such as `discord`. */
  readonly id: string;
  /** The names of the secret fields, sealed together; write-only in settings. */
  readonly secretFields: readonly string[];
  /** Validates the non-secret settings before they are saved. */
  readonly settingsSchema?: ZodType<Record<string, unknown>>;
  /** Checks the credentials against the platform; also run before every scheduled run. */
  test(connection: OpenConnection): Promise<ConnectionTestResult>;
  readonly webhook?: ConnectionWebhookHandler;
  /** Opens a long-lived connection for an enabled connection, such as a gateway. */
  start?(connection: OpenConnection): Promise<void>;
  /** Closes what `start` opened. Called on shutdown, disable, change and delete. */
  stop?(connectionId: string): Promise<void>;
}

export interface ConnectionPlatformRegistry {
  register(platform: ConnectionPlatform): void;
  get(id: string): ConnectionPlatform | undefined;
  list(): readonly ConnectionPlatform[];
}

export type ConnectionRunKind = string;

export interface ConnectionRunResult {
  readonly counts?: Readonly<Record<string, number>>;
}

export interface ConnectionRunOutcome {
  readonly state: 'succeeded' | 'failed' | 'skipped';
  readonly runId: string;
  readonly error?: string;
}

export interface ConnectionChange {
  readonly id: string;
  readonly platform: string;
  readonly type: 'created' | 'updated' | 'deleted';
}

export interface ConnectionInput {
  readonly platform: string;
  readonly name: string;
  readonly enabled?: boolean;
  readonly settings?: Readonly<Record<string, unknown>>;
  /** Secret fields to set; a field left out keeps its value, `null` clears it. */
  readonly secrets?: Readonly<Record<string, string | null>>;
  /** For data migrated from an application's own table, which keeps its id. */
  readonly id?: string;
}

export interface ConnectionsService {
  list(platform?: string): Promise<readonly ConnectionRecord[]>;
  get(id: string): Promise<ConnectionRecord | undefined>;
  /** The connection with its secrets unsealed; throws `SECRET_UNAVAILABLE` when they cannot be opened. */
  open(id: string): Promise<OpenConnection | undefined>;
  create(input: ConnectionInput): Promise<ConnectionRecord>;
  update(
    id: string,
    input: Partial<Omit<ConnectionInput, 'platform' | 'id'>>,
  ): Promise<ConnectionRecord>;
  remove(id: string): Promise<boolean>;
  /** Runs the platform's test, records it as a run and keeps the identity it found. */
  test(id: string): Promise<ConnectionRunOutcome>;
  /**
   * Records `work` as a run of `kind`. One run per connection at a time: a second is recorded as skipped, and so is a
   * run while the connection is disabled or paused. Consecutive failures pause the connection with backoff.
   */
  run(
    id: string,
    kind: ConnectionRunKind,
    work: (connection: OpenConnection) => Promise<ConnectionRunResult | void>,
  ): Promise<ConnectionRunOutcome>;
  /**
   * Verifies a webhook request with the connection's platform and stores it in the inbox, as the public webhook route
   * does; a redelivery is stored once. For an application that keeps an older address a platform was configured with and
   * forwards it here. Throws `ConnectionsError` `CONNECTION_NOT_FOUND` (no enabled connection), `WEBHOOK_NOT_SUPPORTED` or
   * `WEBHOOK_REFUSED`.
   */
  receive(connectionId: string, request: IncomingWebhook): Promise<WebhookReceipt>;
  /** Whether the secrets service can seal and open now. */
  readonly canSeal: boolean;
  onChange(listener: (change: ConnectionChange) => void): () => void;
}

export const connectionPlatformsToken: ServiceToken<ConnectionPlatformRegistry> =
  createServiceToken<ConnectionPlatformRegistry>(
    '@nocobase/app-plugin-connections/platforms',
  );

export const connectionsToken: ServiceToken<ConnectionsService> =
  createServiceToken<ConnectionsService>(
    '@nocobase/app-plugin-connections/service',
  );
