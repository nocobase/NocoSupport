import { createServer, type Server } from 'node:http';

export const GOOD_TOKEN = 'github_pat_good';

export interface FakeIssue {
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  html_url: string;
  updated_at: string;
  repository_url: string;
  assignees?: { login: string }[];
}

/** GitHub played by a local server: a user, repositories, issues, assignees and new issues. */
export class FakeGithub {
  public readonly issues = new Map<string, FakeIssue>();
  public readonly created: Record<string, unknown>[] = [];
  /** The repository listings (`issues`, `pulls`, `commits`) the token is refused, as a token lacking that permission is. */
  public readonly refused = new Set<string>();
  /** Each issue's conversation comments, keyed `owner/repo#n` in lower case; `commentQueries` what each read asked. */
  public readonly comments = new Map<string, Record<string, unknown>[]>();
  public readonly commentQueries: string[] = [];
  private server?: Server;
  public port = 0;
  public readonly web = 'https://github.test';

  public get apiUrl(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  public issue(repo: string, number: number, values: Partial<FakeIssue> = {}) {
    const issue: FakeIssue = {
      number,
      title: `Issue ${number}`,
      body: `Body ${number}`,
      state: 'open',
      html_url: `${this.web}/${repo}/issues/${number}`,
      updated_at: new Date().toISOString(),
      repository_url: `${this.apiUrl}/repos/${repo}`,
      ...values,
    };
    this.issues.set(`${repo}#${number}`.toLowerCase(), issue);
    return issue;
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
          response.end(JSON.stringify(value ?? {}));
        };
        if (request.headers.authorization !== `Bearer ${GOOD_TOKEN}`) {
          send(401, { message: 'Bad credentials' });
          return;
        }
        const url = request.url ?? '';
        if (url === '/user') return send(200, { login: 'noco-bot' });
        if (url.startsWith('/user/repos?'))
          return send(200, [
            { full_name: 'noco/app', has_issues: true, private: true },
            { full_name: 'noco/wiki', has_issues: false, private: false },
          ]);
        const repo = /^\/repos\/([^/]+\/[^/]+)$/u.exec(url);
        if (repo)
          return repo[1]!.toLowerCase() === 'noco/app'
            ? send(200, { full_name: 'noco/app', has_issues: true })
            : send(404);
        const listing =
          /^\/repos\/[^/]+\/[^/]+\/(issues|pulls|commits)\?per_page=1$/u.exec(
            url,
          );
        if (listing && request.method === 'GET')
          return this.refused.has(listing[1]!)
            ? send(403, {
                message: 'Resource not accessible by personal access token',
              })
            : send(200, []);
        if (/^\/repos\/[^/]+\/[^/]+\/assignees\?/u.test(url))
          return send(200, [{ login: 'octo-dev' }]);
        const list = /^\/repos\/([^/]+\/[^/]+)\/issues$/u.exec(url);
        if (list && request.method === 'POST') {
          const body = JSON.parse(raw) as { title: string; body: string };
          this.created.push(body);
          return send(
            201,
            this.issue(list[1]!, 500 + this.created.length, {
              title: body.title,
              body: body.body || null,
            }),
          );
        }
        const thread =
          /^\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)\/comments\?(.*)$/u.exec(url);
        if (thread) {
          this.commentQueries.push(thread[3]!);
          const since = new URLSearchParams(thread[3]!).get('since');
          return send(
            200,
            (
              this.comments.get(`${thread[1]!}#${thread[2]!}`.toLowerCase()) ??
              []
            ).filter(
              (comment) => !since || String(comment.updated_at) >= since,
            ),
          );
        }
        const one = /^\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)$/u.exec(url);
        const found = one
          ? this.issues.get(`${one[1]!}#${one[2]!}`.toLowerCase())
          : undefined;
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
