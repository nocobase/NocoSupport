import { randomUUID } from 'node:crypto';
import type { Application } from '@nocobase/app-server/application';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { ImapSmtpMailProviderConfig } from '@nocobase/app-plugin-mail/server';

import { mailError } from './service.js';
import { isBlockedMailTarget, MAIL_TARGET_BLOCKED } from './target.js';

export interface MailServerRow {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly imapHost: string;
  readonly imapPort: number;
  readonly imapSecure: boolean;
  readonly smtpHost: string;
  readonly smtpPort: number;
  readonly smtpSecure: boolean;
  readonly sentCopyMode: 'server' | 'client';
}

/**
 * The servers set up in the settings, laid over Mail's own configuration.
 *
 * Mail reads `mail.providers` from the application configuration each time it needs a provider, so a server
 * added here works without a restart. They are merged as defaults: a provider of the same name in the
 * configuration file wins. Merging cannot remove a key, so a deleted server stays disabled until the process
 * restarts, when it is simply absent. Each process keeps its own copy, refreshed on a timer by the provider.
 */
export class SupportMailServers {
  private readonly applied = new Set<string>();
  constructor(
    private readonly database: DatabaseManager,
    private readonly config: Application['config'],
    private readonly resolveHost: (host: string) => Promise<string>,
  ) {}

  /** Run DNS outside the receipt transaction. Mail checks the effective configuration again when dialing. */
  async validateTargets({
    imapHost,
    smtpHost,
  }: Pick<MailServerRow, 'imapHost' | 'smtpHost'>) {
    try {
      await Promise.all(
        [...new Set([imapHost, smtpHost])].map(this.resolveHost),
      );
    } catch (error) {
      throw mailError(
        isBlockedMailTarget(error)
          ? MAIL_TARGET_BLOCKED
          : 'MAIL_SERVER_HOST_NOT_FOUND',
        'INVALID_ARGUMENT',
      );
    }
  }

  async list(): Promise<readonly MailServerRow[]> {
    const rows = await this.database
      .connection()
      .query.selectFrom('supportMailServers')
      .selectAll()
      .orderBy('name')
      .execute();
    return rows as unknown as MailServerRow[];
  }

  async refresh(): Promise<readonly MailServerRow[]> {
    const rows = await this.list();
    const providers: Record<string, object> = {};
    for (const key of this.applied) providers[key] = { enabled: false };
    this.applied.clear();
    for (const row of rows) {
      const provider: Omit<ImapSmtpMailProviderConfig, 'name'> = {
        type: 'imap-smtp',
        enabled: true,
        imap: {
          host: row.imapHost,
          port: row.imapPort,
          secure: Boolean(row.imapSecure),
        },
        smtp: {
          host: row.smtpHost,
          port: row.smtpPort,
          secure: Boolean(row.smtpSecure),
        },
        sentCopyMode: row.sentCopyMode,
      };
      providers[row.key] = provider;
      this.applied.add(row.key);
    }
    if (Object.keys(providers).length) {
      this.config.mergeDefaults({ mail: { providers } });
      // Since @nocobase/app-server 5.0.0-beta.18, defaults merged after the application started only reach the
      // configuration it reads (`config.get`) on the next reload, so apply them now when they did not show yet.
      if (!this.showing(providers)) await this.config.reload();
    }
    return rows;
  }

  /**
   * The provider name of a server with these endpoints, setting one up when there is none: connecting a second
   * Gmail mailbox reuses the first one's server instead of adding another.
   */
  async ensure(
    connection: ReturnType<DatabaseManager['connection']>,
    input: Omit<MailServerRow, 'id' | 'key'>,
  ): Promise<string> {
    const [found] = await connection.query
      .selectFrom('supportMailServers')
      .select('key')
      .where('imapHost', '=', input.imapHost)
      .where('imapPort', '=', input.imapPort)
      .where('smtpHost', '=', input.smtpHost)
      .where('smtpPort', '=', input.smtpPort)
      .execute();
    if (found) return String(found.key);
    const key = await this.freshKey(connection, input.imapHost);
    const now = new Date();
    await connection.query
      .insertInto('supportMailServers')
      .values({
        id: randomUUID(),
        key,
        ...input,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    return key;
  }

  /** Whether the configuration Mail reads already has these providers as they were merged. */
  private showing(providers: Record<string, object>): boolean {
    const current =
      this.config.get<{ providers?: Record<string, unknown> }>('mail')
        ?.providers ?? {};
    return Object.entries(providers).every(
      ([key, value]) =>
        JSON.stringify({ ...(current[key] as object), ...value }) ===
        JSON.stringify(current[key]),
    );
  }

  /**
   * A provider name for a new server: readable where it shows beside the server's name, and never one in use, by the
   * configuration or by a server saved on another node that this one has not read yet.
   */
  async freshKey(
    connection: DatabaseConnection,
    imapHost: string,
  ): Promise<string> {
    const taken: Record<string, unknown> = {
      ...this.config.get<{ providers?: Record<string, unknown> }>('mail')
        ?.providers,
    };
    for (const row of await connection.query
      .selectFrom('supportMailServers')
      .select('key')
      .execute())
      taken[String(row.key)] = true;
    const base =
      imapHost
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 100) || 'server';
    if (!(base in taken)) return base;
    for (let n = 2; ; n += 1)
      if (!(`${base}-${n}` in taken)) return `${base}-${n}`;
  }
}
