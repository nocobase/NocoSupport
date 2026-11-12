// Everything this application asks of Feishu, in one place, over the official SDK. The long connection needs no public
// address, which is why the channel uses it: the SDK verifies and decrypts what arrives over it.

import * as lark from '@larksuiteoapi/node-sdk';

export const FEISHU_DOMAINS = {
  feishu: 'https://open.feishu.cn',
  lark: 'https://open.larksuite.com',
} as const;
export type FeishuDomain = keyof typeof FEISHU_DOMAINS;

/** The group does not support replying in a thread. */
const THREAD_UNSUPPORTED = 230071;

/** The largest file Feishu takes as a message's file, and the largest it takes as an image. */
export const FEISHU_FILE_MAX = 30 * 1024 * 1024;
const FEISHU_IMAGE_MAX = 10 * 1024 * 1024;
/** What Feishu shows as an image; anything else, or a larger image, goes as a file. */
const IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/bmp',
  'image/tiff',
  'image/heic',
]);
/** Feishu's file types a file is uploaded as; an MP4 or OPUS would have to be sent as video or voice, so goes as `stream`. */
const FILE_TYPES: Readonly<Record<string, string>> = {
  pdf: 'pdf',
  doc: 'doc',
  docx: 'doc',
  xls: 'xls',
  xlsx: 'xls',
  ppt: 'ppt',
  pptx: 'ppt',
};

export const FEISHU_UNREACHABLE = 'UNREACHABLE';

export class FeishuApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface FeishuCredentials {
  readonly appId: string;
  readonly appSecret: string;
  readonly domain: FeishuDomain;
}

export interface FeishuMessageEvent {
  readonly tenantKey: string | null;
  readonly senderType: string | null;
  readonly senderOpenId: string | null;
  readonly senderTenantKey: string | null;
  readonly messageId: string;
  readonly rootId: string | null;
  readonly chatId: string;
  readonly chatType: string;
  readonly messageType: string;
  readonly content: string;
  readonly mentions: readonly {
    readonly key: string;
    readonly openId: string | null;
    readonly name: string;
  }[];
}

export interface FeishuConnectionCallbacks {
  readonly onMessage: (event: FeishuMessageEvent) => Promise<void>;
  /** The bot was added to a group; only arrives where the app subscribed to it. */
  readonly onBotAdded: (chatId: string) => Promise<void>;
  /** A group was disbanded; only arrives where the app subscribed to it. */
  readonly onDisbanded: (chatId: string) => Promise<void>;
  /**
   * A group's settings changed, its name among them, which is given when it is the name that changed; only arrives
   * where the app subscribed to it.
   */
  readonly onChatUpdated: (
    chatId: string,
    name: string | null,
  ) => Promise<void>;
  /**
   * Someone pressed a button on a card the bot sent; only arrives where the app takes card callbacks over the long
   * connection. What it answers is Feishu's reply to the press: a toast, and the card as it should now read.
   */
  readonly onCardAction: (event: FeishuCardAction) => Promise<unknown>;
  readonly onReady: () => void;
  readonly onError: (error: Error) => void;
}

/** A press of a card's button: who pressed it, where, and the value the button carries. */
export interface FeishuCardAction {
  readonly openId: string | null;
  readonly tenantKey: string | null;
  readonly chatId: string | null;
  readonly messageId: string | null;
  readonly value: unknown;
}

/** A card with words above one button, which carries `value` back when pressed (card JSON 2.0). */
export function buttonCard(input: {
  readonly text: string;
  readonly button: string;
  readonly value: Readonly<Record<string, string>>;
}): Record<string, unknown> {
  return {
    schema: '2.0',
    body: {
      elements: [
        { tag: 'markdown', content: input.text },
        {
          tag: 'button',
          text: { tag: 'plain_text', content: input.button },
          type: 'primary',
          behaviors: [{ type: 'callback', value: input.value }],
        },
      ],
    },
  };
}

/** A card of words alone, such as a button's card once it was pressed. */
export function textCard(text: string): Record<string, unknown> {
  return {
    schema: '2.0',
    body: { elements: [{ tag: 'markdown', content: text }] },
  };
}

interface ApiBody {
  readonly code?: number;
  readonly msg?: string;
  readonly data?: Record<string, unknown>;
  readonly bot?: Record<string, unknown>;
}

