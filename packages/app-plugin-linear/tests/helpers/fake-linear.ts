import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';

export const GOOD_KEY = 'lin_api_good';

export interface FakeIssue {
  id: string;
  identifier: string;
  title: string;
  description: string | null;
  url: string;
  updatedAt: string;
  state: { type: string };
  assignee?: { name: string } | null;
}

const TEAMS = [
  { id: 'team-eng', key: 'ENG', name: 'Engineering', private: false },
  { id: 'team-ops', key: 'OPS', name: 'Operations', private: true },
];

/** Linear played by a local GraphQL server: the viewer, teams, members, issues, new issues and its file storage. */
export class FakeLinear {
  public readonly issues = new Map<string, FakeIssue>();
  public readonly created: Record<string, unknown>[] = [];
  /** What reached the upload address: the path, the size and the type. */
  public readonly uploads: { path: string; size: number; type: string }[] = [];
  public readonly web = 'https://linear.test';
  public port = 0;
  private server?: Server;
  private clock = Date.parse('2026-11-01T00:00:00Z');

  public get apiUrl(): string {
    return `http://127.0.0.1:${this.port}/graphql`;
  }

  public issue(identifier: string, values: Partial<FakeIssue> = {}): FakeIssue {
    const existing = [...this.issues.values()].find(
      (one) => one.identifier === identifier,
    );
    const value: FakeIssue = {
      id: existing?.id ?? randomUUID(),
      identifier,
      title: `Issue ${identifier}`,
      description: `Body ${identifier}`,
      url: `${this.web}/noco/issue/${identifier}/slug`,
      updatedAt: new Date((this.clock += 60_000)).toISOString(),
      state: { type: 'started' },
      ...values,
    };
    this.issues.set(value.id, value);
    return value;
  }

  private find(id: string): FakeIssue | undefined {
    return (
      this.issues.get(id) ??
      [...this.issues.values()].find(
        (one) => one.identifier === id.toUpperCase(),
      )
    );
  }

  public async start(): Promise<void> {
    this.server = createServer((request, response) => {
      let raw = '';
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        raw += String(chunk);
      });
      request.on('end', () => {
        // Linear's storage takes the bytes at the address it gave, without the API key.
        if (request.method === 'PUT' && request.url?.startsWith('/upload/')) {
          this.uploads.push({
            path: request.url,
            size: Buffer.concat(chunks).byteLength,
            type: String(request.headers['content-type']),
          });
          response.statusCode = 200;
          response.end();
          return;
        }
        const send = (value: unknown, status = 200) => {
          response.statusCode = status;
          response.setHeader('content-type', 'application/json');
          response.end(JSON.stringify(value));
        };
        if (request.headers.authorization !== GOOD_KEY)
          return send(
            {
              errors: [
                {
                  message: 'Authentication required, not authenticated',
                  extensions: { type: 'authentication error' },
                },
              ],
            },
            400,
          );
        const { query, variables } = JSON.parse(raw) as {
          query: string;
          variables: Record<string, unknown>;
        };
        if (query.includes('viewer'))
          return send({
            data: {
              viewer: {
                name: 'Noco Bot',
                email: 'bot@noco.test',
                organization: { name: 'Noco' },
              },
            },
          });
        if (query.includes('members(')) {
          const team = TEAMS.find((one) => one.key === variables.key);
          return send({
            data: {
              teams: {
                nodes: team
                  ? [
                      {
                        members: {
                          nodes: [
                            {
                              id: 'user-ada',
                              name: 'Ada Lovelace',
                              displayName: 'ada',
                              email: 'ada@noco.test',
                              active: true,
                            },
                            {
                              id: 'user-gone',
                              name: 'Gone',
                              displayName: 'gone',
                              email: 'gone@noco.test',
                              active: false,
                            },
                          ],
                        },
                      },
                    ]
                  : [],
              },
            },
          });
        }
        if (query.includes('teams(filter'))
          return send({
            data: {
              teams: {
                nodes: TEAMS.filter((team) => team.key === variables.key),
              },
            },
          });
        if (query.includes('teams(first'))
          return send({ data: { teams: { nodes: TEAMS } } });
        if (query.includes('fileUpload')) {
          const n = this.uploads.length + 1;
          return send({
            data: {
              fileUpload: {
                success: true,
                uploadFile: {
                  uploadUrl: `http://127.0.0.1:${this.port}/upload/${n}`,
                  assetUrl: `https://uploads.linear.test/${n}/${String(variables.filename)}`,
                  headers: [{ key: 'x-goog-meta-test', value: 'yes' }],
                },
              },
            },
          });
        }
        if (query.includes('issueCreate')) {
          const input = variables.input as {
            teamId: string;
            title: string;
            description?: string;
            assigneeId?: string;
          };
          this.created.push(input);
          const team = TEAMS.find((one) => one.id === input.teamId)!;
          const made = this.issue(`${team.key}-${200 + this.created.length}`, {
            title: input.title,
            description: input.description ?? null,
            assignee:
              input.assigneeId === 'user-ada' ? { name: 'Ada Lovelace' } : null,
          });
          return send({
            data: { issueCreate: { success: true, issue: made } },
          });
        }
        if (query.includes('issue(id')) {
          const found = this.find(String(variables.id));
          return found
            ? send({ data: { issue: found } })
            : send({
                data: null,
                errors: [{ message: 'Entity not found: Issue' }],
              });
        }
        return send({ errors: [{ message: 'Unknown query' }] }, 400);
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
