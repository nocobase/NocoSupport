// Everything this application asks of Slack, in one place, over the official SDKs. Socket Mode needs no public address,
// which is why the channel uses it; it does rule out listing in the Slack Marketplace, which a self-hosted app does not need.

import { LogLevel, SocketModeClient } from '@slack/socket-mode';
import { WebClient } from '@slack/web-api';

export const SLACK_UNREACHABLE = 'UNREACHABLE';
/** Slack limits `markdown_text` to this many characters. */
const MARKDOWN_LIMIT = 12_000;

export class SlackApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function failure(error: unknown): SlackApiError {
  const { code, data } = error as {
    code?: unknown;
    data?: { error?: unknown };
  };
  if (typeof data?.error === 'string')
    return new SlackApiError(data.error, data.error);
  if (code === 'slack_webapi_rate_limited_error')
    return new SlackApiError('ratelimited', 'Slack asked to slow down.');
  return new SlackApiError(
    SLACK_UNREACHABLE,
    error instanceof Error ? error.message : 'Slack could not be reached.',
  );
}

export interface SlackMessageEvent {
  readonly type?: string;
  readonly subtype?: string;
  readonly bot_id?: string;
  readonly channel?: string;
  readonly channel_type?: string;
  readonly user?: string;
  readonly team?: string;
  readonly user_team?: string;
  readonly ts?: string;
  readonly thread_ts?: string;
  readonly text?: string;
  readonly files?: readonly unknown[];
}

/**
 * What happened to a channel the bot is in, for its row in the list: the bot left or was removed, the channel was
 * archived or deleted, or renamed. A rename names the channel as `{ id, name }`, the others by its id.
 */
export interface SlackChannelEvent {
  readonly type: (typeof SLACK_CHANNEL_EVENTS)[number];
  readonly channel?: string | { readonly id?: string; readonly name?: string };
}

/** The channel events the app subscribes to (`SLACK_MANIFEST`), public channels' and private ones'. */
export const SLACK_CHANNEL_EVENTS = [
  'channel_left',
  'group_left',
  'channel_archive',
  'group_archive',
  'channel_deleted',
  'group_deleted',
  'channel_rename',
  'group_rename',
] as const;

export interface SlackConnectionCallbacks {
  readonly onEvent: (event: SlackMessageEvent) => Promise<void>;
  readonly onChannelEvent: (event: SlackChannelEvent) => Promise<void>;
  readonly onReady: () => void;
  readonly onError: (error: Error) => void;
}

export class SlackGateway {
  private readonly client: WebClient;

  constructor(
    private readonly tokens: {
      readonly botToken: string;
      readonly appToken: string;
    },
    private readonly apiUrl: string | undefined,
  ) {
    this.client = new WebClient(tokens.botToken, {
      ...this.clientOptions,
      logLevel: LogLevel.ERROR,
    });
  }

  /** The service retries on its own schedule, so one slow answer never holds up a whole run. */
  private get clientOptions() {
    return {
      ...(this.apiUrl ? { slackApiUrl: this.apiUrl } : {}),
      retryConfig: { retries: 0 },
      rejectRateLimitedCalls: true,
    };
  }

  private async call<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      throw failure(error);
    }
  }

  /** Proves the bot token works, and says who the bot is. */
  async bot(): Promise<{
    userId: string;
    name: string;
    teamId: string;
    teamName: string;
  }> {
    const answer = await this.call(() => this.client.auth.test());
    return {
      userId: answer.user_id ?? '',
      name: answer.user ?? '',
      teamId: answer.team_id ?? '',
      teamName: answer.team ?? '',
    };
  }

  /** Proves the app-level token can open a Socket Mode connection, without keeping one. */
  async checkAppToken(): Promise<void> {
    const client = new WebClient(this.tokens.appToken, {
      ...this.clientOptions,
      logLevel: LogLevel.ERROR,
    });
    await this.call(() => client.apps.connections.open());
  }

  async channel(
    channel: string,
  ): Promise<{ name: string | null; external: boolean }> {
    const answer = await this.call(() =>
      this.client.conversations.info({ channel }),
    );
    return {
      name: answer.channel?.name ?? null,
      external: answer.channel?.is_ext_shared === true,
    };
  }

  /** A person's name, which Slack also says for someone from another workspace. */
  async userName(user: string): Promise<string | null> {
    const answer = await this.call(() => this.client.users.info({ user }));
    const profile = answer.user?.profile;
    return (
      profile?.display_name ||
      profile?.real_name ||
      answer.user?.real_name ||
      answer.user?.name ||
      null
    );
  }

  /** Replies in a thread, in Markdown. Slack has no idempotency key, so a lost answer can repeat a message on retry. */
  async post(input: {
    readonly channel: string;
    readonly threadTs: string;
    readonly text: string;
  }): Promise<string> {
    const answer = await this.call(() =>
      this.client.chat.postMessage({
        channel: input.channel,
        thread_ts: input.threadTs,
        markdown_text:
          input.text.length > MARKDOWN_LIMIT
            ? `${input.text.slice(0, MARKDOWN_LIMIT - 1)}…`
            : input.text,
      }),
    );
    return answer.ts ?? '';
  }

  /** Opens the Socket Mode connection; what it answers closes it. An event is acknowledged once it has been handled. */
  connect(callbacks: SlackConnectionCallbacks): () => void {
    const socket = new SocketModeClient({
      appToken: this.tokens.appToken,
      logLevel: LogLevel.ERROR,
      ...(this.apiUrl ? { clientOptions: { slackApiUrl: this.apiUrl } } : {}),
    });
    const listener = ({
      event,
      ack,
    }: {
      event: SlackMessageEvent;
      ack: () => Promise<void>;
    }) => {
      // Not acknowledged when it could not be stored, so Slack sends it again.
      void callbacks
        .onEvent(event)
        .then(ack)
        .catch((error: unknown) => {
          callbacks.onError(
            error instanceof Error ? error : new Error('An event was lost.'),
          );
        });
    };
    socket.on('message', listener);
    socket.on('app_mention', listener);
    for (const type of SLACK_CHANNEL_EVENTS)
      socket.on(
        type,
        ({
          event,
          ack,
        }: {
          event: SlackChannelEvent;
          ack: () => Promise<void>;
        }) => {
          void callbacks
            .onChannelEvent(event)
            .then(ack)
            .catch((error: unknown) => {
              callbacks.onError(
                error instanceof Error
                  ? error
                  : new Error('An event was lost.'),
              );
            });
        },
      );
    socket.on('connected', callbacks.onReady);
    socket.on('error', callbacks.onError);
    void socket.start().catch((error: unknown) => {
      callbacks.onError(
        error instanceof Error ? error : new Error('The connection failed.'),
      );
    });
    return () => {
      void socket.disconnect();
    };
  }
}
