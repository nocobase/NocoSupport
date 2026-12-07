import { createServer, type Server } from 'node:http';

import { WebSocketServer } from 'ws';

// Discord played by a local server, so the official libraries' real requests are what is tested, the Gateway connection
// included. Point the plugin at it with `discord.apiUrl` (`api`).

export const BOT = '100000000000000001';
export const APPLICATION = '100000000000000002';
export const GUILD = '100000000000000006';
export const GOOD_TOKEN = 'discord-good';
export const NO_INTENT_TOKEN = 'discord-no-intent';
export const DISALLOWED_TOKEN = 'discord-disallowed';
const MESSAGE_CONTENT_LIMITED = 1 << 19;

export interface Posted {
  readonly channel: string;
  readonly content: string;
  readonly nonce: string;
  readonly enforce_nonce: boolean;
  readonly allowed_mentions: unknown;
  readonly rawFiles?: string;
  readonly message_reference?: { message_id: string };
}

export interface FakeDiscord {
  readonly api: string;
  readonly posted: Posted[];
  readonly started: { channel: string; message: string; name: string }[];
  readonly channels: Map<
    string,
    { name: string; type: number; guild_id: string; parent_id?: string }
  >;
  readonly channelErrors: Map<string, { status: number; code: number }>;
  rejectFiles: boolean;
  postError: { status: number; code: number } | null;
  /** The server's roles, its channels, and the bot's roles in it, for working out where the bot may post. */
  readonly guild: {
    roles: { id: string; permissions: string }[];
    channels: {
      id: string;
      type: number;
      name: string;
      position: number;
      permission_overwrites?: {
        id: string;
        type: number;
        allow: string;
        deny: string;
      }[];
    }[];
    memberRoles: string[];
  };
  nextId(): string;
  close(): Promise<void>;
}

