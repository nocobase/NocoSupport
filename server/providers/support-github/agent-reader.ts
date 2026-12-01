// What the agents may read on GitHub, through the connection tasks already use: issues and pull requests, releases and
// commits, code and files, in the repositories the connection lists for them ("Agent-readable repositories") and
// nowhere else. Every read is checked here, whoever asks: GitHub is connected, the person may view the ticket and the
// tasks, and the repository is on the list. Answers are kept for a few minutes, and a run may only ask so much.
// Nothing here writes to GitHub.

import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import type { DatabaseManager } from '@nocobase/db';

import { taskPolicy } from '../../routes/support/task-access.js';
import { reachesTicket } from '../../routes/support/ticket-access.js';
import {
  GITHUB_FORBIDDEN,
  GITHUB_INVALID_QUERY,
  GITHUB_NOT_FOUND,
  GITHUB_RATE_LIMITED,
  GITHUB_UNAUTHORIZED,
  GITHUB_UNREACHABLE,
  GithubApiError,
  type GithubCodeHit,
  type GithubComparison,
  type GithubFile,
  type GithubGateway,
  type GithubIssueHit,
  type GithubRelease,
  type GithubThread,
  type GithubGatewayOptions,
  isGithubRepo,
} from '@nocobase/app-plugin-github/server';

type Row = Record<string, unknown>;

interface ReaderLogger {
  warn(context: Record<string, unknown>, message: string): void;
}

/** Where the reader finds the connection: support's GitHub (`SupportGithub`). */
export interface GithubAgentSource {
  /** The agent-readable repositories and a version of the connection, when GitHub is connected; undefined otherwise. */
  agentSource(): Promise<
    { readonly repos: AgentRepo[]; readonly version: string } | undefined
  >;
  /** The connection's read client, calling `beforeRequest` before each request. */
  agentGateway(
    beforeRequest: NonNullable<GithubGatewayOptions['beforeRequest']>,
  ): Promise<GithubGateway>;
}

/** The most repositories the agents may be given. */
export const MOST_AGENT_REPOS = 10;
/** The most calls one investigation makes. Issue search counts once, and cached answers cost nothing. Eleven since
 * code is searched for up to two names, each its own search. */
export const INVESTIGATION_GITHUB_CALLS = 11;
/** The most requests one assistant answer asks of GitHub. */
export const ASSISTANT_GITHUB_CALLS = 20;
/** How long an answer is kept. */
export const GITHUB_CACHE_MS = 10 * 60_000;
/** The most answers kept; the oldest goes first. */
export const GITHUB_CACHE_MOST = 300;
/** How long an assistant answer's count is kept after its last request. */
const BUDGET_KEPT_MS = 60 * 60_000;
const MOST_RELEASES_SINCE = 10;

/** Why a read was refused or failed, as the tools and the investigation say it. */
export const GITHUB_AGENT_ERRORS = [
  'GITHUB_NOT_CONNECTED',
  'NO_TICKET_ACCESS',
  'NO_TASK_ACCESS',
  'REPO_NOT_ALLOWED',
  'CALL_LIMIT',
  GITHUB_RATE_LIMITED,
  GITHUB_FORBIDDEN,
  GITHUB_UNAUTHORIZED,
  GITHUB_NOT_FOUND,
  GITHUB_INVALID_QUERY,
  GITHUB_UNREACHABLE,
  'GITHUB_UNAVAILABLE',
  'INVALID_REF',
] as const;
export type GithubAgentError = (typeof GITHUB_AGENT_ERRORS)[number];

export class GithubAgentRefusal extends Error {
  constructor(readonly code: GithubAgentError) {
    super(code);
    this.name = 'GithubAgentRefusal';
  }
}

/** A repository the agents may read, and whether the token reads its contents (releases, commits, code). */
export interface AgentRepo {
  readonly fullName: string;
  readonly contents: boolean;
}

/** The connection's agent-readable repositories, as saved. */
export function agentReposOf(app: Row | undefined): AgentRepo[] {
  let value: unknown = app?.agentRepos;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      value = null;
    }
  }
  if (!Array.isArray(value)) return [];
  return (value as unknown[])
    .flatMap((one) => {
      const row = one as Row | null;
      const fullName = typeof row?.fullName === 'string' ? row.fullName : '';
      return isGithubRepo(fullName)
        ? [{ fullName, contents: row?.contents !== false }]
        : [];
    })
    .slice(0, MOST_AGENT_REPOS);
}

