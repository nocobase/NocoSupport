// GitHub's REST API, as much of it as issue tracking and an agent's reading need: who the token is, an issue, a new
// issue, and searches, discussions, releases and files.

import {
  IssueTrackerError,
  type IssueAssignee,
  type IssueComment,
  type NewIssue,
  type TrackedIssue,
} from '@nocobase/app-plugin-issue-tracking/server';

export const DEFAULT_API_URL = 'https://api.github.com';
export const DEFAULT_WEB_URL = 'https://github.com';
const TIMEOUT_MS = 15_000;

export const GITHUB_NOT_FOUND = 'GITHUB_NOT_FOUND';
export const GITHUB_UNAUTHORIZED = 'GITHUB_UNAUTHORIZED';
export const GITHUB_FORBIDDEN = 'GITHUB_FORBIDDEN';
export const GITHUB_UNREACHABLE = 'GITHUB_UNREACHABLE';
export const GITHUB_REFUSED = 'GITHUB_REFUSED';
export const GITHUB_INVALID_QUERY = 'GITHUB_INVALID_QUERY';
export const GITHUB_RATE_LIMITED = 'GITHUB_RATE_LIMITED';

/** Read only GitHub's diagnostic fields. Validation errors can add their reason in `errors[].message`. */
async function refusalMessages(response: Response): Promise<string[]> {
  try {
    const body = (await response.json()) as Payload | null;
    return [
      text(body?.message),
      ...rowsOf(body?.errors).map((row) => text(row.message)),
    ]
      .map((message) => message.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function safeRefusal(messages: readonly string[], token: string, path: string) {
  const query = new URL(path, DEFAULT_API_URL).searchParams.get('q') ?? '';
  const words = query.split(' repo:')[0];
  let detail = messages.join(' ');
  for (const value of [token, query, words]) {
    if (!value) continue;
    for (const form of new Set([
      value,
      encodeURIComponent(value),
      new URLSearchParams({ q: value }).toString().slice(2),
    ]))
      detail = detail.replaceAll(form, '[redacted]');
  }
  return (
    detail
      .replace(/\b(?:Bearer\s+|github_pat_|gh[pousr]_)[\w.-]+/giu, '[redacted]')
      .replace(/https?:\/\/\S+/giu, '[redacted URL]')
      .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/gu, '[redacted email]')
      .replace(/\p{Cc}+/gu, ' ')
      .slice(0, 500) || undefined
  );
}

/** What GitHub answered, by code (`GITHUB_NOT_FOUND`, `GITHUB_RATE_LIMITED`…), with a redacted diagnostic for logs. */
export class GithubApiError extends IssueTrackerError {
  public override readonly name: string = 'GithubApiError';

  public constructor(code: string, status: number, detail?: string) {
    super(code, status, `GitHub answered ${code} (${status}).`, detail);
  }
}

class IssueSearchTypeRequired extends GithubApiError {
  constructor(detail?: string) {
    super(GITHUB_INVALID_QUERY, 422, detail);
  }
}

/**
 * An issue or a pull request, as a link keeps it: its key is `owner/repo#12` in lower case (GitHub's names are not case
 * sensitive), its label `Owner/Repo#12` as GitHub writes it.
 */
export type GithubIssue = TrackedIssue;

export interface GithubRef {
  readonly repo: string;
  readonly number: number;
}

const REPO = /^[\w.-]+\/[\w.-]+$/u;

/** `owner/repo`; a `.` or `..` in either place would name another address once it is put in one. */
export const isGithubRepo = (value: string): boolean =>
  REPO.test(value) &&
  value.split('/').every((part) => part !== '.' && part !== '..');

const refOf = (found: RegExpExecArray): GithubRef | null =>
  isGithubRepo(found[1])
    ? { repo: found[1], number: Number(found[2]) }
    : null;

/** A pasted link, or `owner/repo#12`; null for anything else, so only GitHub's own address is ever asked. */
export function parseGithubRef(
  text: string,
  webUrl: string = DEFAULT_WEB_URL,
): GithubRef | null {
  const value = text.trim();
  const short = /^([\w.-]+\/[\w.-]+)#(\d{1,9})$/u.exec(value);
  if (short) return refOf(short);
  const base = webUrl.replace(/\/+$/u, '');
  if (!value.startsWith(`${base}/`)) return null;
  const path =
    /^([\w.-]+\/[\w.-]+)\/(?:issues|pull)\/(\d{1,9})(?:[/?#].*)?$/u.exec(
      value.slice(base.length + 1),
    );
  return path ? refOf(path) : null;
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
    kind:
      shown.pull || typeof payload.pull_request === 'object' ? 'pull' : 'issue',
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

/** A comment's id, which GitHub answers as a number; empty where there is none. */
export function commentIdOf(payload: Payload): string {
  return typeof payload.id === 'number' || typeof payload.id === 'string'
    ? String(payload.id)
    : '';
}

/**
 * A comment on an issue or pull request's conversation, as the issue comments API and the `issue_comment` webhook answer
 * it; null for a bot's (a CI report, a dependency update), which is no one's word on the issue.
 */
export function commentOf(payload: Payload): IssueComment | null {
  const user = payload.user as Payload | undefined;
  const id = commentIdOf(payload);
  if (user?.type === 'Bot' || !id) return null;
  return {
    id,
    author: text(user?.login) || null,
    body: text(payload.body),
    url: text(payload.html_url) || null,
    createdAt: new Date(text(payload.created_at)),
    updatedAt: new Date(text(payload.updated_at) || text(payload.created_at)),
  };
}

/** The repository an answer says the issue is in: a moved issue answers from its new home. */
function repoOf(body: Payload, asked: string): string {
  const found = /\/repos\/([\w.-]+\/[\w.-]+)$/u.exec(text(body.repository_url));
  return found?.[1] ?? asked;
}

// What the agents read.

const MOST_SEARCH_HITS = 10;
const HIT_CHARACTERS = 500;
const BODY_CHARACTERS = 4000;
const COMMENT_CHARACTERS = 1500;
const MOST_COMMENTS = 20;
const COMMENTS_PAGE = 100;
const MOST_LINKED = 10;
const MOST_RELEASES = 50;
const RELEASE_CHARACTERS = 3000;
const MOST_COMMITS = 50;
const FRAGMENT_CHARACTERS = 600;
const MOST_FILE_LINES = 2000;
const FILE_CHARACTERS = 60_000;

export interface GithubRepository {
  readonly fullName: string;
  readonly hasIssues: boolean;
}

export interface GithubIssueHit {
  /** `owner/repo#12`, as GitHub spells it. */
  readonly ref: string;
  readonly number: number;
  readonly title: string;
  readonly state: string;
  readonly pull: boolean;
  readonly merged: boolean;
  readonly url: string;
  readonly updatedAt: string;
  readonly excerpt: string | null;
}

export interface GithubLinkedPull {
  readonly ref: string;
  readonly title: string;
  readonly state: string;
  readonly merged: boolean;
  readonly url: string;
}

export interface GithubThread {
  readonly ref: string;
  readonly title: string;
  readonly state: string;
  readonly pull: boolean;
  readonly merged: boolean;
  readonly url: string;
  readonly body: string | null;
  readonly labels: readonly string[];
  readonly comments: readonly {
    readonly author: string;
    readonly at: string;
    readonly body: string | null;
  }[];
  /** Pull requests that mention it, which is how GitHub links a fix. */
  readonly linkedPulls: readonly GithubLinkedPull[];
  /** The commit that closed it, when a commit did. */
  readonly closedBy: {
    /** The repository the commit is in, which need not be the issue's. */
    readonly repo: string;
    readonly sha: string;
    readonly url: string;
  } | null;
}

export interface GithubRelease {
  readonly tag: string;
  readonly name: string;
  readonly prerelease: boolean;
  readonly publishedAt: string;
  readonly url: string;
  readonly notes: string | null;
}

export interface GithubComparison {
  readonly base: string;
  readonly head: string;
  readonly total: number;
  readonly url: string;
  readonly commits: readonly {
    readonly sha: string;
    readonly title: string;
    readonly url: string;
  }[];
}

export interface GithubCodeHit {
  readonly repo: string;
  readonly path: string;
  readonly url: string;
  readonly fragments: readonly string[];
}

export interface GithubFile {
  readonly path: string;
  /** The tag read, or null for the default branch. */
  readonly ref: string | null;
  readonly url: string;
  /** A directory's entries; null for a file. */
  readonly entries: readonly string[] | null;
  readonly content: string | null;
  readonly truncated: boolean;
}

const rowsOf = (value: unknown): Payload[] =>
  Array.isArray(value)
    ? (value as unknown[]).filter(
        (row): row is Payload => typeof row === 'object' && row !== null,
      )
    : [];

const excerptOf = (value: unknown, most: number): string | null =>
  typeof value === 'string' && value.trim() ? value.slice(0, most) : null;

/** `owner/repo#12` from an API's `repository_url`. */
const refOfUrl = (repositoryUrl: string, number: number): string =>
  `${/\/repos\/([\w.-]+\/[\w.-]+)$/u.exec(repositoryUrl)?.[1] ?? ''}#${number}`;

/** A commit's repository and page from its API address (`…/repos/o/r/commits/sha`). */
const commitOf = (apiUrl: string): { repo: string; url: string } => {
  const found = /\/repos\/([\w.-]+\/[\w.-]+)\/commits\/([0-9a-f]+)$/u.exec(
    apiUrl,
  );
  return found
    ? {
        repo: found[1],
        url: `${DEFAULT_WEB_URL}/${found[1]}/commit/${found[2]}`,
      }
    : { repo: '', url: '' };
};

/** A qualifier that names where to search, wherever it stands: a model or a ticket's words may not widen a search. */
const WHERE = /(?<![\w.-])-?(?:repo|org|user|owner):(?:"[^"]*"?|[^\s()]+)/giu;

/**
 * A search over exactly `repos`. What `q` says is text to match, never GitHub's search syntax: a qualifier naming
 * where to search is dropped, then colons, parentheses, quotes and the words AND, OR and NOT, so no qualifier
 * (`(repo:x)`, `user:"a b"`) and no grouping can survive to widen it. Each repository is then added as GitHub's own `repo:` qualifier. The reader still
 * drops any answer from elsewhere (`agent-reader.ts`).
 */
const CODE_SEARCH_WIDENING = 3;

const SOURCE_EXTENSIONS = new Set(
  'ts tsx mts cts js jsx mjs cjs vue svelte py go java kt rb rs php cs c h cc cpp hpp swift scala sql sh'.split(
    ' ',
  ),
);

/** Whether a file found by a code search is source code: by its extension, and never a changelog. */
export function isSourcePath(path: string): boolean {
  const name = path.split('/').at(-1) ?? '';
  if (/^changelog/iu.test(name)) return false;
  const dot = name.lastIndexOf('.');
  return dot > 0 && SOURCE_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
}

export function scopedQuery(q: string, repos: readonly string[]): string {
  const words = q
    .replace(WHERE, ' ')
    .replace(/[:()"\\]/gu, ' ')
    .split(/\s+/u)
    .filter((word) => word && !/^-?(?:AND|OR|NOT)$/u.test(word))
    .map((word) => word.replace(/^-+/u, ''))
    .filter(Boolean)
    .join(' ')
    .slice(0, 200)
    .trim();
  return [words, ...repos.map((repo) => `repo:${repo}`)]
    .filter(Boolean)
    .join(' ');
}

export interface GithubGatewayOptions {
  /**
   * Called before each request GitHub is sent; it may throw to stop it. The agents' reader counts what a run asks with
   * it (`agent-reader.ts`).
   */
  readonly beforeRequest?: (kind?: 'issueSearchFallback') => void;
}

export class GithubGateway {
  private readonly apiUrl: string;

  constructor(
    private readonly token: string,
    apiUrl: string = DEFAULT_API_URL,
    protected readonly options: GithubGatewayOptions = {},
  ) {
    this.apiUrl = apiUrl.replace(/\/+$/u, '');
  }

  /** One request is about to be asked of GitHub. */
  protected spend(kind?: 'issueSearchFallback'): void {
    this.options.beforeRequest?.(kind);
  }

  private async request(
    path: string,
    init: {
      method?: string;
      json?: unknown;
      accept?: string;
      issueSearchFallback?: boolean;
    } = {},
  ): Promise<Payload> {
    this.spend(init.issueSearchFallback ? 'issueSearchFallback' : undefined);
    let response: Response;
    try {
      response = await fetch(`${this.apiUrl}${path}`, {
        method: init.method ?? 'GET',
        headers: {
          accept: init.accept ?? 'application/vnd.github+json',
          authorization: `Bearer ${this.token}`,
          'user-agent': 'NocoBase',
          'x-github-api-version': '2022-11-28',
          ...(init.json === undefined
            ? {}
            : { 'content-type': 'application/json' }),
        },
        ...(init.json === undefined ? {} : { body: JSON.stringify(init.json) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new GithubApiError(
        GITHUB_UNREACHABLE,
        0,
        error instanceof Error && error.name === 'TimeoutError'
          ? 'GitHub request timed out.'
          : 'No HTTP response from GitHub.',
      );
    }
    const { status } = response;
    if (response.ok) {
      let body: Payload;
      try {
        body = (await response.json()) as Payload;
      } catch (error) {
        throw new GithubApiError(
          GITHUB_UNREACHABLE,
          status,
          error instanceof SyntaxError
            ? 'GitHub returned invalid JSON.'
            : 'GitHub response could not be read.',
        );
      }
      if (path.startsWith('/search/') && !Array.isArray(body?.items))
        throw new GithubApiError(
          GITHUB_UNREACHABLE,
          status,
          'GitHub search response did not contain a result list.',
        );
      return body;
    }
    const messages = await refusalMessages(response);
    const detail = safeRefusal(messages, this.token, path);
    if (status === 401)
      throw new GithubApiError(GITHUB_UNAUTHORIZED, status, detail);
    // A repository the token cannot see answers 404 too: GitHub does not say which it is.
    if (status === 404 || status === 410)
      throw new GithubApiError(GITHUB_NOT_FOUND, status, detail);
    if (
      status === 429 ||
      (status === 403 &&
        (response.headers.get('x-ratelimit-remaining') === '0' ||
          response.headers.has('retry-after') ||
          messages.some((message) =>
            /\b(?:secondary rate limit|rate limit exceeded)\b/iu.test(message),
          )))
    )
      throw new GithubApiError(GITHUB_RATE_LIMITED, status, detail);
    if (status === 403)
      throw new GithubApiError(GITHUB_FORBIDDEN, status, detail);
    if (status === 422 && path.startsWith('/search/')) {
      // GitHub also returns 422 for a search scope that does not exist or is inaccessible.
      const inaccessible = messages.some((message) =>
        /cannot be searched.*(?:do not have permission|do not exist)/iu.test(
          message,
        ),
      );
      if (
        !inaccessible &&
        path.startsWith('/search/issues?') &&
        !init.issueSearchFallback &&
        messages.some((message) =>
          /^Query must include 'is:issue' or 'is:pull-request'\.?$/iu.test(
            message,
          ),
        )
      )
        throw new IssueSearchTypeRequired(detail);
      throw new GithubApiError(
        inaccessible ? GITHUB_NOT_FOUND : GITHUB_INVALID_QUERY,
        status,
        detail,
      );
    }
    if (status >= 500)
      throw new GithubApiError(GITHUB_UNREACHABLE, status, detail);
    throw new GithubApiError(GITHUB_REFUSED, status, detail);
  }

  /** The account the token is. */
  async viewer(): Promise<{ login: string }> {
    const body = await this.request('/user');
    return { login: text(body.login) };
  }

  /** A repository as GitHub names it, and whether it takes issues: what a default repository has to be. */
  async repository(repo: string): Promise<GithubRepository> {
    const body = await this.request(`/repos/${repo}`);
    return {
      fullName: text(body.full_name) || repo,
      hasIssues: body.has_issues !== false,
    };
  }

  /**
   * Whether the token reads the repository's contents: its commits, releases and files. A fine-grained token without
   * Contents read is refused there while the repository itself still answers.
   */
  async readsContents(repo: string): Promise<boolean> {
    return this.reads(`/repos/${repo}/commits?per_page=1`);
  }

  /** Whether the token reads the repository's issues; a fine-grained token without Issues is refused there. */
  async readsIssues(repo: string): Promise<boolean> {
    return this.reads(`/repos/${repo}/issues?per_page=1`);
  }

  /** Whether the token reads the repository's pull requests; a fine-grained token without Pull requests is refused there. */
  async readsPullRequests(repo: string): Promise<boolean> {
    return this.reads(`/repos/${repo}/pulls?per_page=1`);
  }

  /** Whether a listing of the repository answers: false when GitHub refuses it or hides it, which it does for a token lacking the permission. */
  private async reads(path: string): Promise<boolean> {
    try {
      await this.request(path);
      return true;
    } catch (error) {
      // An empty repository has no commits to list, which is not a refusal.
      if (error instanceof GithubApiError && error.status === 409) return true;
      if (
        error instanceof GithubApiError &&
        (error.code === GITHUB_FORBIDDEN || error.code === GITHUB_NOT_FOUND)
      )
        return false;
      throw error;
    }
  }

  /**
   * The repositories the account behind the token works in that the token can read, most recently changed first, at
   * most a hundred; with `issuesOnly`, only those that take issues, the ones a new issue may go to. Read is all it says:
   * a fine-grained token reads every public repository, so some listed may refuse a new issue, which only opening one
   * tells.
   */
  async repositories(
    options: { readonly issuesOnly?: boolean } = {},
  ): Promise<
    readonly { readonly fullName: string; readonly private: boolean }[]
  > {
    const body = (await this.request(
      '/user/repos?per_page=100&sort=updated',
    )) as unknown;
    const rows = Array.isArray(body) ? (body as Payload[]) : [];
    return rows
      .filter(
        (row) =>
          text(row.full_name) &&
          !(options.issuesOnly && row.has_issues === false),
      )
      .map((row) => ({
        fullName: text(row.full_name),
        private: row.private === true,
      }));
  }

  async issue({ repo, number }: GithubRef): Promise<GithubIssue> {
    const body = await this.request(`/repos/${repo}/issues/${number}`);
    return issueOf(repoOf(body, repo), body);
  }

  /** An issue's or pull request's conversation comments changed at or after `since`, oldest first, at most a hundred. */
  async issueComments(
    { repo, number }: GithubRef,
    since: Date | null,
  ): Promise<readonly IssueComment[]> {
    const body = (await this.request(
      `/repos/${repo}/issues/${number}/comments?per_page=100${since ? `&since=${encodeURIComponent(since.toISOString())}` : ''}`,
    )) as unknown;
    return ((Array.isArray(body) ? body : []) as Payload[])
      .map(commentOf)
      .filter((comment): comment is IssueComment => comment !== null);
  }

  async createIssue(repo: string, input: NewIssue): Promise<GithubIssue> {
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
  async assignees(repo: string): Promise<readonly IssueAssignee[]> {
    const body = (await this.request(
      `/repos/${repo}/assignees?per_page=100`,
    )) as unknown;
    return ((Array.isArray(body) ? body : []) as Record<string, unknown>[])
      .filter((user) => text(user.login))
      .map((user) => ({ id: text(user.login), name: text(user.login) }));
  }
  // What the agents read: searches, a discussion, releases and files. Each answer is cut to what a model needs.

  /** Issues and pull requests in `repos` matching `q`, best match first. */
  async searchIssues(
    q: string,
    repos: readonly string[],
    limit: number = MOST_SEARCH_HITS,
  ): Promise<readonly GithubIssueHit[]> {
    const query = scopedQuery(q, repos);
    const search = async (scoped: string, issueSearchFallback = false) =>
      rowsOf(
        (
          await this.request(
            `/search/issues?q=${encodeURIComponent(scoped)}&per_page=${limit}`,
            { issueSearchFallback },
          )
        ).items,
      );
    let items: Payload[];
    try {
      items = await search(query);
    } catch (error) {
      if (!(error instanceof IssueSearchTypeRequired)) throw error;
      const issues = await search(`${query} is:issue`, true);
      const pulls = await search(`${query} is:pull-request`, true);
      items = [...issues, ...pulls]
        .sort((a, b) => Number(b.score ?? 0) - Number(a.score ?? 0))
        .slice(0, limit);
    }
    return items.map((item) => ({
      ref: refOfUrl(text(item.repository_url), Number(item.number)),
      number: Number(item.number),
      title: text(item.title).slice(0, 255),
      state: text(item.state),
      pull: typeof item.pull_request === 'object' && item.pull_request !== null,
      merged: Boolean((item.pull_request as Payload | null)?.merged_at),
      url: text(item.html_url),
      updatedAt: text(item.updated_at),
      excerpt: excerptOf(item.body, HIT_CHARACTERS),
    }));
  }

  /**
   * The latest `MOST_COMMENTS` comments, oldest first. GitHub lists them oldest first with no other order, so the last
   * page of a hundred is read, and the one before it only when the last holds fewer than are wanted.
   */
  private async latestComments(
    repo: string,
    number: number,
    count: number,
  ): Promise<Payload[]> {
    if (!count) return [];
    const last = Math.max(1, Math.ceil(count / COMMENTS_PAGE));
    const page = (n: number) =>
      this.request(
        `/repos/${repo}/issues/${number}/comments?per_page=${COMMENTS_PAGE}&page=${n}`,
      ).then(rowsOf);
    const tail = await page(last);
    const before =
      tail.length < MOST_COMMENTS && last > 1 ? await page(last - 1) : [];
    return [...before, ...tail].slice(-MOST_COMMENTS);
  }

  /**
   * An issue or a pull request with its latest comments, the pull requests that mention it and the commit that closed
   * it: three requests, four when the latest comments straddle two pages.
   */
  async issueThread({ repo, number }: GithubRef): Promise<GithubThread> {
    const body = await this.request(`/repos/${repo}/issues/${number}`);
    const count = Number(body.comments) || 0;
    const [comments, timeline] = await Promise.all([
      this.latestComments(repo, number, count),
      this.request(`/repos/${repo}/issues/${number}/timeline?per_page=100`),
    ]);
    const events = rowsOf(timeline);
    const linked = new Map<string, GithubLinkedPull>();
    for (const event of events) {
      if (event.event !== 'cross-referenced') continue;
      const source = (event.source as Payload | undefined)?.issue as
        Payload | undefined;
      if (!source || typeof source.pull_request !== 'object') continue;
      const ref = refOfUrl(text(source.repository_url), Number(source.number));
      linked.set(ref, {
        ref,
        title: text(source.title).slice(0, 255),
        state: text(source.state),
        merged: Boolean((source.pull_request as Payload | null)?.merged_at),
        url: text(source.html_url),
      });
    }
    const closing = events
      .filter((event) => event.event === 'closed' && text(event.commit_id))
      .map((event) => ({
        sha: text(event.commit_id).slice(0, 12),
        ...commitOf(text(event.commit_url)),
      }));
    return {
      ref: `${repoOf(body, repo)}#${number}`,
      title: text(body.title).slice(0, 255),
      state: text(body.state),
      pull: typeof body.pull_request === 'object' && body.pull_request !== null,
      merged: Boolean((body.pull_request as Payload | null)?.merged_at),
      url: text(body.html_url),
      body: excerptOf(body.body, BODY_CHARACTERS),
      labels: rowsOf(body.labels)
        .map((label) => text(label.name))
        .filter(Boolean),
      comments: comments.map((comment) => ({
        author: text((comment.user as Payload | undefined)?.login),
        at: text(comment.created_at),
        body: excerptOf(comment.body, COMMENT_CHARACTERS),
      })),
      linkedPulls: [...linked.values()].slice(0, MOST_LINKED),
      closedBy: closing.at(-1) ?? null,
    };
  }

  /** The repository's releases, newest first, drafts left out. */
  async releases(
    repo: string,
    limit: number = MOST_RELEASES,
  ): Promise<readonly GithubRelease[]> {
    const body = await this.request(
      `/repos/${repo}/releases?per_page=${limit}`,
    );
    return rowsOf(body)
      .filter((release) => release.draft !== true && text(release.tag_name))
      .map((release) => ({
        tag: text(release.tag_name),
        name: text(release.name).slice(0, 255),
        prerelease: release.prerelease === true,
        publishedAt: text(release.published_at),
        url: text(release.html_url),
        notes: excerptOf(release.body, RELEASE_CHARACTERS),
      }));
  }

  /** Whether `tag` is a tag of the repository. */
  async hasTag(repo: string, tag: string): Promise<boolean> {
    try {
      await this.request(
        `/repos/${repo}/git/ref/tags/${encodeURIComponent(tag)}`,
      );
      return true;
    } catch (error) {
      if (error instanceof GithubApiError && error.code === GITHUB_NOT_FOUND)
        return false;
      throw error;
    }
  }

  /** The commits from `base` to `head`, newest last, at most `MOST_COMMITS` of the latest. */
  async compare(
    repo: string,
    base: string,
    head: string,
  ): Promise<GithubComparison> {
    const body = await this.request(
      `/repos/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`,
    );
    const commits = rowsOf(body.commits);
    return {
      base,
      head,
      total: Number(body.total_commits) || commits.length,
      url: text(body.html_url),
      commits: commits.slice(-MOST_COMMITS).map((commit) => ({
        sha: text(commit.sha).slice(0, 12),
        title: text((commit.commit as Payload | undefined)?.message)
          .split('\n')[0]
          .slice(0, 200),
        url: text(commit.html_url),
      })),
    };
  }

  /**
   * Code in `repos` matching `q`. GitHub searches only the default branch; a file at another version is read with
   * `file`.
   */
  async searchCode(
    q: string,
    repos: readonly string[],
    limit: number = MOST_SEARCH_HITS,
  ): Promise<readonly GithubCodeHit[]> {
    // Source files only: a changelog or a document matches the words of a problem far more often than code does, and
    // says what was released, not what the code does. GitHub's search cannot be told so reliably, so more are asked
    // for and the rest are dropped here.
    const body = await this.request(
      `/search/code?q=${encodeURIComponent(scopedQuery(q, repos))}&per_page=${limit * CODE_SEARCH_WIDENING}`,
      { accept: 'application/vnd.github.text-match+json' },
    );
    return rowsOf(body.items)
      .map((item) => ({
        repo: text((item.repository as Payload | undefined)?.full_name),
        path: text(item.path),
        url: text(item.html_url),
        fragments: rowsOf(item.text_matches)
          .map((match) => text(match.fragment).slice(0, FRAGMENT_CHARACTERS))
          .filter(Boolean)
          .slice(0, 2),
      }))
      .filter((hit) => isSourcePath(hit.path))
      .slice(0, limit);
  }

  /** A file at `ref`, or at the default branch when there is none; a directory lists its entries. */
  async file(
    repo: string,
    path: string,
    ref: string | null,
  ): Promise<GithubFile> {
    const parts = path.split('/').filter(Boolean);
    // A `..` would be resolved by the URL and reach outside the repository; GitHub has no such file.
    if (!parts.length || parts.some((part) => part === '.' || part === '..'))
      throw new GithubApiError(GITHUB_NOT_FOUND, 404);
    const encoded = parts.map((part) => encodeURIComponent(part)).join('/');
    const body = (await this.request(
      `/repos/${repo}/contents/${encoded}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`,
    )) as unknown;
    if (Array.isArray(body))
      return {
        path,
        ref,
        url: '',
        entries: (body as Payload[]).map((entry) => text(entry.path)),
        content: null,
        truncated: false,
      };
    const one = body as Payload;
    const decoded =
      one.encoding === 'base64'
        ? Buffer.from(text(one.content), 'base64').toString('utf8')
        : text(one.content);
    const lines = decoded.split('\n');
    const kept = lines
      .slice(0, MOST_FILE_LINES)
      .join('\n')
      .slice(0, FILE_CHARACTERS);
    return {
      path: text(one.path) || path,
      ref,
      url: text(one.html_url),
      entries: null,
      content: kept,
      truncated: kept.length < decoded.length,
    };
  }
}
