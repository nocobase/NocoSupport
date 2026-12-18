// Everything asked of Slack, in one place, over the official SDKs. Socket Mode needs no public address, which is why the
// channel uses it; it does rule out listing in the Slack Marketplace, which a self-hosted app does not need.

import { LogLevel, SocketModeClient } from '@slack/socket-mode';
import { type KnownBlock, WebClient } from '@slack/web-api';

export const SLACK_UNREACHABLE = 'UNREACHABLE';
/** Slack limits `markdown_text` to this many characters. */
const MARKDOWN_LIMIT = 12_000;

export class SlackApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    /** Which token Slack refused, when a check of both says. */
    readonly field?: 'botToken' | 'appToken',
  ) {
    super(message);
  }
}

/** Who a bot token belongs to, as Slack's `auth.test` says. */
export interface SlackBotIdentity {
  readonly userId: string;
  readonly name: string;
  readonly teamId: string;
  readonly teamName: string;
}

/** A channel the bot is a member of, as Slack lists it. */
export interface SlackChannelSummary {
  readonly id: string;
  readonly name: string;
  /** A private channel, which Slack marks with a lock rather than `#`. */
  readonly private: boolean;
}

/** How many channels a test reads at most: enough to see the invite worked, in one request. */
const CHANNELS_MAX = 200;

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
  readonly files?: readonly SlackFileRef[];
}

/** A file a message brought, as Slack describes it in the event. */
export interface SlackFileRef {
  readonly id?: string;
  readonly name?: string;
  readonly mimetype?: string;
  readonly size?: number;
  readonly url_private_download?: string;
  readonly url_private?: string;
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
  async bot(): Promise<SlackBotIdentity> {
    const answer = await this.call(() => this.client.auth.test());
    return {
      userId: answer.user_id ?? '',
      name: answer.user ?? '',
      teamId: answer.team_id ?? '',
      teamName: answer.team ?? '',
    };
  }