/** How many requests a run has left. Spending past the limit refuses the request before it is sent. */
export class CallBudget {
  private spent = 0;
  private fallbackSpent = 0;

  constructor(
    readonly most: number,
    private readonly mostIssueSearchFallbackRequests = 0,
  ) {}

  get used(): number {
    return this.spent;
  }

  spend(kind?: 'issueSearchFallback'): void {
    if (
      kind === 'issueSearchFallback' &&
      this.mostIssueSearchFallbackRequests
    ) {
      if (this.fallbackSpent >= this.mostIssueSearchFallbackRequests)
        throw new GithubAgentRefusal('CALL_LIMIT');
      this.fallbackSpent += 1;
      return;
    }
    if (this.spent >= this.most) throw new GithubAgentRefusal('CALL_LIMIT');
    this.spent += 1;
  }
}

/** A version as a customer writes it (`3.2.3`, `v3.2.3`, `NocoBase 3.2.3`), and the tag it matched, if any. */
export interface ResolvedVersion {
  readonly asked: string | null;
  /** The repository's tag, or null when nothing matched and the default branch is read. */
  readonly tag: string | null;
}

/** The tags `version` may be written as, most likely first. */
export function tagCandidates(version: string): string[] {
  const found = /v?(\d+(?:\.\d+){1,3}(?:[-+][\w.-]+)?)/iu.exec(version.trim());
  if (!found) return [];
  return [`v${found[1]}`, found[1]];
}

export interface ChangesSince {
  readonly repo: string;
  readonly version: ResolvedVersion;
  /** Releases after the version, newest first; the latest few when the version matched nothing. */
  readonly releases: readonly GithubRelease[];
  /** Commits from the version's tag to the newest release, when both are known. */
  readonly commits: GithubComparison | null;
}

const errorOf = (error: unknown): GithubAgentRefusal => {
  if (error instanceof GithubAgentRefusal) return error;
  if (error instanceof GithubApiError) {
    switch (error.code) {
      case GITHUB_NOT_FOUND:
      case GITHUB_RATE_LIMITED:
      case GITHUB_FORBIDDEN:
      case GITHUB_UNAUTHORIZED:
      case GITHUB_INVALID_QUERY:
      case GITHUB_UNREACHABLE:
        return new GithubAgentRefusal(error.code);
    }
  }
  return new GithubAgentRefusal('GITHUB_UNAVAILABLE');
};

/**
 * The one way the agents read GitHub. One per process, as `SupportGithub` is, so its answers are shared by every
 * run in it: a run on another process asks again, which the limits bound.
 */
export class GithubAgentReader {
  private readonly cache = new Map<
    string,
    { readonly at: number; readonly value: unknown }
  >();

  private readonly budgets = new Map<
    string,
    { at: number; readonly budget: CallBudget }
  >();

  constructor(
    private readonly github: GithubAgentSource,
    private readonly database: DatabaseManager,
    private readonly logger: ReaderLogger,
    private readonly clock: () => number = () => Date.now(),
  ) {}

  /** The count of one assistant answer (`context.execution.id`), kept across its tool calls. */
  budgetFor(key: string, most: number = ASSISTANT_GITHUB_CALLS): CallBudget {
    const now = this.clock();
    for (const [other, entry] of this.budgets)
      if (now - entry.at >= BUDGET_KEPT_MS) this.budgets.delete(other);
    const kept = this.budgets.get(key);
    if (kept) {
      kept.at = now;
      return kept.budget;
    }
    const budget = new CallBudget(most);
    this.budgets.set(key, { at: now, budget });
    return budget;
  }

  /** The agent-readable repositories, when GitHub is connected; empty otherwise. */
  async repos(): Promise<AgentRepo[]> {
    return (await this.github.agentSource())?.repos ?? [];
  }

  /**
   * The agent-readable repositories `authz` may read on `ticketId`, under the same checks as `open`; empty when any
   * fails. What the assistant is told and given: their names are as much the team's as what they hold.
   */
  async reposFor(
    authz: AuthorizationContext,
    ticketId: string,
  ): Promise<AgentRepo[]> {
    const repos = await this.repos();
    if (!repos.length || !ticketId) return [];
    if (!(await reachesTicket(this.database, authz, 'view', ticketId)))
      return [];
    if (!(await taskPolicy(authz, 'view'))) return [];
    return repos;
  }

