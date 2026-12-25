import {
  hasCapability,
  type ConnectionPlatform,
  type ConnectionsService,
  type OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import {
  MESSAGING_CAPABILITY,
  type MessagingLogger,
  type MessagingService,
} from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';
import { z } from 'zod';

import {
  openCallback,
  verifyAddress,
  WECHAT_CURSORS,
  WECHAT_PLATFORM,
  WechatChannel,
  type WechatSignedQuery,
} from '../channel.js';
import { decrypt, xmlField } from '../crypto.js';
import { WECHAT_API_BASE, WechatGateway } from '../gateway.js';
import type {
  WechatBusiness,
  WechatGatewayInput,
  WechatService,
} from '../tokens.js';

export interface WechatServiceOptions {
  /** Where WeCom's API is, in place of its own: for tests. */
  readonly apiBase?: string;
}

export interface WechatServiceDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly messaging: () => MessagingService;
  readonly logger: MessagingLogger;
  readonly options: WechatServiceOptions;
  readonly nonTextNote: (locale: string, type: string) => Promise<string>;
}

/** The non-secret settings of a WeCom connection. */
export const wechatSettingsSchema: z.ZodType<Record<string, unknown>> =
  z.strictObject({
    corpId: z.string().trim().min(1).max(64),
  });

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/** The query of a callback's address, as WeCom signs it. */
const signedQuery = (url: string): WechatSignedQuery & { echostr?: string } => {
  const query = new URL(url, 'http://localhost').searchParams;
  return {
    signature: query.get('msg_signature') ?? undefined,
    timestamp: query.get('timestamp') ?? undefined,
    nonce: query.get('nonce') ?? undefined,
    echostr: query.get('echostr') ?? undefined,
  };
};

const secretsOf = (connection: OpenConnection) => ({
  callbackToken: connection.secrets.callbackToken,
  encodingAesKey: connection.secrets.encodingAesKey,
  corpId: str(connection.settings.corpId),
});

export class DefaultWechatService implements WechatService {
  private readonly made = new Map<string, WechatChannel>();
  private hooks: WechatBusiness = {};

  constructor(private readonly deps: WechatServiceDeps) {}

  get business(): WechatBusiness {
    return this.hooks;
  }

  use(business: WechatBusiness): void {
    this.hooks = { ...this.hooks, ...business };
  }

  gatewayFor(input: WechatGatewayInput): WechatGateway {
    return (
      this.hooks.gateway?.(input) ??
      new WechatGateway(
        { corpId: input.corpId, appSecret: input.appSecret },
        this.deps.options.apiBase ?? WECHAT_API_BASE,
      )
    );
  }

  async inspect(input: {
    readonly corpId: string;
    readonly appSecret: string;
  }): Promise<void> {
    await this.gatewayFor({ connectionId: null, ...input }).signIn(true);
  }

  /** Removes what is kept of a deleted connection's cursors. */
  async forget(connectionId: string): Promise<void> {
    await this.deps.database
      .connection()
      .query.deleteFrom(WECHAT_CURSORS)
      .where('connectionId', '=', connectionId)
      .execute();
  }

  removeChannel(connectionId: string): void {
    this.made.delete(connectionId);
    this.deps.messaging().removeChannel?.(WECHAT_PLATFORM, connectionId);
  }

  channel(connectionId: string): WechatChannel {
    let channel = this.made.get(connectionId);
    if (!channel) {
      channel = new WechatChannel(connectionId, {
        database: this.deps.database,
        connections: this.deps.connections,
        logger: this.deps.logger,
        business: () => this.hooks,
        gatewayFor: (input) => this.gatewayFor(input),
        nonTextNote: this.deps.nonTextNote,
      });
      this.made.set(connectionId, channel);
      this.deps.messaging().addChannel(channel);
    }
    return channel;
  }

  channels(): readonly WechatChannel[] {
    return [...this.made.values()];
  }