  /** The channels the bot is a member of, the first two hundred, archived ones left out. */
  async channels(): Promise<SlackChannelSummary[]> {
    const answer = await this.call(() =>
      this.client.users.conversations({
        types: 'public_channel,private_channel',
        exclude_archived: true,
        limit: CHANNELS_MAX,
      }),
    );
    return (answer.channels ?? []).flatMap((channel) =>
      channel.id
        ? [
            {
              id: channel.id,
              name: channel.name ?? '',
              private: channel.is_private === true,
            },
          ]
        : [],
    );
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

  /**
   * A file's bytes, fetched with the bot token, which needs `files:read`. A file shared from another workspace (Slack
   * Connect) comes with its id alone: it is looked up first, its name and type with its address. Without the scope Slack
   * answers with its sign-in page, which is refused rather than kept as the file.
   */
  async download(file: {
    readonly id: string;
    readonly url: string | null;
    readonly mimeType: string | null;
    /** Refused as `FILE_TOO_LARGE` beyond this many bytes; no limit when left out. */
    readonly maxBytes?: number;
  }): Promise<{ bytes: Buffer; mimeType: string; name: string | null }> {
    let url = file.url;
    let name: string | null = null;
    let expected = file.mimeType;
    if (!url) {
      const answer = await this.call(() =>
        this.client.files.info({ file: file.id }),
      );
      url =
        answer.file?.url_private_download ?? answer.file?.url_private ?? null;
      name = answer.file?.name ?? null;
      expected = expected ?? answer.file?.mimetype ?? null;
    }
    if (!url)
      throw new SlackApiError(
        'file_not_found',
        'Slack gave no address for the file.',
      );
    // Both event links and files.info results must be safe before sending the bot token.
    const target = URL.parse(url);
    const testOrigin = this.apiUrl && URL.parse(this.apiUrl)?.origin;
    if (
      !target ||
      target.username ||
      target.password ||
      (target.protocol !== 'https:' && target.protocol !== 'http:') ||
      (target.origin !== 'https://files.slack.com' &&
        target.origin !== testOrigin)
    )
      throw new SlackApiError(
        'FILE_NOT_FETCHED',
        'Invalid Slack file address.',
      );

    const tooLarge = () =>
      new SlackApiError('FILE_TOO_LARGE', 'The file is larger than allowed.');
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      const response = await fetch(target, {
        headers: { authorization: `Bearer ${this.tokens.botToken}` },
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      });
      reader = response.body?.getReader();
      if (!response.ok)
        throw new SlackApiError(
          `http_${response.status}`,
          'Slack refused the file.',
        );
      if (
        file.maxBytes !== undefined &&
        Number(response.headers.get('content-length')) > file.maxBytes
      )
        throw tooLarge();
      const mimeType =
        response.headers.get('content-type')?.split(';')[0]?.trim() ||
        'application/octet-stream';
      if (mimeType === 'text/html' && expected !== 'text/html')
        throw new SlackApiError(
          'missing_scope',
          'Slack answered with a page, not the file: the app may lack files:read.',
        );

      const chunks: Uint8Array[] = [];
      let size = 0;
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (file.maxBytes !== undefined && size > file.maxBytes)
          throw tooLarge();
        chunks.push(value);
      }
      return {
        bytes: Buffer.concat(chunks, size),
        // What Slack said the file is, over a download's generic type.
        mimeType:
          mimeType === 'application/octet-stream' && expected
            ? expected
            : mimeType,
        name,
      };
    } catch (error) {
      // Stop the transfer on early refusal, preserving the original error even if the stream already failed.
      await reader?.cancel().catch(() => undefined);
      if (error instanceof SlackApiError) throw error;
      throw new SlackApiError(SLACK_UNREACHABLE, 'Slack could not be reached.');
    }
  }

  /** Uploads files into a thread (`files:write`), one message holding them all. */
  async upload(input: {
    readonly channel: string;
    readonly threadTs: string;
    readonly files: readonly {
      readonly name: string;
      readonly bytes: Uint8Array;
    }[];
  }): Promise<void> {
    await this.call(() =>
      this.client.filesUploadV2({
        channel_id: input.channel,
        thread_ts: input.threadTs,
        file_uploads: input.files.map((file) => ({
          file: Buffer.from(file.bytes),
          filename: file.name,
        })),
      }),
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

  /**
   * Posts a notification in a channel the bot is a member of: blocks inside an attachment when it has a color, so the
   * bar beside it shows, and `text` for what a notification says. Answers the message's `ts`.
   */
  async notify(
    input: {
      readonly channel: string;
      readonly text: string;
      readonly blocks: readonly object[];
      readonly color?: string;
    },
    signal?: AbortSignal,
  ): Promise<string> {
    // The SDK accepts a fetch override per client. Keep cancellation local to this delivery.
    const client = signal
      ? new WebClient(this.tokens.botToken, {
          ...this.clientOptions,
          logLevel: LogLevel.ERROR,
          fetch: (url, init) =>
            fetch(url, {
              ...init,
              signal: init?.signal
                ? AbortSignal.any([signal, init.signal])
                : signal,
            }),
        })
      : this.client;
    // The notification channel builds Block Kit blocks itself; Slack checks them.
    const blocks = [...input.blocks] as KnownBlock[];
    // With a color the header stays above the bar as the message's own blocks, the rest goes in the bar. A message
    // with only an attachment would show `text` above the bar as well, repeating the title.
    const header = blocks.filter((block) => block.type === 'header');
    const answer = await this.call(() =>
      client.chat.postMessage({
        channel: input.channel,
        text: input.text,
        unfurl_links: false,
        unfurl_media: false,
        ...(input.color && header.length > 0
          ? {
              blocks: header,
              attachments: [
                {
                  color: input.color,
                  blocks: blocks.filter((block) => block.type !== 'header'),
                },
              ],
            }
          : input.color
            ? { attachments: [{ color: input.color, blocks }] }
            : { blocks }),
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
