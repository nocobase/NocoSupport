// GitHub's REST API, as much of it as a task needs: who the token is, an issue, a new issue.

import {
  ExternalApiError,
  type ExternalAssignee,
  type ExternalIssue,
  type NewIssueWords,
} from '../support-external/types.js';

const DEFAULT_API_URL = 'https://api.github.com';
const DEFAULT_WEB_URL = 'https://github.com';
const TIMEOUT_MS = 15_000;

export const GITHUB_NOT_FOUND = 'GITHUB_NOT_FOUND';
export const GITHUB_UNAUTHORIZED = 'GITHUB_UNAUTHORIZED';
export const GITHUB_FORBIDDEN = 'GITHUB_FORBIDDEN';
export const GITHUB_UNREACHABLE = 'GITHUB_UNREACHABLE';
export const GITHUB_REFUSED = 'GITHUB_REFUSED';

export class GithubApiError extends ExternalApiError {
  constructor(code: string, status: number) {
    super(code, status, `GitHub answered ${code} (${status}).`);
    this.name = 'GithubApiError';
  }
}

/**
 * An issue or a pull request, as a task keeps it: its key is `owner/repo#12` in lower case (GitHub's names are not case
 * sensitive), its label `Owner/Repo#12` as GitHub writes it.
 */
export type GithubIssue = ExternalIssue;

export interface GithubRef {
  readonly repo: string;
  readonly number: number;
}

const REPO = /^[\w.-]+\/[\w.-]+$/u;

export const isGithubRepo = (value: string): boolean => REPO.test(value);

