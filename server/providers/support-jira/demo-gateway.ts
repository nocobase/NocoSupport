import {
  DEMO_ASSIGNEES,
  demoAssigneeName,
} from '../support-external/demo-assignees.js';
import type {
  IssueAssignee,
  IssueContainer,
  NewIssue,
  TrackedIssue,
} from '@nocobase/app-plugin-issue-tracking/server';
import {
  JIRA_NOT_FOUND,
  JiraApiError,
  type JiraRef,
  type JiraClient,
} from '@nocobase/app-plugin-jira/server';

/**
 * The demo dataset's Jira connection: its credential is this placeholder, sealed as any other, and a gateway opened
 * with it is `DemoJiraGateway`, which never reaches Jira.
 */
export const DEMO_JIRA_TOKEN = 'nocobase-demo-jira-credential';
/** The account the demo connection says it is. */
export const DEMO_JIRA_LOGIN = 'demo@perchwood.demo.example';
/** The made-up project the demo's Jira tasks are in and its new issues go to. */
export const DEMO_JIRA_PROJECT = 'SUP';
/** The made-up site it says it is on. */
export const DEMO_JIRA_SITE = 'https://perchwood-demo.atlassian.net';
const DEMO_PROJECT_NAME = 'Perchwood Support';

const notFound = (): JiraApiError => new JiraApiError(JIRA_NOT_FOUND, 404);

/**
 * Jira as the demo connection plays it: the one made-up project, which takes new issues numbered after the last one the
 * demo knows and answers any of its keys as an open issue. Every other project is one the account cannot see.
 */
export class DemoJiraGateway implements JiraClient {
  constructor(private readonly nextNumber: () => Promise<number>) {}

  viewer(): Promise<{ login: string }> {
    return Promise.resolve({ login: DEMO_JIRA_LOGIN });
  }

  repository(
    container: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }> {
    if (container.trim().toUpperCase() !== DEMO_JIRA_PROJECT)
      return Promise.reject(notFound());
    return Promise.resolve({ fullName: DEMO_JIRA_PROJECT, hasIssues: true });
  }

  repositories(): Promise<readonly IssueContainer[]> {
    return Promise.resolve([
      { fullName: DEMO_JIRA_PROJECT, name: DEMO_PROJECT_NAME, private: false },
    ]);
  }

  issue({ key }: JiraRef): Promise<TrackedIssue> {
    const number = new RegExp(`^${DEMO_JIRA_PROJECT}-(\\d+)$`, 'iu').exec(
      key,
    )?.[1];
    if (!number) return Promise.reject(notFound());
    return Promise.resolve(
      demoJiraIssue(Number(number), {
        title: `${DEMO_JIRA_PROJECT}-${number}`,
        body: null,
      }),
    );
  }

  async createIssue(container: string, input: NewIssue): Promise<TrackedIssue> {
    await this.repository(container);
    return {
      ...demoJiraIssue(await this.nextNumber(), input),
      assignee: demoAssigneeName(input.assignee ?? undefined),
    };
  }

  async assignees(container: string): Promise<readonly IssueAssignee[]> {
    await this.repository(container);
    return DEMO_ASSIGNEES;
  }

  /** A made-up address on the made-up site: nothing is sent. */
  attach(key: string, file: { readonly filename: string }): Promise<string> {
    return Promise.resolve(
      `${DEMO_JIRA_SITE}/secure/attachment/${key}/${encodeURIComponent(file.filename)}`,
    );
  }

  describe(): Promise<void> {
    return Promise.resolve();
  }
}

/** An open issue in the made-up project, keyed by its key: the demo's issues never move. */
export function demoJiraIssue(
  number: number,
  input: { readonly title: string; readonly body: string | null },
  options: { readonly updatedAt?: Date } = {},
): TrackedIssue {
  const label = `${DEMO_JIRA_PROJECT}-${number}`;
  return {
    key: label.toLowerCase(),
    label,
    kind: 'issue',
    title: input.title,
    body: input.body,
    closed: false,
    url: `${DEMO_JIRA_SITE}/browse/${label}`,
    updatedAt: options.updatedAt ?? new Date(),
  };
}
