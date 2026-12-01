import { createServer, type Server } from 'node:http';

import { markdownToAdf } from '../../server/adf.js';

export const EMAIL = 'bot@noco.test';
export const TOKEN = 'jira-api-token';

export interface FakeIssue {
  id: string;
  key: string;
  fields: {
    summary: string;
    description: unknown;
    updated: string;
    status: { statusCategory: { key: string } };
    assignee?: { displayName: string } | null;
  };
}

const PROJECTS = [
  { id: '1', key: 'SUP', name: 'Support', isPrivate: false },
  { id: '2', key: 'OPS', name: 'Operations', isPrivate: true },
];

/** Jira Cloud played by a local server: the account, projects, issues, assignable people, new issues and attachments. */
export class FakeJira {
  public readonly issues = new Map<string, FakeIssue>();
  public readonly created: Record<string, any>[] = [];
  public readonly attachments: { key: string; name: string }[] = [];
  /** Names of files whose upload is refused. */
  public readonly refusedFiles = new Set<string>();
  private server?: Server;
  private ids = 10_000;
  private clock = Date.parse('2026-11-01T00:00:00Z');
  public port = 0;

  public get site(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  // As Jira writes it: an offset without its colon.
  private tick(): string {
    return new Date((this.clock += 60_000)).toISOString().replace('Z', '+0000');
  }

  public find(idOrKey: string): FakeIssue | undefined {
    return (
      this.issues.get(idOrKey) ??
      [...this.issues.values()].find((one) => one.key === idOrKey.toUpperCase())
    );
  }

  public issue(
    key: string,
    values: Partial<FakeIssue['fields']> = {},
  ): FakeIssue {
    const existing = this.find(key);
    const value: FakeIssue = {
      id: existing?.id ?? String(++this.ids),
      key,
      fields: {
        summary: `Issue ${key}`,
        description: markdownToAdf(`Body ${key}`),
        updated: this.tick(),
        status: { statusCategory: { key: 'indeterminate' } },
        ...values,
      },
    };
    this.issues.set(value.id, value);
    return value;
  }

  public async start(): Promise<void> {
    this.server = createServer((request, response) => {
      let raw = '';
      request.on('data', (chunk) => {
        raw += String(chunk);
      });
      request.on('end', () => {
        const send = (status: number, value?: unknown) => {
          response.statusCode = status;
          response.setHeader('content-type', 'application/json');
          response.end(status === 204 ? '' : JSON.stringify(value ?? {}));
        };
        const expected = `Basic ${Buffer.from(`${EMAIL}:${TOKEN}`).toString('base64')}`;
        if (request.headers.authorization !== expected) return send(401);
        const url = new URL(request.url ?? '/', this.site);
        if (url.pathname === '/rest/api/3/myself')
          return send(200, { emailAddress: EMAIL, displayName: 'Noco Bot' });
        if (url.pathname === '/rest/api/3/project/search')
          return send(200, { values: PROJECTS });
        const project = /^\/rest\/api\/3\/project\/([^/]+)$/u.exec(
          url.pathname,
        );
        if (project) {
          const found = PROJECTS.find((one) => one.key === project[1]);
          if (!found) return send(404);
          return send(200, {
            ...found,
            issueTypes: [
              { id: '10003', name: 'Epic', subtask: false, hierarchyLevel: 1 },
              { id: '10002', name: 'Sub-task', subtask: true },
              { id: '10001', name: 'Task', subtask: false, hierarchyLevel: 0 },
            ],
          });
        }
        const attaching = /^\/rest\/api\/3\/issue\/([^/]+)\/attachments$/u.exec(
          url.pathname,
        );
        if (attaching && request.method === 'POST') {
          if (request.headers['x-atlassian-token'] !== 'no-check')
            return send(403);
          const name = /filename="([^"]+)"/u.exec(raw)?.[1] ?? '';
          if (this.refusedFiles.has(name)) return send(413);
          this.attachments.push({
            key: decodeURIComponent(attaching[1]!),
            name,
          });
          return send(200, [
            {
              id: String(this.attachments.length),
              filename: name,
              content: `${this.site}/rest/api/3/attachment/content/${this.attachments.length}`,
            },
          ]);
        }
        const updating = /^\/rest\/api\/3\/issue\/([^/]+)$/u.exec(url.pathname);
        if (updating && request.method === 'PUT') {
          const target = this.find(decodeURIComponent(updating[1]!));
          if (!target) return send(404);
          const body = JSON.parse(raw) as { fields: Record<string, unknown> };
          target.fields.description = body.fields.description;
          return send(204);
        }
        if (url.pathname === '/rest/api/3/user/assignable/search')
          return send(
            200,
            url.searchParams.get('project') === 'SUP'
              ? [
                  {
                    accountId: 'acc-ada',
                    accountType: 'atlassian',
                    displayName: 'Ada Lovelace',
                    emailAddress: 'ada@noco.test',
                    active: true,
                  },
                  {
                    accountId: 'acc-bot',
                    accountType: 'app',
                    displayName: 'Automation',
                    active: true,
                  },
                  {
                    accountId: 'acc-gone',
                    accountType: 'atlassian',
                    displayName: 'Gone',
                    active: false,
                  },
                ]
              : [],
          );
        if (url.pathname === '/rest/api/3/issue' && request.method === 'POST') {
          const body = JSON.parse(raw) as { fields: Record<string, any> };
          this.created.push(body.fields);
          const made = this.issue(
            `${String(body.fields.project.key)}-${300 + this.created.length}`,
            {
              summary: String(body.fields.summary),
              description: body.fields.description ?? null,
            },
          );
          return send(201, { id: made.id, key: made.key });
        }
        const one = /^\/rest\/api\/3\/issue\/([^/]+)$/u.exec(url.pathname);
        const found = one ? this.find(decodeURIComponent(one[1]!)) : undefined;
        return found ? send(200, found) : send(404);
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
