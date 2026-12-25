// Everything this plugin asks of WeCom's customer service API, in one place, over its documented REST API: there is no
// official Node SDK for it. WeCom answers 200 with its own `errcode`.

export const WECHAT_API_BASE = 'https://qyapi.weixin.qq.com/cgi-bin';
export const WECHAT_UNREACHABLE = 'UNREACHABLE';
const TIMEOUT_MS = 15_000;
const RENEW_BEFORE_MS = 5 * 60_000;
/** The access token has expired or been replaced: asked for anew, once. */
const TOKEN_CODES: readonly number[] = [40014, 42001];
/** Busy, and limits on how fast or how many at once. */
const RETRYABLE_CODES: readonly string[] = [
  WECHAT_UNREACHABLE,
  '-1',
  '45009',
  '45033',
];

export class WechatApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }

  get transient(): boolean {
    return RETRYABLE_CODES.includes(this.code);
  }
}

/** The most of a customer's file that is read: what an attachment of a ticket may be. */
export const MEDIA_LIMIT: number = 20 * 1024 * 1024;

/** A file's bytes, given up on past `MEDIA_LIMIT` instead of held in memory. */
async function readMedia(response: Response): Promise<ArrayBuffer> {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    // Leaving the loop cancels the download.
    if (size > MEDIA_LIMIT)
      throw new WechatApiError('MEDIA_TOO_LARGE', 'The file is too large.');
    chunks.push(new Uint8Array(chunk));
  }
  return new Blob(chunks).arrayBuffer();
}

interface WechatAnswer {
  readonly errcode?: number;
  readonly errmsg?: string;
}

export interface WechatMessage {
  readonly msgid: string;
  readonly open_kfid?: string;
  readonly external_userid?: string;
  readonly send_time?: number;
  /** 3 a customer, 4 the system, 5 a receptionist in the WeCom client. */
  readonly origin?: number;
  readonly msgtype?: string;
  readonly text?: { readonly content?: string };
  readonly image?: { readonly media_id?: string };
  readonly voice?: { readonly media_id?: string };
  readonly video?: { readonly media_id?: string };
  readonly file?: { readonly media_id?: string };
  readonly event?: {
    readonly event_type?: string;
    readonly fail_msgid?: string;
    readonly fail_type?: number;
  };
}

export interface WechatAccount {
  readonly openKfId: string;
  readonly name: string;
}

export class WechatGateway {
  private token: { value: string; until: number } | null = null;

  constructor(
    private readonly credentials: {
      readonly corpId: string;
      readonly appSecret: string;
    },
    private readonly base: string = WECHAT_API_BASE,
  ) {}

  private async fetch(url: string, init?: RequestInit): Promise<Response> {
    try {
      return await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new WechatApiError(
        WECHAT_UNREACHABLE,
        error instanceof Error ? error.message : 'WeCom could not be reached.',
      );
    }
  }

  private static async read<T extends WechatAnswer>(
    response: Response,
  ): Promise<T> {
    const answer = (await response.json().catch(() => null)) as T | null;
    if (!response.ok || !answer)
      throw new WechatApiError(
        WECHAT_UNREACHABLE,
        `WeCom answered ${response.status}.`,
      );
    return answer;
  }

  /** Signs the app in, which proves its ID and secret. */
  async signIn(force = false): Promise<string> {
    if (!force && this.token && Date.now() < this.token.until)
      return this.token.value;
    const query = new URLSearchParams({
      corpid: this.credentials.corpId,
      corpsecret: this.credentials.appSecret,
    });
    const answer = await WechatGateway.read<
      WechatAnswer & { access_token?: string; expires_in?: number }
    >(await this.fetch(`${this.base}/gettoken?${query.toString()}`));
    if (answer.errcode || !answer.access_token)
      throw new WechatApiError(
        String(answer.errcode ?? 'NO_TOKEN'),
        answer.errmsg ?? 'WeCom refused the sign-in.',
      );
    this.token = {
      value: answer.access_token,
      until: Date.now() + (answer.expires_in ?? 7200) * 1000 - RENEW_BEFORE_MS,
    };
    return this.token.value;
  }