  /**
   * Reads for `authz` on `ticketId`: refused unless GitHub is connected with repositories for the agents, the person
   * may view the ticket, and they may view tasks, since what GitHub holds is the team's engineering work.
   */
  async open(
    authz: AuthorizationContext,
    ticketId: string,
    budget: CallBudget,
  ): Promise<GithubAgentSession> {
    const source = await this.github.agentSource();
    const repos = source?.repos ?? [];
    if (!source || !repos.length)
      throw new GithubAgentRefusal('GITHUB_NOT_CONNECTED');
    if (!(await reachesTicket(this.database, authz, 'view', ticketId)))
      throw new GithubAgentRefusal('NO_TICKET_ACCESS');
    if (!(await taskPolicy(authz, 'view')))
      throw new GithubAgentRefusal('NO_TASK_ACCESS');
    return new GithubAgentSession(
      this,
      await this.github.agentGateway((kind) => budget.spend(kind)),
      source.version,
      repos,
    );
  }

  /** A kept answer, or `ask`'s, kept for next time. A failure is not kept. */
  async cached<T>(
    operation: string,
    key: string,
    ask: () => Promise<T>,
  ): Promise<T> {
    const now = this.clock();
    const kept = this.cache.get(key);
    if (kept && now - kept.at < GITHUB_CACHE_MS) return kept.value as T;
    if (kept) this.cache.delete(key);
    let value: T;
    try {
      value = await ask();
    } catch (error) {
      if (error instanceof GithubApiError)
        this.logger.warn(
          {
            operation,
            code: error.code,
            status: error.status || null,
            detail: error.detail,
          },
          'GitHub agent read failed.',
        );
      throw errorOf(error);
    }
    this.cache.set(key, { at: now, value });
    while (this.cache.size > GITHUB_CACHE_MOST) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
    return value;
  }
}

/** Reads for one person on one ticket, within one run's budget. */
export class GithubAgentSession {
  constructor(
    private readonly reader: GithubAgentReader,
    private readonly gateway: GithubGateway,
    /** The connection's version: a changed connection or list asks afresh. */
    private readonly version: string,
    readonly repos: readonly AgentRepo[],
  ) {}

  /** `repo` as listed, or every listed one when none is named; anything else is refused. */
  private allowed(repo?: string | readonly string[] | null): string[] {
    const asked = (typeof repo === 'string' ? [repo] : (repo ?? []))
      .map((one) => one.trim())
      .filter(Boolean);
    if (!asked.length) return this.repos.map((one) => one.fullName);
    return asked.map((name) => {
      const found = this.repos.find(
        (one) => one.fullName.toLowerCase() === name.toLowerCase(),
      );
      if (!found) throw new GithubAgentRefusal('REPO_NOT_ALLOWED');
      return found.fullName;
    });
  }

  private cached<T>(
    parts: readonly [string, ...unknown[]],
    ask: () => Promise<T>,
  ) {
    return this.reader.cached(
      parts[0],
      JSON.stringify([this.version, ...parts]),
      ask,
    );
  }

  /** Whether `repo` is one of `repos`, as GitHub may spell it in another case; no repository is in none. */
  private static within(repo: string, repos: readonly string[]): boolean {
    const name = repo.trim().toLowerCase();
    return Boolean(name) && repos.some((one) => one.toLowerCase() === name);
  }

  /**
   * Issues and pull requests matching `q`. The query only asks GitHub for `repos`; each answer is checked again by the
   * repository it names, before it is kept or shown, and one naming none is dropped.
   */
  async searchIssues(
    q: string,
    repo?: string | null,
  ): Promise<readonly GithubIssueHit[]> {
    const repos = this.allowed(repo);
    return this.cached(['issues', repos, q.trim()], async () =>
      (await this.gateway.searchIssues(q, repos)).filter((hit) =>
        GithubAgentSession.within(hit.ref.split('#')[0] ?? '', repos),
      ),
    );
  }