/** A refused download's body arrives as bytes, not as the JSON it is. */
function bodyOf(data: unknown): ApiBody | undefined {
  if (!(data instanceof Uint8Array)) return data as ApiBody | undefined;
  try {
    return JSON.parse(Buffer.from(data).toString('utf8')) as ApiBody;
  } catch {
    return undefined;
  }
}

function failure(error: unknown): FeishuApiError {
  if (error instanceof FeishuApiError) return error;
  const body = bodyOf(
    (error as { response?: { data?: unknown } }).response?.data,
  );
  if (body?.code !== undefined)
    return new FeishuApiError(
      String(body.code),
      body.msg ?? 'Feishu refused the request.',
    );
  // The SDK reports a refused token only in its message, as `failed to get tenant_access_token, code: 10014, ...`.
  const message = error instanceof Error ? error.message : '';
  const token = /tenant_access_token, code: (\d+)/u.exec(message);
  if (token) return new FeishuApiError(token[1], message);
  return new FeishuApiError(
    FEISHU_UNREACHABLE,
    error instanceof Error ? error.message : 'Feishu could not be reached.',
  );
}

/**
 * The token of one set of credentials. The SDK's default cache is shared by the whole process and keyed by app id alone,
 * so a wrong secret for an app id already seen would pass as right.
 */
function tokenCache(): lark.Cache {
  const values = new Map<unknown, { value: unknown; expiresAt: number }>();
  return {
    set: (key, value, expire) => {
      values.set(key, { value, expiresAt: expire ?? Infinity });
      return Promise.resolve(true);
    },
    get: (key) => {
      const found = values.get(key);
      return Promise.resolve(
        found && found.expiresAt > Date.now() ? found.value : undefined,
      );
    },
  };
}

function keyOf(body: ApiBody, name: 'image_key' | 'file_key'): string {
  const key = body.data?.[name];
  if (typeof key !== 'string' || !key)
    throw new FeishuApiError('UPLOAD_FAILED', 'Feishu kept no upload.');
  return key;
}

export class FeishuGateway {
  private readonly client: lark.Client;

  constructor(
    private readonly credentials: FeishuCredentials,
    private readonly baseUrl: string | undefined,
  ) {
    this.client = new lark.Client({
      appId: credentials.appId,
      appSecret: credentials.appSecret,
      domain: this.domain,
      loggerLevel: lark.LoggerLevel.error,
      cache: tokenCache(),
    });
  }

  private get domain(): string {
    return this.baseUrl ?? FEISHU_DOMAINS[this.credentials.domain];
  }

  private async call(
    method: 'GET' | 'POST',
    url: string,
    data?: unknown,
    params?: Record<string, string>,
    // A multipart upload's header, or a download's bytes with their headers, passed on to the SDK's request.
    extra?: Record<string, unknown>,
  ): Promise<ApiBody> {
    let body: ApiBody;
    try {
      body = await this.client.request<ApiBody>({
        method,
        url,
        data,
        params,
        ...extra,
      });
    } catch (error) {
      throw failure(error);
    }
    if (body.code)
      throw new FeishuApiError(
        String(body.code),
        body.msg ?? 'Feishu refused the request.',
      );
    return body;
  }

  /** Proves the credentials work, and says who the bot is. */
  async bot(): Promise<{ openId: string; name: string }> {
    const body = await this.call('GET', '/open-apis/bot/v3/info');
    const openId = body.bot?.open_id;
    if (typeof openId !== 'string' || !openId)
      throw new FeishuApiError(
        'BOT_NOT_ENABLED',
        'The app has no bot: enable the bot capability.',
      );
    return {
      openId,
      name: typeof body.bot?.app_name === 'string' ? body.bot.app_name : '',
    };
  }

  /** A group's name, whether it is external, and whether it is a topic group, where everything said is in a topic. */
  async chat(
    chatId: string,
  ): Promise<{ name: string | null; external: boolean; topic: boolean }> {
    const body = await this.call(
      'GET',
      `/open-apis/im/v1/chats/${encodeURIComponent(chatId)}`,
    );
    return {
      name: typeof body.data?.name === 'string' ? body.data.name : null,
      external: body.data?.external === true,
      // The older topic groups say so by their mode, groups switched to topics by their message type.
      topic:
        body.data?.chat_mode === 'topic' ||
        body.data?.group_message_type === 'thread',
    };
  }

