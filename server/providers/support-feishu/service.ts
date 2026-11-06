import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import { parseJson } from '../../support/ticket-rows.js';
import {
  ImChannelService,
  str,
  type ImLogger,
  type Row,
} from '../support-im/service.js';
import { messageWords, type FeishuMention } from './content.js';
import {
  FeishuApiError,
  FeishuGateway,
  type FeishuCredentials,
  type FeishuDomain,
  type FeishuMessageEvent,
} from './gateway.js';

// Feishu as a group channel: its connection, what its events and messages look like, and what it can say about a group.

export const FEISHU_SECRET_PURPOSE = 'support.feishu';
export const FEISHU_APP_ID = 'default';
const NAMES_FOR_MS = 10 * 60_000;

export interface FeishuOptions {
  /** Where the API is, in place of Feishu's own: for tests. */
  readonly baseUrl?: string;
  /** Opens the long connection on start; off in tests, which hand events to `receive`. */
  readonly longConnection: boolean;
}

export class SupportFeishuService extends ImChannelService {
  readonly provider = 'feishu';
  private gateway: { key: string; value: FeishuGateway } | null = null;
  private closeConnection: (() => void) | null = null;
  private readonly names = new Map<
    string,
    { at: number; names: ReadonlyMap<string, string> }
  >();

  constructor(
    database: DatabaseManager,
    private readonly secrets: SecretsService,
    runtime: () => LifecycleRuntime,
    private readonly options: FeishuOptions,
    logger: ImLogger,
  ) {
    super(database, runtime, logger);
  }

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  private sealOptions() {
    return { purpose: FEISHU_SECRET_PURPOSE, aad: [FEISHU_APP_ID] };
  }

  seal(secret: string): string {
    return this.secrets.seal(secret, this.sealOptions());
  }

  gatewayFor(credentials: FeishuCredentials): FeishuGateway {
    return new FeishuGateway(credentials, this.options.baseUrl);
  }

  /** A gateway with the secret already saved, for checking a changed id or domain against it. */
  savedGateway(
    sealed: string,
    appId: string,
    domain: FeishuDomain,
  ): FeishuGateway {
    return this.gatewayFor({
      appId,
      domain,
      appSecret: this.secrets.open(sealed, this.sealOptions()),
    });
  }

  async app(): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom('supportFeishuApps')
      .selectAll()
      .where('id', '=', FEISHU_APP_ID)
      .executeTakeFirst();
  }

  /** The saved app's gateway, kept while its settings stand so its token is reused. */
  private gatewayOf(app: Row): FeishuGateway {
    const key = [app.appId, app.domain, app.appSecret].map(str).join('|');
    if (this.gateway?.key !== key)
      this.gateway = {
        key,
        value: this.gatewayFor({
          appId: str(app.appId),
          appSecret: this.secrets.open(str(app.appSecret), this.sealOptions()),
          domain: str(app.domain) as FeishuDomain,
        }),
      };
    return this.gateway.value;
  }

  /** Opens the connection the saved settings ask for, closing any other. */
  async connect(): Promise<void> {
    this.disconnect();
    const app = await this.app();
    if (!app?.enabled || !this.options.longConnection) return;
    let gateway: FeishuGateway;
    try {
      gateway = this.gatewayOf(app);
    } catch {
      this.connection = { state: 'error', error: 'SECRET_UNAVAILABLE' };
      return;
    }
    this.connection = { state: 'connecting', error: null };
    this.closeConnection = gateway.connect({
      onMessage: (event) => this.receive(event),
      onReady: () => {
        this.connection = { state: 'connected', error: null };
      },
      onError: (error) => {
        this.connection = {
          state: 'error',
          error: error.message.slice(0, 200),
        };
        this.logger.warn(
          { error: error.message },
          'The Feishu connection failed.',
        );
      },
    });
  }

  disconnect(): void {
    this.closeConnection?.();
    this.closeConnection = null;
    this.connection = { state: 'off', error: null };
  }

  /**
   * What the connection hands over. Answers fast and writes only what concerns a ticket: a mention of the bot, or a
   * message in a thread that is a ticket. Anything else said in the group is dropped here, unread and unstored.
   */
  async receive(event: FeishuMessageEvent): Promise<void> {
    if (event.senderType !== 'user' || event.chatType !== 'group') return;
    const app = await this.app();
    if (!app?.enabled) return;
    const botOpenId = str(app.botOpenId);
    const mentionsBot = event.mentions.some(
      (mention) => mention.openId === botOpenId,
    );
    const inTicket =
      event.rootId !== null && (await this.isTicketThread(event.rootId));
    if (!mentionsBot && !inTicket) return;
    await this.store({
      messageId: event.messageId,
      chatId: event.chatId,
      rootMessageId: event.rootId ?? event.messageId,
      senderId: event.senderOpenId,
      fromOwnTenant:
        Boolean(event.tenantKey) && event.senderTenantKey === event.tenantKey,
      mentionsBot,
      messageType: event.messageType,
      content: event.content,
      mentions: event.mentions,
    });
  }

  protected send(
    app: Row,
    target: { messageId: string; text: string; uuid: string },
  ): Promise<string> {
    return this.gatewayOf(app).reply(target);
  }

  protected groupDetails(app: Row, chatId: string) {
    return this.gatewayOf(app).chat(chatId);
  }

  /** Feishu says names by group, and external members may not be among them. */
  protected async senderName(
    app: Row,
    chatId: string,
    senderId: string,
  ): Promise<string | null> {
    const cached = this.names.get(chatId);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS)
      return cached.names.get(senderId) ?? null;
    try {
      const names = await this.gatewayOf(app).memberNames(chatId);
      this.names.set(chatId, { at: Date.now(), names });
      return names.get(senderId) ?? null;
    } catch {
      this.names.set(chatId, { at: Date.now(), names: new Map() });
      return null;
    }
  }

  protected wordsOf(app: Row, message: Row, locale: unknown): Promise<string> {
    const stored = parseJson<unknown>(message.mentions);
    return Promise.resolve(
      messageWords({
        messageType: str(message.messageType),
        content: str(message.content),
        mentions: (Array.isArray(stored) ? stored : []) as FeishuMention[],
        botOpenId: str(app.botOpenId) || null,
        locale,
      }),
    );
  }

  protected errorCode(error: unknown): string {
    return error instanceof FeishuApiError ? error.code : 'SEND_FAILED';
  }
}
