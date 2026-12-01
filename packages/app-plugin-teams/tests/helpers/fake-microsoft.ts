import { createServer, type Server } from 'node:http';

import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';

// Microsoft played by a local server: the token endpoint, the keys that sign activities, and a Bot Framework service
// address that answers members, teams and posts.

export const APP_ID = '11111111-1111-1111-1111-111111111111';
export const TENANT = '22222222-2222-2222-2222-222222222222';
export const SECRET = 'teams-secret';
export const BOT = `28:${APP_ID}`;

export interface FakeMicrosoft {
  readonly origin: string;
  readonly serviceUrl: string;
  readonly posted: { conversation: string; text: string }[];
  /** Signs an activity's token as the Bot Framework does, for the service address given or the fake's own. */
  sign(options?: {
    readonly serviceUrl?: string;
    readonly audience?: string;
    readonly stranger?: boolean;
  }): Promise<string>;
  close(): Promise<void>;
}

export async function startFakeMicrosoft(): Promise<FakeMicrosoft> {
  const pair = await generateKeyPair('RS256');
  const stranger: CryptoKey = (await generateKeyPair('RS256')).privateKey;
  const jwk = {
    ...(await exportJWK(pair.publicKey)),
    kid: 'test',
    alg: 'RS256',
    use: 'sig',
  };
  const posted: { conversation: string; text: string }[] = [];
  const server: Server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const url = decodeURIComponent((request.url ?? '').split('?')[0]!);
      const answer = (value: unknown, status = 200) => {
        response.statusCode = status;
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(value));
      };
      if (url === '/keys') return answer({ keys: [jwk] });
      if (url.endsWith('/oauth2/v2.0/token')) {
        const body = new URLSearchParams(raw);
        if (body.get('client_secret') !== SECRET)
          return answer(
            { error: 'invalid_client', error_codes: [7000215] },
            401,
          );
        return answer({ access_token: 'bot-token', expires_in: 3600 });
      }
      if (request.headers.authorization !== 'Bearer bot-token')
        return answer({ error: { code: 'Unauthorized' } }, 401);
      const api = url.replace(/^\/smba\/v3\//, '');
      const member = /^conversations\/(.+)\/members\/(.+)$/.exec(api);
      if (member)
        return answer({
          id: member[2],
          name: `name-${member[2]!.slice(3)}`,
          tenantId: TENANT,
          userRole: 'user',
        });
      const teams = /^teams\/([^/]+)(\/conversations)?$/.exec(api);
      if (teams)
        return answer(
          teams[2]
            ? { conversations: [] }
            : { id: teams[1], name: 'Acme team' },
        );
      const activities = /^conversations\/(.+)\/activities$/.exec(api);
      if (activities && request.method === 'POST') {
        posted.push({
          conversation: activities[1]!,
          text: (JSON.parse(raw) as { text: string }).text,
        });
        return answer({ id: `${Date.now()}` }, 201);
      }
      return answer({ error: { code: 'NotFound' } }, 404);
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const origin = `http://127.0.0.1:${port}`;
  const serviceUrl = `${origin}/smba/`;
  return {
    origin,
    serviceUrl,
    posted,
    sign: (options = {}) =>
      new SignJWT({ serviceurl: options.serviceUrl ?? serviceUrl })
        .setProtectedHeader({ alg: 'RS256', kid: 'test' })
        .setIssuer('https://api.botframework.com')
        .setAudience(options.audience ?? APP_ID)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(options.stranger ? stranger : pair.privateKey),
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
