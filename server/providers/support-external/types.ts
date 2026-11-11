// What a task that follows another platform's record needs from that platform, whichever it is: GitHub, Linear,
// Jira, Feishu Project or NocoBase Studio.

/** An issue (a GitHub issue or pull request, a Linear issue, a Jira issue…) as a task keeps it. */
export interface ExternalIssue {
  /** What identifies it on its platform, in lower case where the platform's names are not case sensitive. */
  readonly key: string;
  /** How the platform writes it, for people to read, such as `Owner/Repo#12` or `ENG-123`. */
  readonly label: string;
  /** A pull request rather than an issue; only GitHub has them. */
  readonly pull: boolean;
  readonly title: string;
  readonly body: string | null;
  /** Done on its platform (closed, merged, completed): the task completes with it. */
  readonly closed: boolean;
  readonly url: string;
  readonly updatedAt: Date;
  /**
   * Who it is assigned to there, as the platform names them (several on GitHub, joined); null for nobody. Left out
   * where the answer does not say (a webhook that leaves it out): what the task holds stays.
   */
  readonly assignee?: string | null;
}

/** A platform's refusal, by code: each platform's gateway throws its own codes through this. */
export class ExternalApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message = `The platform answered ${code} (${status}).`,
  ) {
    super(message);
    this.name = 'ExternalApiError';
  }
}

/**
 * Where a new issue goes: a GitHub repository, a Linear team, a Jira project. `fullName` is what is stored and typed
 * (`owner/repo`, a team key, a project key); `name`, what people read where it differs.
 */
export interface ExternalContainer {
  readonly fullName: string;
  readonly private: boolean;
  readonly name?: string;
}

/** Someone a new issue can be given to on its platform: their id there, and how they read. */
export interface ExternalAssignee {
  /** What the platform takes as the issue's assignee: a GitHub login, a Linear user's id, a Jira account id… */
  readonly id: string;
  readonly name: string;
  /** What tells two of the same name apart, such as an email. */
  readonly detail?: string | null;
}

/** A new issue's words, and who it is given to on its platform, if anyone. */
export interface NewIssueWords {
  readonly title: string;
  readonly body: string | null;
  /** An `ExternalAssignee` id, as `assignees` lists them for the container. */
  readonly assignee?: string;
}

/** The calls a task makes on a platform: who the token is, where issues go, an issue, a new issue. */
export interface ExternalGateway<Ref> {
  viewer(): Promise<{ login: string }>;
  /** One container as the platform names it, and whether it takes issues: what a default has to be. */
  repository(
    container: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }>;
  repositories(): Promise<readonly ExternalContainer[]>;
  issue(ref: Ref): Promise<ExternalIssue>;
  createIssue(container: string, input: NewIssueWords): Promise<ExternalIssue>;
  /** Who a new issue in the container can be given to. */
  assignees(container: string): Promise<readonly ExternalAssignee[]>;
}
