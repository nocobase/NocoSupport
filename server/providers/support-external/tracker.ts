// Support's connection on one issue tracker (GitHub, Linear, Jira, NocoBase Studio): which row of `connections` it is,
// what support keeps about it that the platform does not (where its new issues go, when the platform last called in),
// and the demo dataset's connection. The connection itself and the platform's protocol are the platform plugin's
// (`@nocobase/app-plugin-github`, `-linear`, `-jira`, `-nocobase-studio`); the links, the issue-tracking plugin's.

import type {
  ConnectionInput,
  ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import type {
  IssueTracker,
  IssueTrackingService,
} from '@nocobase/app-plugin-issue-tracking/server';
import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';

import {
  SupportChannelConnection,
  type SupportChannelSpec,
} from '../../support/channel-connection.js';
import type { MessagingLogger } from '@nocobase/app-plugin-messaging/server';

type Row = Record<string, unknown>;

const isoOf = (value: unknown): string | null =>
  value ? new Date(value as string).toISOString() : null;

export interface SupportTrackerSpec extends SupportChannelSpec {
  /** How the platform is named on its connection and in messages. */
  readonly title: string;
  readonly demoNumbers: { prefix: string; floor: number };
}

/** The demo dataset's connection on a platform: what it is created with, and what support keeps about it. */
export interface DemoTrackerConnection {
  readonly settings: Readonly<Record<string, unknown>>;
  readonly secrets: Readonly<Record<string, string>>;
  /** Support's own columns, such as the repositories the agents may read. */
  readonly row: Readonly<Record<string, unknown>>;
}

/** Support's connection on one issue tracker. */
export abstract class SupportTracker extends SupportChannelConnection {
  constructor(
    database: DatabaseManager,
    connections: () => ConnectionsService,
    secrets: SecretsService,
    logger: MessagingLogger,
    readonly trackerSpec: SupportTrackerSpec,
    protected readonly issueTracking: () => IssueTrackingService,
  ) {
    super(database, connections, secrets, logger, trackerSpec);
  }

  /** Ignore malformed links instead of poisoning the next demo issue number. */
  async nextDemoNumber(connection: DatabaseConnection): Promise<number> {
    const { prefix, floor } = this.trackerSpec.demoNumbers;
    const rows = await connection.query
      .selectFrom('issueLinks')
      .select('key')
      .where('platform', '=', this.platform)
      .where('key', 'like', prefix + '%')
      .execute();
    let highest = floor;
    for (const row of rows) {
      const suffix = String(row.key).slice(prefix.length);
      if (!/^\d+$/.test(suffix)) continue;
      const number = Number(suffix);
      if (Number.isSafeInteger(number + 1) && number > highest)
        highest = number;
    }
    return highest + 1;
  }

  /** The connections service, for settings that save support's connection. */
  connectionsService(): ConnectionsService {
    return this.connections();
  }

  get title(): string {
    return this.trackerSpec.title;
  }

  /** The platform's tracker, as its plugin registered it. */
  get tracker(): IssueTracker {
    const tracker = this.issueTracking().tracker(this.platform);
    if (!tracker)
      throw new Error(`No issue tracker is registered for ${this.platform}.`);
    return tracker;
  }

  /** Support's own row about the connection. */
  async row(): Promise<Row | undefined> {
    return this.database
      .connection()
      .query.selectFrom(this.spec.table)
      .selectAll()
      .where('id', '=', this.connectionId)
      .executeTakeFirst();
  }

  async updateRow(values: Row): Promise<void> {
    await this.database
      .connection()
      .query.updateTable(this.spec.table)
      .set({ ...values, updatedAt: new Date() })
      .where('id', '=', this.connectionId)
      .execute();
  }

  /**
   * Disconnects: deletes the connection, its credentials and the webhook's secret, and forgets what support kept about
   * it, keeping its id for the next connection. Tasks following an issue keep what they last read.
   */
  async disconnect(): Promise<void> {
    await this.remove();
    const columns = Object.keys(this.spec.rowDefaults ?? {});
    if (columns.length)
      await this.updateRow(
        Object.fromEntries(columns.map((column) => [column, null])),
      );
  }

  /** Whether a task may follow an issue on the platform now. */
  async connected(): Promise<boolean> {
    return Boolean((await this.record())?.enabled);
  }

  /** When the platform last reached the webhook with a signed delivery. */
  async lastWebhookAt(): Promise<string | null> {
    return isoOf((await this.row())?.lastWebhookAt);
  }

  /** A signed delivery reached support's connection. */
  async markDelivery(connectionId: string): Promise<void> {
    if (connectionId !== this.connectionId) return;
    await this.updateRow({ lastWebhookAt: new Date() });
  }

  /** Whether the saved connection is the demo dataset's, which plays the platform and never reaches it. */
  abstract isDemo(): Promise<boolean>;

  /** What the demo dataset's connection is made with. */
  protected abstract demoConnection(): DemoTrackerConnection;

  /**
   * The demo dataset's connection, made only while support's is not connected: the demo's placeholder credential, which
   * the platform's gateway hook answers with a demonstration, and the made-up container as the default. Answers its id,
   * or null when there was one or secrets cannot be sealed.
   */
  async createDemoConnection(): Promise<string | null> {
    if (!this.canSeal || (await this.record())) return null;
    const id = this.connectionId;
    const demo = this.demoConnection();
    await this.updateRow({ ...demo.row });
    const input: ConnectionInput = {
      id,
      platform: this.platform,
      name: this.title,
      enabled: true,
      settings: demo.settings,
      secrets: demo.secrets,
    };
    await this.connections().create(input);
    // Who it is, as the demo's gateway says, without asking the platform.
    await this.connections().test(id);
    return id;
  }
}