  private async post<T extends WechatAnswer>(
    path: string,
    body: unknown,
    retried = false,
  ): Promise<T> {
    const token = await this.signIn(retried);
    const answer = await WechatGateway.read<T>(
      await this.fetch(
        `${this.base}${path}?access_token=${encodeURIComponent(token)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        },
      ),
    );
    if (answer.errcode && TOKEN_CODES.includes(answer.errcode) && !retried)
      return this.post<T>(path, body, true);
    if (answer.errcode)
      throw new WechatApiError(
        String(answer.errcode),
        answer.errmsg ?? `WeCom answered ${answer.errcode}.`,
      );
    return answer;
  }

  /** The customer service accounts this app manages. */
  async accounts(): Promise<WechatAccount[]> {
    const accounts: WechatAccount[] = [];
    for (let offset = 0; ; offset += 100) {
      const { account_list: page = [] } = await this.post<
        WechatAnswer & {
          account_list?: readonly { open_kfid: string; name?: string }[];
        }
      >('/kf/account/list', { offset, limit: 100 });
      accounts.push(
        ...page.map(({ open_kfid: openKfId, name }) => ({
          openKfId,
          name: name ?? openKfId,
        })),
      );
      if (page.length < 100) return accounts;
    }
  }

  /** The link customers open to write to an account. */
  async contactLink(openKfId: string): Promise<string> {
    const { url } = await this.post<WechatAnswer & { url?: string }>(
      '/kf/add_contact_way',
      { open_kfid: openKfId, scene: 'support' },
    );
    return url ?? '';
  }

  /** One page of what an account has received. `token` comes with a callback; without one WeCom limits this strictly. */
  async sync(input: {
    readonly openKfId: string;
    readonly cursor?: string;
    readonly token?: string;
  }): Promise<{
    messages: readonly WechatMessage[];
    nextCursor: string;
    hasMore: boolean;
  }> {
    const answer = await this.post<
      WechatAnswer & {
        next_cursor?: string;
        has_more?: number;
        msg_list?: readonly WechatMessage[];
      }
    >('/kf/sync_msg', {
      open_kfid: input.openKfId,
      limit: 1000,
      ...(input.cursor ? { cursor: input.cursor } : {}),
      ...(input.token ? { token: input.token } : {}),
    });
    return {
      messages: answer.msg_list ?? [],
      nextCursor: answer.next_cursor ?? input.cursor ?? '',
      hasMore: answer.has_more === 1,
    };
  }

  /** Taken for sending, which does not mean delivered: a failure can come later as an event. */
  async send(input: {
    readonly openKfId: string;
    readonly to: string;
    readonly text: string;
  }): Promise<string> {
    const { msgid } = await this.post<WechatAnswer & { msgid?: string }>(
      '/kf/send_msg',
      {
        touser: input.to,
        open_kfid: input.openKfId,
        msgtype: 'text',
        text: { content: input.text },
      },
    );
    return msgid ?? '';
  }

  /** Temporary media used by customer-service messages; bytes stay in multipart, never in a public URL. */
  async upload(
    type: 'image' | 'video' | 'file',
    file: { filename: string; mimeType: string; bytes: Uint8Array },
    retried = false,
  ): Promise<string> {
    const form = new FormData();
    form.append(
      'media',
      new Blob([new Uint8Array(file.bytes)], { type: file.mimeType }),
      file.filename,
    );
    const query = new URLSearchParams({
      access_token: await this.signIn(retried),
      type,
    });
    const answer = await WechatGateway.read<
      WechatAnswer & { media_id?: string }
    >(
      await this.fetch(`${this.base}/media/upload?${query}`, {
        method: 'POST',
        body: form,
      }),
    );
    if (answer.errcode && TOKEN_CODES.includes(answer.errcode) && !retried)
      return this.upload(type, file, true);
    if (answer.errcode || !answer.media_id)
      throw new WechatApiError(
        String(answer.errcode ?? 'NO_MEDIA_ID'),
        answer.errmsg ?? 'WeCom refused the file.',
      );
    return answer.media_id;
  }

  async sendMedia(input: {
    openKfId: string;
    to: string;
    type: 'image' | 'video' | 'file';
    mediaId: string;
  }): Promise<string> {
    const { msgid } = await this.post<WechatAnswer & { msgid?: string }>(
      '/kf/send_msg',
      {
        touser: input.to,
        open_kfid: input.openKfId,
        msgtype: input.type,
        [input.type]: { media_id: input.mediaId },
      },
    );
    return msgid ?? '';
  }

  /** What WeChat calls a customer. It answers only for someone who wrote within 48 hours. */
  async customerName(externalUserId: string): Promise<string | null> {
    const { customer_list: customers = [] } = await this.post<
      WechatAnswer & { customer_list?: readonly { nickname?: string }[] }
    >('/kf/customer/batchget', { external_userid_list: [externalUserId] });
    return customers[0]?.nickname ?? null;
  }

  /** A file a customer sent. WeCom keeps it for three days. */
  async media(
    mediaId: string,
    retried = false,
  ): Promise<{ data: ArrayBuffer; mimeType: string; filename: string | null }> {
    const token = await this.signIn(retried);
    const query = new URLSearchParams({
      access_token: token,
      media_id: mediaId,
    });
    const response = await this.fetch(
      `${this.base}/media/get?${query.toString()}`,
      // The address holds the token: it goes to WeCom alone.
      { redirect: 'error' },
    );
    const mimeType = (response.headers.get('content-type') ?? '')
      .split(';')[0]
      .trim();
    // A refusal comes as JSON where the file would be.
    if (!response.ok || mimeType === 'application/json') {
      const answer = await WechatGateway.read<WechatAnswer>(response);
      if (answer.errcode && TOKEN_CODES.includes(answer.errcode) && !retried)
        return this.media(mediaId, true);
      throw new WechatApiError(
        String(answer.errcode ?? 'MEDIA_FAILED'),
        answer.errmsg ?? 'The file could not be read.',
      );
    }
    const disposition = response.headers.get('content-disposition') ?? '';
    return {
      data: await readMedia(response),
      mimeType: mimeType || 'application/octet-stream',
      filename: /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? null,
    };
  }
}
