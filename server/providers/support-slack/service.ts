import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import {
  ImChannelService,
  str,
  type ImLogger,
  type Row,
} from '../support-im/service.js';
import { mentionedUsers, slackWords } from './content.js';
import {
  SlackApiError,
  SlackGateway,
  type SlackChannelEvent,
  type SlackMessageEvent,
} from './gateway.js';

// Slack as a group channel: its connection, what its events look like, and what it can say about a channel and a person.

export const SLACK_SECRET_PURPOSE = 'support.slack';
export const SLACK_APP_ID = 'default';
const NAMES_FOR_MS = 10 * 60_000;
/** Message kinds that are someone saying something; the others are joins, edits, deletions and the like. */
const SPOKEN_SUBTYPES: readonly (string | undefined)[] = [
  undefined,
  'file_share',
  'thread_broadcast',
];

export interface SlackOptions {
  /** Where the API is, in place of Slack's own: for tests. */
  readonly apiUrl?: string;
  /** Opens the Socket Mode connection on start; off in tests that hand events to `receive`. */
  readonly socketMode: boolean;
}

const messageId = (channel: string, ts: string) => `${channel}:${ts}`;

export class SupportSlackService extends ImChannelService {
  readonly provider = 'slack';
  private gateway: { key: string; value: SlackGateway } | null = null;
  private closeConnection: (() => void) | null = null;
  private readonly names = new Map<
    string,
    { at: number; name: string | null }
  >();

  constructor(
    database: DatabaseManager,
    private readonly secrets: SecretsService,
    runtime: () => LifecycleRuntime,
    private readonly options: SlackOptions,
    logger: ImLogger,
  ) {
    super(database, runtime, logger);
  }

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  private sealOptions() {
    return { purpose: SLACK_SECRET_PURPOSE, aad: [SLACK_APP_ID] };
  }

  seal(token: string): string {
    return this.secrets.seal(token, this.sealOptions());
  }

  open(sealed: string): string {
    return this.secrets.open(sealed, this.sealOptions());
  }

  gatewayFor(tokens: { botToken: string; appToken: string }): SlackGateway {
    return new SlackGateway(tokens, this.options.apiUrl);
  }

