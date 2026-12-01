import { createServer, type Server } from 'node:http';

// WeCom's customer service API played by a local server: sign-in, accounts, message sync by cursor, sending, media.

export const CORP = 'wwcorp';
export const SECRET = 'wechat-secret';
export const OPEN_KF = 'wkACCOUNT';

export interface FakeWecom {
  readonly base: string;
  /** What the next sync answers, then empty. */
  queue: Record<string, unknown>[];
  readonly sent: Record<string, any>[];
  readonly syncs: { cursor?: string; token?: string; open_kfid: string }[];
  sendError: number | null;
  close(): Promise<void>;
}

export async function startFakeWecom(): Promise<FakeWecom> {
  const fake = {
    base: '',
    queue: [] as Record<string, unknown>[],
    sent: [] as Record<string, any>[],
    syncs: [] as { cursor?: string; token?: string; open_kfid: string }[],
    sendError: null as number | null,
  };
  let server: Server | null = null;
  server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const url = new URL(request.url ?? '', 'http://localhost');
      const path = url.pathname.replace(/^\/cgi-bin/u, '');
      const answer = (value: unknown) => {
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(value));
      };
      if (path === '/gettoken') {
        answer(
          url.searchParams.get('corpsecret') === SECRET
            ? { errcode: 0, access_token: 'token', expires_in: 7200 }
            : { errcode: 40001, errmsg: 'invalid credential' },
        );
        return;
      }
      const body = (raw ? JSON.parse(raw) : {}) as Record<string, any>;
      if (path === '/kf/account/list') {
        answer({
          errcode: 0,
          account_list:
            body.offset === 0 ? [{ open_kfid: OPEN_KF, name: 'Help' }] : [],
        });
        return;
      }
      if (path === '/kf/customer/batchget') {
        answer({
          errcode: 0,
          customer_list: [
            { nickname: `nick-${body.external_userid_list[0] as string}` },
          ],
        });
        return;
      }
      if (path === '/kf/sync_msg') {
        fake.syncs.push(body as (typeof fake.syncs)[number]);
        const page = fake.queue;
        fake.queue = [];
        answer({
          errcode: 0,
          next_cursor: `cursor-${fake.syncs.length}`,
          has_more: page.length ? 1 : 0,
          msg_list: page,
        });
        return;
      }
      if (path === '/kf/send_msg') {
        if (fake.sendError) {
          answer({ errcode: fake.sendError, errmsg: 'refused' });
          return;
        }
        fake.sent.push(body);
        answer({ errcode: 0, msgid: `sent-${fake.sent.length}` });
        return;
      }
      answer({ errcode: 404, errmsg: 'unknown' });
    });
  });
  await new Promise<void>((resolve) => {
    server!.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return Object.assign(fake, {
    base: `http://127.0.0.1:${port}/cgi-bin`,
    close: async () => {
      server?.closeAllConnections();
      await new Promise((resolve) => server?.close(resolve));
    },
  });
}