/** A pasted link, or `owner/repo#12`; null for anything else, so only GitHub's own address is ever asked. */
export function parseGithubRef(
  text: string,
  webUrl: string = DEFAULT_WEB_URL,
): GithubRef | null {
  const value = text.trim();
  const short = /^([\w.-]+\/[\w.-]+)#(\d{1,9})$/u.exec(value);
  if (short) return { repo: short[1], number: Number(short[2]) };
  const base = webUrl.replace(/\/+$/u, '');
  if (!value.startsWith(`${base}/`)) return null;
  const path =
    /^([\w.-]+\/[\w.-]+)\/(?:issues|pull)\/(\d{1,9})(?:[/?#].*)?$/u.exec(
      value.slice(base.length + 1),
    );
  return path ? { repo: path[1], number: Number(path[2]) } : null;
}

/**
 * How to show an issue or a pull request: GitHub's own address keeps the owner's and the repository's spelling and
 * says which of the two it is, while the key a task keeps is in lower case for matching.
 */
export function githubLabelOf(
  url: string,
  key: string,
): { readonly label: string; readonly pull: boolean } {
  const found =
    /\/([\w.-]+\/[\w.-]+)\/(issues|pull)\/(\d{1,9})(?:[/?#]|$)/u.exec(url);
  return found
    ? { label: `${found[1]}#${found[3]}`, pull: found[2] === 'pull' }
    : { label: key, pull: false };
}

type Payload = Record<string, unknown>;

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/** Who an issue is assigned to: every login, joined; nothing said where the answer has neither field. */
function assigneeOf(payload: Payload): { assignee?: string | null } {
  if (Array.isArray(payload.assignees))
    return {
      assignee:
        (payload.assignees as Payload[])
          .map((user) => text(user.login))
          .filter(Boolean)
          .join(', ') || null,
    };
  if ('assignee' in payload)
    return {
      assignee: text((payload.assignee as Payload | null)?.login) || null,
    };
  return {};
}

/** What a task keeps of an issue or a pull request, from the API's answer or a webhook's. */
export function issueOf(repo: string, payload: Payload): GithubIssue {
  const key = `${repo}#${Number(payload.number)}`.toLowerCase();
  const url = text(payload.html_url);
  const shown = githubLabelOf(url, `${repo}#${Number(payload.number)}`);
  return {
    key,
    label: shown.label,
    // The issues API answers a pull request with a `pull_request` field; a webhook's pull request has its own address.
    pull: shown.pull || typeof payload.pull_request === 'object',
    title: text(payload.title).slice(0, 255),
    body:
      typeof payload.body === 'string' && payload.body.trim()
        ? payload.body.slice(0, 30000)
        : null,
    closed: payload.state === 'closed',
    url,
    updatedAt: new Date(text(payload.updated_at)),
    ...assigneeOf(payload),
  };
}

/** The repository an answer says the issue is in: a moved issue answers from its new home. */
function repoOf(body: Payload, asked: string): string {
  const found = /\/repos\/([\w.-]+\/[\w.-]+)$/u.exec(text(body.repository_url));
  return found?.[1] ?? asked;
}

export class GithubGateway {
  private readonly apiUrl: string;

  constructor(
    private readonly token: string,
    apiUrl: string = DEFAULT_API_URL,
  ) {
    this.apiUrl = apiUrl.replace(/\/+$/u, '');
  }

  private async request(
    path: string,
    init: { method?: string; json?: unknown } = {},
  ): Promise<Payload> {
    let response: Response;
    try {
      response = await fetch(`${this.apiUrl}${path}`, {
        method: init.method ?? 'GET',
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${this.token}`,
          'user-agent': 'NocoSupport',
          'x-github-api-version': '2022-11-28',
          ...(init.json === undefined
            ? {}
            : { 'content-type': 'application/json' }),
        },
        ...(init.json === undefined ? {} : { body: JSON.stringify(init.json) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new GithubApiError(GITHUB_UNREACHABLE, 0);
    }
    if (response.ok) return (await response.json()) as Payload;
    const { status } = response;
    if (status === 401) throw new GithubApiError(GITHUB_UNAUTHORIZED, status);
    // A repository the token cannot see answers 404 too: GitHub does not say which it is.
    if (status === 404 || status === 410)
      throw new GithubApiError(GITHUB_NOT_FOUND, status);
    if (status === 403 || status === 429)
      throw new GithubApiError(GITHUB_FORBIDDEN, status);
    if (status >= 500) throw new GithubApiError(GITHUB_UNREACHABLE, status);
    throw new GithubApiError(GITHUB_REFUSED, status);
  }

  /** The account the token is. */
  async viewer(): Promise<{ login: string }> {
    const body = await this.request('/user');
    return { login: text(body.login) };
  }

  /** A repository as GitHub names it, and whether it takes issues: what a default repository has to be. */
  async repository(
    repo: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }> {
    const body = await this.request(`/repos/${repo}`);
    return {
      fullName: text(body.full_name) || repo,
      hasIssues: body.has_issues !== false,
    };
  }

  /**
   * The repositories the account behind the token works in that the token can read and that take issues, most recently
   * changed first, at most a hundred. Read is all it says: a fine-grained token reads every public repository, so some
   * listed may refuse a new issue, which only opening one tells.
   */
  async repositories(): Promise<
    readonly { readonly fullName: string; readonly private: boolean }[]
  > {
    const body = (await this.request(
      '/user/repos?per_page=100&sort=updated',
    )) as unknown;
    const rows = Array.isArray(body) ? (body as Payload[]) : [];
    return rows
      .filter((row) => row.has_issues !== false && text(row.full_name))
      .map((row) => ({
        fullName: text(row.full_name),
        private: row.private === true,
      }));
  }

  async issue({ repo, number }: GithubRef): Promise<GithubIssue> {
    const body = await this.request(`/repos/${repo}/issues/${number}`);
    return issueOf(repoOf(body, repo), body);
  }

  async createIssue(repo: string, input: NewIssueWords): Promise<GithubIssue> {
    const body = await this.request(`/repos/${repo}/issues`, {
      method: 'POST',
      json: {
        title: input.title,
        body: input.body ?? '',
        ...(input.assignee ? { assignees: [input.assignee] } : {}),
      },
    });
    return issueOf(repoOf(body, repo), body);
  }

  /** Who an issue in the repository can be assigned to: those with push access, as GitHub lists them. */
  async assignees(repo: string): Promise<readonly ExternalAssignee[]> {
    const body = (await this.request(
      `/repos/${repo}/assignees?per_page=100`,
    )) as unknown;
    return ((Array.isArray(body) ? body : []) as Record<string, unknown>[])
      .filter((user) => text(user.login))
      .map((user) => ({ id: text(user.login), name: text(user.login) }));
  }
}
