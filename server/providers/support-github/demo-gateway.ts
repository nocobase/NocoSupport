import {
  GITHUB_NOT_FOUND,
  GithubApiError,
  GithubGateway,
  type GithubIssue,
  type GithubRef,
} from './gateway.js';
import {
  DEMO_ASSIGNEES,
  demoAssigneeName,
} from '../support-external/demo-assignees.js';
import type {
  ExternalAssignee,
  NewIssueWords,
} from '../support-external/types.js';

/**
 * The demo dataset's connection: its token is this placeholder, sealed as any other, and a gateway opened with it is
 * `DemoGithubGateway`, which never reaches GitHub. No token GitHub issues looks like it.
 */
export const DEMO_GITHUB_TOKEN = 'nocobase-demo-token';
/** The account the demo connection says it is. */
export const DEMO_GITHUB_LOGIN = 'nocobase-demo';
/** The made-up repository the demo's tasks follow and its new issues go to. */
export const DEMO_GITHUB_REPO = 'nocobase-demo/nocobase';

const WEB_URL = 'https://github.com';

const isDemoRepo = (repo: string): boolean =>
  repo.toLowerCase() === DEMO_GITHUB_REPO;

const notFound = (): GithubApiError =>
  new GithubApiError(GITHUB_NOT_FOUND, 404);

/**
 * GitHub as the demo connection plays it, as the demo mailbox records its mail as sent: the one made-up repository,
 * which takes new issues numbered after the last one the demo knows and answers any of its numbers as an open issue.
 * Every other repository is one the token cannot see.
 */
export class DemoGithubGateway extends GithubGateway {
  constructor(private readonly nextNumber: () => Promise<number>) {
    super(DEMO_GITHUB_TOKEN);
  }

  override viewer(): Promise<{ login: string }> {
    return Promise.resolve({ login: DEMO_GITHUB_LOGIN });
  }

  override repository(
    repo: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }> {
    if (!isDemoRepo(repo)) return Promise.reject(notFound());
    return Promise.resolve({ fullName: DEMO_GITHUB_REPO, hasIssues: true });
  }

  override repositories(): Promise<
    readonly { readonly fullName: string; readonly private: boolean }[]
  > {
    return Promise.resolve([{ fullName: DEMO_GITHUB_REPO, private: false }]);
  }

  override issue({ repo, number }: GithubRef): Promise<GithubIssue> {
    if (!isDemoRepo(repo)) return Promise.reject(notFound());
    return Promise.resolve(
      demoIssue(number, { title: `Issue #${number}`, body: null }),
    );
  }

  override async createIssue(
    repo: string,
    input: NewIssueWords,
  ): Promise<GithubIssue> {
    if (!isDemoRepo(repo)) throw notFound();
    return {
      ...demoIssue(await this.nextNumber(), input),
      assignee: demoAssigneeName(input.assignee),
    };
  }

  override assignees(repo: string): Promise<readonly ExternalAssignee[]> {
    if (!isDemoRepo(repo)) return Promise.reject(notFound());
    return Promise.resolve(DEMO_ASSIGNEES);
  }
}

/** An open issue in the made-up repository. */
export function demoIssue(
  number: number,
  input: { readonly title: string; readonly body: string | null },
  options: { readonly pull?: boolean; readonly updatedAt?: Date } = {},
): GithubIssue {
  const label = `${DEMO_GITHUB_REPO}#${number}`;
  return {
    key: label.toLowerCase(),
    label,
    pull: options.pull === true,
    title: input.title,
    body: input.body,
    closed: false,
    url: `${WEB_URL}/${DEMO_GITHUB_REPO}/${options.pull ? 'pull' : 'issues'}/${number}`,
    updatedAt: options.updatedAt ?? new Date(),
  };
}
