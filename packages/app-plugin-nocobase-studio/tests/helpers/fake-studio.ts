import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';

export const KEY = 'studio-api-key';
export const SERVICE_KEY = 'studio-service-key';
export const OWNER = 'pm@nocobase.example';

export interface FakeIssue {
  id: string;
  identifier: string;
  title: string;
  description: string | null;
  statusKey: string;
  projectId: string;
  updatedAt: string;
}

export const PROJECTS = [
  { id: '390957186940928', name: 'NocoBase 3', visibility: 'public' },
  { id: '391140341710848', name: 'NocoCRM', visibility: 'private' },
];

/**
 * NocoBase Studio played by a local server under its application path: `x-api-key`, the session route for who the key
 * is, projects, people, issues and uploads. `SERVICE_KEY` is an organization key, which owns nothing.
 */
export class FakeStudio {
  public readonly issues = new Map<string, FakeIssue>();
  public readonly created: Record<string, unknown>[] = [];
  public readonly uploads: { name: string; type: string }[] = [];
  public readonly members: {
    userId: string;
    name: string;
    email: string | null;
  }[] = [{ userId: 'u-ann', name: 'Ann', email: 'ann@nocobase.example' }];
  private server?: Server;
  private ids = 397_000_000_000_000;
  private numbers = 1400;
  private clock = Date.parse('2026-11-11T00:00:00Z');
  public port = 0;

  public get address(): string {
    return `http://127.0.0.1:${this.port}/main`;
  }

  public issue(identifier: string, values: Partial<FakeIssue> = {}): FakeIssue {
    const existing = [...this.issues.values()].find(
      (one) => one.identifier === identifier,
    );
    const value: FakeIssue = {
      id: existing?.id ?? String(++this.ids),
      identifier,
      title: `Issue ${identifier}`,
      description: `Body ${identifier}`,
      statusKey: 'backlog',
      projectId: PROJECTS[0]!.id,
      updatedAt: new Date((this.clock += 60_000)).toISOString(),
      ...values,
    };
    this.issues.set(value.id, value);
    return value;
  }

  private find(idOrIdentifier: string): FakeIssue | undefined {
    return (
      this.issues.get(idOrIdentifier) ??
      [...this.issues.values()].find(
        (one) => one.identifier === idOrIdentifier.toUpperCase(),
      )
    );
  }

  public async start(): Promise<void> {
    this.server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        const raw = Buffer.concat(chunks).toString('latin1');
        const send = (status: number, value?: unknown) => {
          response.statusCode = status;
          response.setHeader('content-type', 'application/json');
          response.end(JSON.stringify(value ?? null));
        };
        const url = new URL(request.url ?? '/', this.address);
        const path = url.pathname.replace(/^\/main\/api/u, '');
        const keyed = request.headers['x-api-key'] === KEY;
        const service = request.headers['x-api-key'] === SERVICE_KEY;
        if (path === '/auth/get-session') {
          if (service)
            return send(200, {
              session: {},
              user: {
                email: `${randomUUID()}@service.invalid`,
                name: 'Support bot',
              },
            });
          return send(
            200,
            keyed ? { session: {}, user: { email: OWNER } } : null,
          );
        }
        if (!keyed && !service)
          return send(401, { error: { reason: 'UNAUTHENTICATED' } });
        if (path === '/projects/members')
          return send(200, { data: this.members });
        if (path === '/projects/attachments' && request.method === 'POST') {
          const name = /filename="([^"]+)"/u.exec(raw)?.[1] ?? '';
          const type = /Content-Type: ([^\r\n]+)/u.exec(raw)?.[1] ?? '';
          this.uploads.push({ name, type });
          const id = `a-${this.uploads.length}`;
          return send(201, {
            data: {
              id,
              contentUrl: `/main/api/projects/attachments/${id}/content`,
            },
          });
        }
        if (path === '/projects/issues' && request.method === 'POST') {
          const body = JSON.parse(raw) as Record<string, unknown>;
          this.created.push(body);
          if (service && !body.ownerUserId)
            return send(400, { error: { reason: 'OWNER_REQUIRED' } });
          if (!PROJECTS.some((project) => project.id === body.projectId))
            return send(404, { error: { reason: 'NOT_FOUND' } });
          return send(201, {
            data: this.issue(`PM-${++this.numbers}`, {
              title: String(body.title),
              description: (body.description as string | undefined) ?? null,
              projectId: String(body.projectId),
            }),
          });
        }
        const one = /^\/projects\/issues\/([^/]+)$/u.exec(path);
        if (one) {
          const found = this.find(decodeURIComponent(one[1]!));
          return found
            ? send(200, { data: found })
            : send(404, { error: { reason: 'NOT_FOUND' } });
        }
        if (path === '/projects') return send(200, { data: PROJECTS });
        const project = /^\/projects\/([^/]+)$/u.exec(path);
        if (project) {
          const found = PROJECTS.find((item) => item.id === project[1]);
          return found
            ? send(200, { data: found })
            : send(404, { error: { reason: 'NOT_FOUND' } });
        }
        return send(404);
      });
    });
    await new Promise<void>((resolve) => {
      this.server!.listen(0, '127.0.0.1', resolve);
    });
    const address = this.server.address();
    this.port = typeof address === 'object' && address ? address.port : 0;
  }

  public async stop(): Promise<void> {
    this.server?.closeAllConnections();
    await new Promise((resolve) => this.server?.close(resolve));
  }
}
