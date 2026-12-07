import { createServer, type Server } from 'node:http';

// Feishu played by a local server, so the official SDK's real requests are what is tested; only the long connection,
// which needs Feishu itself, is left out. Point the plugin at it with `feishu.baseUrl` (`base`).

export const BOT = 'ou_bot';
export const GOOD_SECRET = 'good-secret';

export interface FakeFeishu {
  readonly base: string;
  readonly replies: { messageId: string; body: Record<string, unknown> }[];
  readonly uploads: string[];
  readonly chats: Map<
    string,
    { name: string; external: boolean; topic?: boolean }
  >;
  readonly resources: Map<
    string,
    { type: string; mimeType: string; bytes: Uint8Array }
  >;
  replyStatus: { code: number; msg: string };
  close(): Promise<void>;
}

export async function startFakeFeishu(): Promise<FakeFeishu> {
  const port = 42000 + Math.floor(Math.random() * 9000);
  let server: Server | null = null;
  const state: FakeFeishu = {
    base: `http://127.0.0.1:${port}`,
    replies: [],
    uploads: [],
    chats: new Map(),
    resources: new Map(),
    replyStatus: { code: 0, msg: 'ok' },
    close: () =>
      new Promise((resolve) => {
        server?.close(() => resolve());
      }),
  };
  server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const url = new URL(request.url ?? '/', 'http://x');
      const answer = (body: unknown) => {
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(body));
      };
      if (url.pathname.endsWith('/tenant_access_token/internal')) {
        const { app_secret: secret } = JSON.parse(raw) as {
          app_secret: string;
        };
        answer(
          secret === GOOD_SECRET
            ? { code: 0, tenant_access_token: 't-token', expire: 7200 }
            : { code: 10014, msg: 'app secret invalid' },
        );
        return;
      }
      if (request.headers.authorization !== 'Bearer t-token') {
        response.statusCode = 400;
        answer({ code: 99991663, msg: 'token invalid' });
        return;
      }
      if (url.pathname === '/open-apis/bot/v3/info') {
        answer({ code: 0, bot: { open_id: BOT, app_name: 'Support Bot' } });
        return;
      }
      if (url.pathname === '/open-apis/im/v1/chats') {
        answer({
          code: 0,
          data: {
            items: [
              {
                chat_id: 'oc_acme',
                name: 'Acme support',
                avatar: 'https://example.com/acme.png',
              },
            ],
            has_more: false,
          },
        });
        return;
      }
      if (url.pathname === '/open-apis/im/v1/images') {
        state.uploads.push(url.pathname);
        answer({
          code: 0,
          data: { image_key: `img_up_${state.uploads.length}` },
        });
        return;
      }
      const resource = /\/im\/v1\/messages\/[^/]+\/resources\/([^/]+)$/.exec(
        url.pathname,
      );
      if (resource) {
        const found = state.resources.get(decodeURIComponent(resource[1]!));
        if (!found) {
          response.statusCode = 400;
          answer({ code: 234009, msg: 'external chat not supported' });
          return;
        }
        response.setHeader('content-type', found.mimeType);
        response.end(Buffer.from(found.bytes));
        return;
      }
      const reply = /\/im\/v1\/messages\/([^/]+)\/reply$/.exec(url.pathname);
      if (reply) {
        if (state.replyStatus.code) {
          answer(state.replyStatus);
          return;
        }
        state.replies.push({
          messageId: decodeURIComponent(reply[1]!),
          body: JSON.parse(raw) as Record<string, unknown>,
        });
        answer({
          code: 0,
          data: { message_id: `om_sent_${state.replies.length}` },
        });
        return;
      }
      if (/\/im\/v1\/chats\/[^/]+\/members$/.test(url.pathname)) {
        answer({
          code: 0,
          data: {
            items: [{ member_id: 'ou_customer', name: 'Fay' }],
            has_more: false,
          },
        });
        return;
      }
      const chat = /\/im\/v1\/chats\/([^/]+)$/.exec(url.pathname);
      if (chat) {
        const found = state.chats.get(decodeURIComponent(chat[1]!));
        answer({
          code: 0,
          data: {
            name: found?.name,
            external: found?.external ?? false,
            chat_mode: found?.topic ? 'topic' : 'group',
          },
        });
        return;
      }
      response.statusCode = 404;
      answer({ code: 404, msg: 'not found' });
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(port, '127.0.0.1', resolve);
  });
  return state;
}