export async function startFakeDiscord(): Promise<FakeDiscord> {
  const port = 51000 + Math.floor(Math.random() * 9000);
  let snowflake = 200000000000000000n;
  const state: FakeDiscord = {
    api: `http://127.0.0.1:${port}/api`,
    posted: [],
    started: [],
    channels: new Map(),
    channelErrors: new Map(),
    rejectFiles: false,
    postError: null,
    guild: { roles: [], channels: [], memberRoles: [] },
    nextId: () => String(++snowflake),
    close: () => Promise.resolve(),
  };
  const sockets = new WebSocketServer({ noServer: true });
  sockets.on('connection', (client) => {
    client.send(
      JSON.stringify({ op: 10, d: { heartbeat_interval: 45000 }, s: null }),
    );
    client.on('message', (raw) => {
      const payload = JSON.parse(String(raw)) as {
        op: number;
        d: { token?: string };
      };
      if (payload.op === 1) client.send(JSON.stringify({ op: 11 }));
      if (payload.op !== 2) return;
      if (payload.d.token === DISALLOWED_TOKEN) {
        client.close(4014, 'Disallowed intent(s).');
        return;
      }
      client.send(
        JSON.stringify({
          op: 0,
          s: 1,
          t: 'READY',
          d: {
            v: 10,
            session_id: 'session',
            resume_gateway_url: `ws://127.0.0.1:${port}/gateway`,
            user: { id: BOT, username: 'support-bot' },
            guilds: [],
            shard: [0, 1],
            application: { id: APPLICATION, flags: MESSAGE_CONTENT_LIMITED },
          },
        }),
      );
      for (const [s, t, content] of [
        [2, 'TYPING_START', 'ignored'],
        [3, 'MESSAGE_CREATE', 'delivered'],
        [4, 'CHANNEL_UPDATE', 'renamed'],
        [5, 'CHANNEL_DELETE', 'deleted'],
        [6, 'GUILD_UPDATE', 'renamed'],
        [7, 'GUILD_DELETE', 'removed'],
        [8, 'GUILD_CREATE', 'created'],
      ])
        client.send(
          JSON.stringify({
            op: 0,
            s,
            t,
            d: { id: state.nextId(), channel_id: 'C', content },
          }),
        );
    });
  });
  const server: Server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const path = decodeURIComponent(
        (request.url ?? '').split('?')[0].replace(/^\/api\/v10\//, ''),
      );
      const parts = path.split('/');
      const token = (request.headers.authorization ?? '').replace('Bot ', '');
      const answer = (value: unknown, status = 200) => {
        response.statusCode = status;
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(value));
      };
      const refuse = (status: number, code: number) => {
        answer({ code, message: `refused ${code}` }, status);
      };
      const multipart = request.headers['content-type']?.startsWith(
        'multipart/form-data',
      );
      const encoded = multipart
        ? /name="payload_json"[^\r]*\r\n\r\n([^\r]+)/.exec(raw)?.[1]
        : raw;
      const body = (encoded ? JSON.parse(encoded) : {}) as Record<
        string,
        unknown
      >;
      if (path === 'download/photo.png') {
        response.setHeader('content-type', 'image/png');
        response.end(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
        return;
      }
      if (![GOOD_TOKEN, NO_INTENT_TOKEN, DISALLOWED_TOKEN].includes(token)) {
        refuse(401, 0);
        return;
      }
      if (path === 'gateway/bot') {
        answer({
          url: `ws://127.0.0.1:${port}/gateway`,
          shards: 1,
          session_start_limit: {
            total: 1000,
            remaining: 1000,
            reset_after: 0,
            max_concurrency: 1,
          },
        });
        return;
      }
      if (path === 'users/@me') {
        answer({ id: BOT, username: 'support-bot', global_name: 'Support' });
        return;
      }
      if (path === 'applications/@me') {
        answer({
          id: APPLICATION,
          flags: token === NO_INTENT_TOKEN ? 0 : MESSAGE_CONTENT_LIMITED,
        });
        return;
      }
      if (path === 'users/@me/guilds') {
        answer([{ id: GUILD, name: 'Acme server', icon: 'a1b2c3' }]);
        return;
      }
      if (parts[0] === 'users') {
        answer({ id: parts[1], username: `name-${parts[1]}` });
        return;
      }
      if (parts[0] === 'guilds' && parts[2] === 'members') {
        answer({ user: { id: parts[3] }, roles: state.guild.memberRoles });
        return;
      }
      if (parts[0] === 'guilds' && parts[2] === 'channels') {
        answer(state.guild.channels);
        return;
      }
      if (parts[0] === 'guilds') {
        answer({
          id: parts[1],
          name: 'Acme server',
          owner_id: '100000000000000009',
          roles: state.guild.roles,
        });
        return;
      }
      if (parts[0] === 'channels' && parts.length === 2) {
        const error = state.channelErrors.get(parts[1]);
        if (error) {
          refuse(error.status, error.code);
          return;
        }
        const channel = state.channels.get(parts[1]);
        if (channel) answer({ id: parts[1], ...channel });
        else refuse(404, 10003);
        return;
      }
      if (parts[0] === 'channels' && parts[2] === 'messages') {
        if (multipart && state.rejectFiles) {
          refuse(403, 50013);
          return;
        }
        if (parts[4] === 'threads') {
          if (state.channels.has(parts[3])) {
            refuse(400, 160004);
            return;
          }
          state.channels.set(parts[3], {
            name: String(body.name),
            type: 11,
            guild_id: GUILD,
            parent_id: parts[1],
          });
          state.started.push({
            channel: parts[1],
            message: parts[3],
            name: String(body.name),
          });
          answer({ id: parts[3], type: 11, name: body.name });
          return;
        }
        if (!state.channels.has(parts[1])) {
          refuse(404, 10003);
          return;
        }
        if (state.postError) {
          refuse(state.postError.status, state.postError.code);
          return;
        }
        state.posted.push({
          rawFiles: multipart ? raw : undefined,
          ...body,
          channel: parts[1],
        } as unknown as Posted);
        answer({ id: state.nextId(), channel_id: parts[1] });
        return;
      }
      refuse(404, 0);
    });
  });
  server.on('upgrade', (request, socket, head) => {
    sockets.handleUpgrade(request, socket, head, (client) => {
      sockets.emit('connection', client, request);
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(port, '127.0.0.1', resolve);
  });
  state.close = async () => {
    sockets.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  };
  return state;
}