  async app(): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom('supportSlackApps')
      .selectAll()
      .where('id', '=', SLACK_APP_ID)
      .executeTakeFirst();
  }

  private gatewayOf(app: Row): SlackGateway {
    const key = `${str(app.botToken)}|${str(app.appToken)}`;
    if (this.gateway?.key !== key)
      this.gateway = {
        key,
        value: this.gatewayFor({
          botToken: this.open(str(app.botToken)),
          appToken: this.open(str(app.appToken)),
        }),
      };
    return this.gateway.value;
  }

  /** Opens the connection the saved settings ask for, closing any other. */
  async connect(): Promise<void> {
    this.disconnect();
    const app = await this.app();
    if (!app?.enabled || !this.options.socketMode) return;
    let gateway: SlackGateway;
    try {
      gateway = this.gatewayOf(app);
    } catch {
      this.connection = { state: 'error', error: 'SECRET_UNAVAILABLE' };
      return;
    }
    this.connection = { state: 'connecting', error: null };
    this.closeConnection = gateway.connect({
      onEvent: (event) => this.receive(event),
      onChannelEvent: (event) => this.channelChanged(event),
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
          'The Slack connection failed.',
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
   * What the connection hands over. A mention can arrive twice, as a message and as a mention, and is stored once. Only
   * what concerns a ticket is written; anything else said in the channel is dropped here, unread and unstored.
   */
  async receive(event: SlackMessageEvent): Promise<void> {
    // The bot joining a channel, which Slack says with a message of its own: the channel is registered now, as Feishu's
    // bot-added event registers a group, so it can be bound before anyone mentions the bot there.
    if (event.subtype === 'channel_join' && event.channel && event.user) {
      if (event.channel_type === 'im' || event.channel_type === 'mpim') return;
      const app = await this.app();
      if (!app?.enabled) return;
      const joined = event.user_team ?? event.team;
      if (event.user === str(app.botUserId)) await this.addGroup(event.channel);
      // Someone from another workspace joining: the channel is shared now (Slack Connect).
      else if (joined && joined !== str(app.teamId))
        await this.markExternal(event.channel);
      return;
    }
    if (
      !event.channel ||
      !event.ts ||
      !event.user ||
      event.bot_id ||
      event.channel_type === 'im' ||
      event.channel_type === 'mpim' ||
      !SPOKEN_SUBTYPES.includes(event.subtype)
    )
      return;
    const app = await this.app();
    if (!app?.enabled) return;
    const text = event.text ?? '';
    const mentionsBot =
      event.type === 'app_mention' ||
      mentionedUsers(text).includes(str(app.botUserId));
    const root = event.thread_ts
      ? messageId(event.channel, event.thread_ts)
      : null;
    const inTicket = root !== null && (await this.isTicketThread(root));
    if (!mentionsBot && !inTicket) return;
    const team = event.user_team ?? event.team;
    // Someone from another workspace: the channel is shared now, though it was not when it first appeared.
    if (team && team !== str(app.teamId))
      await this.markExternal(event.channel);
    const id = messageId(event.channel, event.ts);
    await this.store({
      messageId: id,
      chatId: event.channel,
      rootMessageId: root ?? id,
      senderId: event.user,
      fromOwnTenant: Boolean(team) && team === str(app.teamId),
      mentionsBot,
      messageType: event.subtype ?? 'message',
      content: JSON.stringify({
        text,
        fileCount: event.files?.length ?? 0,
      }),
      mentions: null,
    });
  }

  /**
   * A channel the bot is in changed: renamed, its new name is taken; left by the bot, archived or deleted, it is removed
   * as by hand, so it leaves the list and its tickets stop replying into it, as a disbanded Feishu group is. The bot
   * added again, it comes back unbound.
   */
  async channelChanged(event: SlackChannelEvent): Promise<void> {
    const chatId =
      typeof event.channel === 'string' ? event.channel : event.channel?.id;
    if (!chatId) return;
    const app = await this.app();
    if (!app?.enabled) return;
    if (event.type === 'channel_rename' || event.type === 'group_rename') {
      const name =
        typeof event.channel === 'object' ? event.channel.name : undefined;
      if (name) await this.renameGroup(chatId, name);
      return;
    }
    await this.removeGroup(chatId);
  }

  protected send(
    app: Row,
    target: { chatId: string; messageId: string; text: string },
  ): Promise<string> {
    // A message is told apart by channel and timestamp; a reply hangs off the timestamp of the thread's first message.
    const threadTs = target.messageId.slice(target.chatId.length + 1);
    return this.gatewayOf(app).post({
      channel: target.chatId,
      threadTs,
      text: target.text,
    });
  }

  protected groupDetails(app: Row, chatId: string) {
    return this.gatewayOf(app).channel(chatId);
  }

  private async nameFor(app: Row, user: string): Promise<string | null> {
    const cached = this.names.get(user);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS) return cached.name;
    let name: string | null = null;
    try {
      name = await this.gatewayOf(app).userName(user);
    } catch {
      // Unsigned is better than not at all; it is asked again after the wait.
    }
    this.names.set(user, { at: Date.now(), name });
    return name;
  }

  protected senderName(
    app: Row,
    _chatId: string,
    senderId: string,
  ): Promise<string | null> {
    return this.nameFor(app, senderId);
  }

  protected async wordsOf(
    app: Row,
    message: Row,
    locale: unknown,
  ): Promise<string> {
    const { text, fileCount } = JSON.parse(str(message.content)) as {
      text: string;
      fileCount: number;
    };
    const botUserId = str(app.botUserId) || null;
    const names = new Map<string, string>();
    for (const user of mentionedUsers(text)) {
      if (user === botUserId) continue;
      const name = await this.nameFor(app, user);
      if (name) names.set(user, name);
    }
    return slackWords({ text, fileCount, botUserId, names, locale });
  }

  protected errorCode(error: unknown): string {
    return error instanceof SlackApiError ? error.code : 'SEND_FAILED';
  }
}
