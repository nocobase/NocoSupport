// Which connection of `connections` is support's for each chat platform, and what support keeps about it that the
// platform does not: the service account its tickets are created by, and secrets sealed by support before connections
// were their own, kept until they can be resealed into the connection. The connection itself (credentials, settings,
// the bot as its last test found it) is a row of `connections`, owned by the platform's plugin
// (`@nocobase/app-plugin-discord`, `-feishu`, `-slack`, `-teams`, `-wechat`, `-whatsapp`).
//
// Support keeps one row per platform from the start, connected or not, so the id its chats and threads are kept under
// never changes (`SupportChannelConnection.reconcile`).

import type {
  ConnectionRecord,
  ConnectionsService,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import type { MessagingLogger } from '@nocobase/app-plugin-messaging/server';
import {
  createSecretsTableStore,
  type SecretsService,
} from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { randomUUID } from 'node:crypto';

import { IM_CONNECTION_ID } from '../providers/support-im/values.js';

type Row = Record<string, unknown>;

/**
 * Support's own table for each platform whose connection is a row of `connections`, by the platform's id. A platform
 * not listed still keeps its settings in an application table of its own and serves the connection `default`.
 */
export const SUPPORT_CHANNEL_CONNECTIONS: Readonly<Record<string, string>> = {
  discord: 'supportDiscordConnections',
  wechat: 'supportWechatConnections',
  feishu: 'supportFeishuConnections',
  teams: 'supportTeamsConnections',
  slack: 'supportSlackConnections',
  whatsapp: 'supportWhatsappConnections',
};

/** What sealed a secret before connections were their own: `support.<platform>`, bound to the row id `default`. */
export const LEGACY_SECRET_AAD: readonly string[] = ['default'];
export const legacySecretPurpose = (platform: string): string =>
  `support.${platform}`;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const parsed = (value: unknown): Row | null => {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return value as Row;
  try {
    return JSON.parse(value) as Row;
  } catch {
    return null;
  }
};

/** Support's own row for a platform's connection, if the platform has one and it has been made. */
export async function supportChannelRow(
  connection: DatabaseConnection,
  platform: string,
): Promise<Row | undefined> {
  const table = SUPPORT_CHANNEL_CONNECTIONS[platform];
  if (!table) return undefined;
  return connection.query
    .selectFrom(table)
    .selectAll()
    .orderBy('createdAt', 'asc')
    .limit(1)
    .executeTakeFirst();
}

/** The connection a channel's chats and threads are kept under: support's connection, or `default` for a platform not moved. */
export async function imConnectionId(
  connection: DatabaseConnection,
  provider: string,
): Promise<string> {
  const row = await supportChannelRow(connection, provider);
  return row ? String(row.id) : IM_CONNECTION_ID;
}

/** The account a channel's tickets are created by: kept by support for a connection, on the settings row otherwise. */
export async function imServiceUserId(
  connection: DatabaseConnection,
  channel: { readonly platform: string; readonly connectionId: string },
  app: Row,
): Promise<string> {
  const table = SUPPORT_CHANNEL_CONNECTIONS[channel.platform];
  if (!table)
    return typeof app.serviceUserId === 'string' ? app.serviceUserId : '';
  const row = await connection.query
    .selectFrom(table)
    .select('serviceUserId')
    .where('id', '=', channel.connectionId)
    .executeTakeFirst();
  return typeof row?.serviceUserId === 'string' ? row.serviceUserId : '';
}

/** Support's connection of a platform as saved, read without the connections service (inside a transaction). */
export interface SupportChannelApp {
  readonly id: string;
  readonly enabled: boolean;
  /** The bot's or business account's name, as the last test found it (`identity.name`), else the connection's name. */
  readonly botName: string | null;
  /** The bot's own user id on the platform, as the last test found it (`identity.userId`). */
  readonly botUserId: string | null;
  readonly serviceUserId: string | null;
  readonly settings: Row;
  readonly identity: Row;
}

/** Support's connection of a platform, when it is connected; undefined for a platform not moved to connections. */
export async function supportChannelApp(
  connection: DatabaseConnection,
  platform: string,
): Promise<SupportChannelApp | undefined> {
  const row = await supportChannelRow(connection, platform);
  if (!row) return undefined;
  const saved = await connection.query
    .selectFrom('connections')
    .select(['enabled', 'name', 'identity', 'settings'])
    .where('id', '=', String(row.id))
    .where('platform', '=', platform)
    .executeTakeFirst();
  if (!saved) return undefined;
  const identity = parsed(saved.identity) ?? {};
  return {
    id: String(row.id),
    enabled:
      saved.enabled === true || saved.enabled === 1 || saved.enabled === '1',
    botName: str(identity.name) || str(saved.name) || null,
    botUserId: str(identity.userId) || null,
    serviceUserId:
      typeof row.serviceUserId === 'string' && row.serviceUserId
        ? row.serviceUserId
        : null,
    settings: parsed(saved.settings) ?? {},
    identity,
  };
}

/** What a platform's support row is: its table, and the columns secrets sealed before connections wait in. */
export interface SupportChannelSpec {
  /** The connections platform id, which is also the ticket source and the messaging platform. */
  readonly platform: string;
  /** Support's own table, `support<Platform>Connections`. */
  readonly table: string;
  /** Each legacy column by the connection secret field it is resealed into. */
  readonly legacySecrets: Readonly<Record<string, string>>;
  /** What the legacy secrets were sealed for; `support.<platform>` when left out. */
  readonly legacyPurpose?: string;
  /** What the legacy secrets were bound to; the row id `default` when left out. */
  readonly legacyAad?: readonly string[];
  /**
   * What the opened legacy secrets become, for a platform whose old secret held more than one field (such as Jira's
   * site, email and token sealed as one): the connection's secrets, and settings to merge into its own. Left out, each
   * opened value is the secret field it is keyed by.
   */
  readonly reseal?: (opened: Readonly<Record<string, string>>) => {
    readonly secrets: Readonly<Record<string, string>>;
    readonly settings?: Readonly<Record<string, unknown>>;
  };
  /** The other columns of a new support row; `{ serviceUserId: null }` when left out. */
  readonly rowDefaults?: Readonly<Record<string, unknown>>;
}

/**
 * Support's connection of one platform: which row of `connections` it is, the service account, and the reconciliation
 * that reseals secrets a migration moved but could not open. The platform's own service (channel, gateway) is reached
 * through its plugin's token by the connection id.
 */
export class SupportChannelConnection {
  private id: string | null = null;

  constructor(
    protected readonly database: DatabaseManager,
    protected readonly connections: () => ConnectionsService,
    protected readonly secrets: SecretsService,
    protected readonly logger: MessagingLogger,
    readonly spec: SupportChannelSpec,
  ) {}

  get platform(): string {
    return this.spec.platform;
  }

  /** The id of support's connection, known once the application has started. */
  get connectionId(): string {
    if (!this.id)
      throw new Error(`Support’s ${this.platform} connection is not ready.`);
    return this.id;
  }

  get canSeal(): boolean {
    return this.connections().canSeal;
  }

  /** The connection, when the platform is connected. */
  async record(): Promise<ConnectionRecord | undefined> {
    const record = await this.connections().get(this.connectionId);
    return record?.platform === this.platform ? record : undefined;
  }

  /** The connection with its secrets; undefined when not connected or when they cannot be opened. */
  async open(): Promise<OpenConnection | undefined> {
    try {
      const open = await this.connections().open(this.connectionId);
      return open?.platform === this.platform ? open : undefined;
    } catch {
      return undefined;
    }
  }

  /** The service account tickets from this platform are created by; null while disconnected. */
  async serviceUserId(): Promise<string | null> {
    const row = await this.database
      .connection()
      .query.selectFrom(this.spec.table)
      .select('serviceUserId')
      .where('id', '=', this.connectionId)
      .executeTakeFirst();
    return typeof row?.serviceUserId === 'string' && row.serviceUserId
      ? row.serviceUserId
      : null;
  }

  async setServiceUserId(serviceUserId: string | null): Promise<void> {
    await this.database
      .connection()
      .query.updateTable(this.spec.table)
      .set({ serviceUserId, updatedAt: new Date() })
      .where('id', '=', this.connectionId)
      .execute();
  }

  /** Deletes the connection, as Disconnect does; support keeps its id, and the account for the next connection. */
  async remove(): Promise<void> {
    await this.connections().remove(this.connectionId);
  }

  private get legacyPurpose(): string {
    return this.spec.legacyPurpose ?? legacySecretPurpose(this.platform);
  }

  private get legacyAad(): readonly string[] {
    return this.spec.legacyAad ?? LEGACY_SECRET_AAD;
  }

  /** So `secrets rotate` reseals secrets waiting to be moved into the connection along with everything else. */
  legacyStore(): Parameters<SecretsService['registerStore']>[0] | null {
    const columns = Object.values(this.spec.legacySecrets);
    if (!columns.length) return null;
    return createSecretsTableStore({
      name: `support-${this.platform}-legacy`,
      table: this.spec.table,
      columns: columns.map((column) => ({
        column,
        purpose: this.legacyPurpose,
        aad: () => [...this.legacyAad],
      })),
      connection: () => this.database.connection(),
    });
  }

  /**
   * Run at every start, and safe to: makes support's row when there is none, and reseals secrets a migration kept
   * sealed as support sealed them into the connection, which a migration cannot do, then clears them. Secrets that
   * cannot be opened now are kept for the next start.
   */
  async reconcile(): Promise<void> {
    const root = this.database.connection();
    const ownRow = () =>
      root.query
        .selectFrom(this.spec.table)
        .selectAll()
        .orderBy('createdAt', 'asc')
        .limit(1)
        .executeTakeFirst();
    let row: Row | undefined = await ownRow();
    if (!row) {
      const now = new Date();
      await root.query
        .insertInto(this.spec.table)
        .values({
          id: randomUUID(),
          ...(this.spec.rowDefaults ?? { serviceUserId: null }),
          ...Object.fromEntries(
            Object.values(this.spec.legacySecrets).map((column) => [
              column,
              null,
            ]),
          ),
          createdAt: now,
          updatedAt: now,
        })
        .execute();
      row = await ownRow();
    }
    this.id = String(row!.id);
    const waiting = Object.entries(this.spec.legacySecrets).filter(
      ([, column]) => typeof row![column] === 'string' && row![column],
    );
    if (!waiting.length || !this.secrets.ready) return;
    const opened: Record<string, string> = {};
    try {
      for (const [field, column] of waiting)
        opened[field] = this.secrets.open(String(row![column]), {
          purpose: this.legacyPurpose,
          aad: [...this.legacyAad],
        });
    } catch (error) {
      this.logger.warn(
        { platform: this.platform, error: String(error) },
        'Saved secrets could not be opened; they are tried again at the next start.',
      );
      return;
    }
    const record = await this.connections().get(this.id);
    if (record) {
      const resealed = this.spec.reseal?.(opened) ?? { secrets: opened };
      await this.connections().update(this.id, {
        secrets: resealed.secrets,
        ...(resealed.settings
          ? { settings: { ...record.settings, ...resealed.settings } }
          : {}),
      });
    }
    await root.query
      .updateTable(this.spec.table)
      .set({
        ...Object.fromEntries(waiting.map(([, column]) => [column, null])),
        updatedAt: new Date(),
      })
      .where('id', '=', this.id)
      .execute();
  }
}