  private async opened(connectionId: string): Promise<OpenConnection> {
    const connection = await this.deps.connections().open(connectionId);
    if (connection?.platform !== WECHAT_PLATFORM)
      throw new Error(`No WeCom connection ${connectionId}.`);
    return connection;
  }

  async client(connectionId: string): Promise<WechatGateway> {
    const connection = await this.opened(connectionId);
    const appSecret = connection.secrets.appSecret;
    if (!appSecret)
      throw new Error(`WeCom connection ${connectionId} has no secret.`);
    return this.gatewayFor({
      connectionId,
      corpId: str(connection.settings.corpId),
      appSecret,
    });
  }

  async verifyAddress(
    connectionId: string,
    query: WechatSignedQuery & { readonly echostr?: string },
  ): Promise<string | null> {
    let connection: OpenConnection;
    try {
      connection = await this.opened(connectionId);
    } catch {
      return null;
    }
    return verifyAddress(query, secretsOf(connection));
  }

  async syncAll(): Promise<void> {
    for (const connection of await this.deps
      .connections()
      .list(WECHAT_PLATFORM)) {
      if (
        !connection.enabled ||
        !hasCapability(connection, MESSAGING_CAPABILITY)
      )
        continue;
      try {
        await this.channel(connection.id).syncAll();
      } catch (error) {
        this.deps.logger.warn(
          { connectionId: connection.id, error: String(error) },
          'WeChat messages could not be fetched.',
        );
      }
    }
  }

  /** The `wechat` connection platform. */
  platform(): ConnectionPlatform {
    return {
      id: WECHAT_PLATFORM,
      // Two-way chat is the one thing a connection does; switched off, nothing is received or sent.
      capabilities: [{ id: MESSAGING_CAPABILITY }],
      secretFields: ['appSecret', 'callbackToken', 'encodingAesKey'],
      settingsSchema: wechatSettingsSchema,
      test: async (connection: OpenConnection) => {
        const appSecret = connection.secrets.appSecret;
        if (!appSecret)
          throw new Error('APP_SECRET_MISSING: Enter the secret.');
        const corpId = str(connection.settings.corpId);
        const gateway = this.gatewayFor({
          connectionId: connection.id,
          corpId,
          appSecret,
        });
        await gateway.signIn(true);
        const accounts = await gateway.accounts().catch(() => null);
        return {
          identity: {
            corpId,
            ...(accounts ? { accounts: accounts.length } : {}),
          },
        };
      },
      webhook: {
        // A callback says only that an account has something to fetch; it is kept when its signature and encryption
        // prove it, and the fetch happens when the inbox hands it over.
        verify: (request, connection) => {
          const event = openCallback(
            request.body,
            signedQuery(request.url),
            secretsOf(connection),
          );
          if (event === null)
            return Promise.reject(
              new Error('The callback’s signature or encryption is wrong.'),
            );
          // With chat switched off a callback is answered and not stored, so nothing is fetched.
          if (!hasCapability(connection, MESSAGING_CAPABILITY))
            return Promise.resolve({ skip: true, respond: { body: '' } });
          const token = xmlField(event, 'Token');
          const openKfId = xmlField(event, 'OpenKfId');
          return Promise.resolve({
            externalId: token && openKfId ? `${openKfId}:${token}` : null,
            // WeCom takes any 200 with an empty body.
            respond: { body: '' },
          });
        },
        handle: async (stored, connection) => {
          // One stored before chat was switched off fetches nothing.
          if (!hasCapability(connection, MESSAGING_CAPABILITY)) return;
          // Verified when it arrived; only decrypted again here.
          const event = decryptOnly(stored.body, connection);
          if (event) await this.channel(connection.id).callback(event);
        },
      },
    };
  }
}

/** A stored callback's event, decrypted without its signature, which was checked when it was stored. */
function decryptOnly(body: string, connection: OpenConnection): string | null {
  const encrypted = xmlField(body, 'Encrypt');
  if (!encrypted) return null;
  try {
    return decrypt(
      connection.secrets.encodingAesKey ?? '',
      encrypted,
      str(connection.settings.corpId),
    );
  } catch {
    return null;
  }
}