  /** The names Feishu will say for a group's members, as far as it says them; external members may not be included. */
  async memberNames(chatId: string): Promise<ReadonlyMap<string, string>> {
    const names = new Map<string, string>();
    let pageToken: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const body = await this.call(
        'GET',
        `/open-apis/im/v1/chats/${encodeURIComponent(chatId)}/members`,
        undefined,
        {
          member_id_type: 'open_id',
          page_size: '100',
          ...(pageToken ? { page_token: pageToken } : {}),
        },
      );
      const items = body.data?.items;
      for (const item of (Array.isArray(items) ? items : []) as Record<
        string,
        unknown
      >[])
        if (typeof item.member_id === 'string' && typeof item.name === 'string')
          names.set(item.member_id, item.name);
      if (
        body.data?.has_more !== true ||
        typeof body.data.page_token !== 'string'
      )
        break;
      pageToken = body.data.page_token;
    }
    return names;
  }

  /**
   * Replies to a message, in its thread. `uuid` keeps a repeated attempt to one message for an hour, which is what
   * keeps a retry after a lost answer from saying it twice.
   */
  async reply(input: {
    readonly messageId: string;
    readonly text: string;
    readonly uuid: string;
  }): Promise<string> {
    return this.replyWith(
      input.messageId,
      'post',
      { zh_cn: { content: [[{ tag: 'md', text: input.text }]] } },
      input.uuid,
    );
  }

  /**
   * Replies with a file, in its thread: an image Feishu can show as one, anything else as a file. The file is uploaded
   * first, which needs the `im:resource` scope.
   */
  /** Whether a file goes into a rich-text reply as an image: a type Feishu shows, small enough for it. */
  static fitsPost(file: {
    readonly mimeType: string;
    readonly size: number;
  }): boolean {
    return IMAGE_TYPES.has(file.mimeType) && file.size <= FEISHU_IMAGE_MAX;
  }

  /** Uploads an image for a message, and answers its key. */
  async uploadImage(bytes: Uint8Array): Promise<string> {
    const uploaded = await this.call(
      'POST',
      '/open-apis/im/v1/images',
      { image_type: 'message', image: Buffer.from(bytes) },
      undefined,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return keyOf(uploaded, 'image_key');
  }

  /** Replies with rich text of words and uploaded images, each a paragraph of its own, in its thread. */
  async replyPost(input: {
    readonly messageId: string;
    readonly blocks: readonly (
      { readonly words: string } | { readonly imageKey: string }
    )[];
    readonly uuid: string;
  }): Promise<string> {
    return this.replyWith(
      input.messageId,
      'post',
      {
        zh_cn: {
          content: input.blocks.map((block) =>
            'words' in block
              ? [{ tag: 'md', text: block.words }]
              : [{ tag: 'img', image_key: block.imageKey }],
          ),
        },
      },
      input.uuid,
    );
  }

  async replyFile(input: {
    readonly messageId: string;
    readonly file: {
      readonly filename: string;
      readonly mimeType: string;
      readonly bytes: Uint8Array;
    };
    readonly uuid: string;
  }): Promise<string> {
    const { filename, mimeType, bytes } = input.file;
    const data = Buffer.from(bytes);
    if (IMAGE_TYPES.has(mimeType) && data.length <= FEISHU_IMAGE_MAX) {
      const uploaded = await this.call(
        'POST',
        '/open-apis/im/v1/images',
        { image_type: 'message', image: data },
        undefined,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      return this.replyWith(
        input.messageId,
        'image',
        { image_key: keyOf(uploaded, 'image_key') },
        input.uuid,
      );
    }
    const ext = /\.([^.]+)$/u.exec(filename)?.[1]?.toLowerCase() ?? '';
    const uploaded = await this.call(
      'POST',
      '/open-apis/im/v1/files',
      {
        file_type: FILE_TYPES[ext] ?? 'stream',
        file_name: filename,
        file: data,
      },
      undefined,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return this.replyWith(
      input.messageId,
      'file',
      { file_key: keyOf(uploaded, 'file_key') },
      input.uuid,
    );
  }

  /**
   * An image or file a message holds, with the type Feishu serves it as. Needs the `im:message:readonly` scope, and the
   * bot in the message's group; Feishu does not hand over an external group's files.
   */
  async resource(input: {
    readonly messageId: string;
    readonly key: string;
    readonly type: 'image' | 'file';
  }): Promise<{ readonly bytes: Buffer; readonly mimeType: string }> {
    const answer = (await this.call(
      'GET',
      `/open-apis/im/v1/messages/${encodeURIComponent(input.messageId)}/resources/${encodeURIComponent(input.key)}`,
      undefined,
      { type: input.type },
      { responseType: 'arraybuffer', $return_headers: true },
    )) as { data?: unknown; headers?: Record<string, unknown> };
    const header = answer.headers?.['content-type'];
    return {
      bytes: Buffer.from(answer.data as ArrayBuffer),
      mimeType:
        typeof header === 'string'
          ? header.split(';')[0].trim()
          : 'application/octet-stream',
    };
  }

  /** Replies with a card, in its thread. */
  async replyCard(input: {
    readonly messageId: string;
    readonly card: Record<string, unknown>;
    readonly uuid: string;
  }): Promise<string> {
    return this.replyWith(
      input.messageId,
      'interactive',
      input.card,
      input.uuid,
    );
  }

  private async replyWith(
    messageId: string,
    msgType: 'post' | 'image' | 'file' | 'interactive',
    content: unknown,
    uuid: string,
  ): Promise<string> {
    const send = (replyInThread: boolean) =>
      this.call(
        'POST',
        `/open-apis/im/v1/messages/${encodeURIComponent(messageId)}/reply`,
        {
          msg_type: msgType,
          content: JSON.stringify(content),
          reply_in_thread: replyInThread,
          uuid: uuid.slice(0, 50),
        },
      );
    let body: ApiBody;
    try {
      body = await send(true);
    } catch (error) {
      if (
        !(error instanceof FeishuApiError) ||
        error.code !== String(THREAD_UNSUPPORTED)
      )
        throw error;
      body = await send(false);
    }
    return typeof body.data?.message_id === 'string'
      ? body.data.message_id
      : '';
  }

  /** Opens the long connection; what it answers closes it. */
  connect(callbacks: FeishuConnectionCallbacks): () => void {
    const socket = new lark.WSClient({
      appId: this.credentials.appId,
      appSecret: this.credentials.appSecret,
      domain: this.domain,
      loggerLevel: lark.LoggerLevel.error,
      onReady: callbacks.onReady,
      onReconnected: callbacks.onReady,
      onError: callbacks.onError,
    });
    const dispatcher = new lark.EventDispatcher({}).register({
      'im.message.receive_v1': async (data) => {
        await callbacks.onMessage({
          tenantKey: data.tenant_key ?? null,
          senderType: data.sender.sender_type ?? null,
          senderOpenId: data.sender.sender_id?.open_id ?? null,
          senderTenantKey: data.sender.tenant_key ?? null,
          messageId: data.message.message_id,
          rootId: data.message.root_id || null,
          chatId: data.message.chat_id,
          chatType: data.message.chat_type,
          messageType: data.message.message_type,
          content: data.message.content,
          mentions: (data.message.mentions ?? []).map((mention) => ({
            key: mention.key,
            openId: mention.id.open_id ?? null,
            name: mention.name,
          })),
        });
      },
      'im.chat.member.bot.added_v1': async (data) => {
        if (data.chat_id) await callbacks.onBotAdded(data.chat_id);
      },
      'im.chat.disbanded_v1': async (data) => {
        if (data.chat_id) await callbacks.onDisbanded(data.chat_id);
      },
      'im.chat.updated_v1': async (data) => {
        const name = data.after_change?.name;
        if (data.chat_id)
          await callbacks.onChatUpdated(
            data.chat_id,
            typeof name === 'string' ? name : null,
          );
      },
      // A button pressed on a card the bot sent: its answer goes back to Feishu as the press's reply.
      'card.action.trigger': async (data: unknown) => {
        const event = (data ?? {}) as {
          operator?: { open_id?: string; tenant_key?: string };
          context?: { open_chat_id?: string; open_message_id?: string };
          open_chat_id?: string;
          open_message_id?: string;
          tenant_key?: string;
          action?: { value?: unknown };
        };
        return callbacks.onCardAction({
          openId: event.operator?.open_id ?? null,
          tenantKey: event.operator?.tenant_key ?? event.tenant_key ?? null,
          chatId: event.context?.open_chat_id ?? event.open_chat_id ?? null,
          messageId:
            event.context?.open_message_id ?? event.open_message_id ?? null,
          value: event.action?.value,
        });
      },
    });
    void socket
      .start({ eventDispatcher: dispatcher })
      .catch((error: unknown) => {
        callbacks.onError(
          error instanceof Error ? error : new Error('The connection failed.'),
        );
      });
    return () => {
      socket.close();
    };
  }
}