  /** `owner/repo#12` or a link to it, in a listed repository. */
  async readIssue(ref: string): Promise<GithubThread> {
    const found =
      /^(?:https?:\/\/[^/]+\/)?([\w.-]+\/[\w.-]+)(?:#|\/(?:issues|pull)\/)(\d{1,9})(?:[/?#].*)?$/u.exec(
        ref.trim(),
      );
    if (!found) throw new GithubAgentRefusal('INVALID_REF');
    const [repo] = this.allowed(found[1]);
    const number = Number(found[2]);
    const thread = await this.cached(['thread', repo, number], () =>
      this.gateway.issueThread({ repo: repo, number }),
    );
    // A pull request or a commit elsewhere that mentions or closed it is named only when it is in a listed repository
    // too: its title is as much that repository's as its code.
    const listed = this.repos.map((one) => one.fullName);
    return {
      ...thread,
      linkedPulls: thread.linkedPulls.filter((pull) =>
        GithubAgentSession.within(pull.ref.split('#')[0] ?? '', listed),
      ),
      closedBy:
        thread.closedBy &&
        GithubAgentSession.within(thread.closedBy.repo, listed)
          ? thread.closedBy
          : null,
    };
  }

  /** The tag `version` is in `repo`: a release's first, then the tags themselves. */
  async resolveVersion(
    repo: string,
    version: string | null | undefined,
  ): Promise<ResolvedVersion> {
    const [name] = this.allowed(repo);
    const asked = version?.trim() ? version.trim().slice(0, 64) : null;
    const candidates = asked ? tagCandidates(asked) : [];
    if (!candidates.length) return { asked, tag: null };
    const releases = await this.releases(name);
    const release = releases.find((one) => candidates.includes(one.tag));
    if (release) return { asked, tag: release.tag };
    for (const tag of candidates)
      if (
        await this.cached(['tag', name, tag], () =>
          this.gateway.hasTag(name, tag),
        )
      )
        return { asked, tag };
    return { asked, tag: null };
  }

  private releases(repo: string): Promise<readonly GithubRelease[]> {
    return this.cached(['releases', repo], () => this.gateway.releases(repo));
  }

  /**
   * What changed after `version`: the releases since, and the commits from its tag to the newest release of the same
   * kind (a prerelease's to the newest prerelease or release, a release's to the newest release).
   */
  async changesSince(
    repo: string,
    version: string | null | undefined,
  ): Promise<ChangesSince> {
    const [name] = this.allowed(repo);
    const resolved = await this.resolveVersion(name, version);
    const releases = await this.releases(name);
    if (!resolved.tag)
      return {
        repo: name,
        version: resolved,
        releases: releases.slice(0, 3),
        commits: null,
      };
    const at = releases.findIndex((one) => one.tag === resolved.tag);
    const newer = at < 0 ? releases : releases.slice(0, at);
    const prerelease = at >= 0 && releases[at].prerelease;
    const since = newer.filter((one) => prerelease || !one.prerelease);
    const head = since[0]?.tag;
    const commits = head
      ? await this.cached(['compare', name, resolved.tag, head], () =>
          this.gateway.compare(name, resolved.tag!, head),
        ).catch((error: unknown) => {
          // Tags on different lines share no history; the releases still say what changed.
          if (
            error instanceof GithubAgentRefusal &&
            error.code === 'GITHUB_NOT_FOUND'
          )
            return null;
          throw error;
        })
      : null;
    return {
      repo: name,
      version: resolved,
      releases: since.slice(0, MOST_RELEASES_SINCE),
      commits,
    };
  }

  /** Code on the default branch, the only branch GitHub's code search covers. */
  async searchCode(
    q: string,
    repo?: string | readonly string[] | null,
  ): Promise<readonly GithubCodeHit[]> {
    const repos = this.allowed(repo);
    return this.cached(['code', repos, q.trim()], async () =>
      (await this.gateway.searchCode(q, repos)).filter((hit) =>
        GithubAgentSession.within(hit.repo, repos),
      ),
    );
  }

  /** A file at the customer's version when it matches a tag, else on the default branch, which `version.tag` says. */
  async readFile(
    repo: string,
    path: string,
    version?: string | null,
  ): Promise<{ readonly version: ResolvedVersion; readonly file: GithubFile }> {
    const [name] = this.allowed(repo);
    const resolved = await this.resolveVersion(name, version);
    const file = await this.cached(['file', name, path, resolved.tag], () =>
      this.gateway.file(name, path, resolved.tag),
    );
    return { version: resolved, file };
  }
}
