import { createServer, type Server } from 'node:http';

// A local HTTP server standing in for Discord's message and webhook endpoints: it records each request and answers
// with what a test queued, so a test can see the exact request and every way Discord may answer it.

export interface RecordedRequest {
  readonly method: string;
  readonly path: string;
  readonly query: string;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly body: unknown;
}

export interface QueuedAnswer {
  readonly status: number;
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
}

export interface FakeEndpoint {
  /** The API base to configure as `discord.apiUrl`, such as `http://127.0.0.1:51234/api`. */
  readonly api: string;
  readonly requests: RecordedRequest[];
  /** Answers given in order; a request with none queued is answered 200 with `{ id: '1' }`. */
  readonly answers: QueuedAnswer[];
  close(): Promise<void>;
}

export async function startFakeEndpoint(): Promise<FakeEndpoint> {
  const requests: RecordedRequest[] = [];
  const answers: QueuedAnswer[] = [];
  const server: Server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const [path, query = ''] = (request.url ?? '').split('?');
      requests.push({
        method: request.method ?? '',
        path,
        query,
        headers: request.headers,
        body: raw ? (JSON.parse(raw) as unknown) : null,
      });
      const answer = answers.shift() ?? { status: 200, body: { id: '1' } };
      response.statusCode = answer.status;
      response.setHeader('content-type', 'application/json');
      for (const [name, value] of Object.entries(answer.headers ?? {}))
        response.setHeader(name, value);
      response.end(JSON.stringify(answer.body ?? {}));
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    api: `http://127.0.0.1:${port}/api`,
    requests,
    answers,
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
