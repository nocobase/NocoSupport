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
  DEFAULT_LINEAR_WEB_URL,
  LINEAR_NOT_FOUND,
  LinearApiError,
  type LinearRef,
  type LinearClient,
} from '@nocobase/app-plugin-linear/server';

/**
 * The demo dataset's Linear connection: its key is this placeholder, sealed as any other, and a gateway opened with it
 * is `DemoLinearGateway`, which never reaches Linear. No key Linear issues looks like it.
 */
export const DEMO_LINEAR_TOKEN = 'nocobase-demo-linear-key';
/** The account the demo connection says it is. */
export const DEMO_LINEAR_LOGIN = 'demo@perchwood.demo.example';
/** The made-up team the demo's Linear tasks are in and its new issues go to. */
export const DEMO_LINEAR_TEAM = 'DEMO';
const DEMO_TEAM_NAME = 'Perchwood Demo';
const WORKSPACE = 'perchwood-demo';

const notFound = (): LinearApiError =>
  new LinearApiError(LINEAR_NOT_FOUND, 200);

/**
 * Linear as the demo connection plays it, as the demo mailbox records its mail as sent: the one made-up team, which
 * takes new issues numbered after the last one the demo knows and answers any of its identifiers as an open issue.
 * Every other team is one the key cannot see.
 */
export class DemoLinearGateway implements LinearClient {
  constructor(private readonly nextNumber: () => Promise<number>) {}

  viewer(): Promise<{ login: string }> {
    return Promise.resolve({ login: DEMO_LINEAR_LOGIN });
  }

  repository(
    container: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }> {
    if (container.trim().toUpperCase() !== DEMO_LINEAR_TEAM)
      return Promise.reject(notFound());
    return Promise.resolve({ fullName: DEMO_LINEAR_TEAM, hasIssues: true });
  }

  repositories(): Promise<readonly IssueContainer[]> {
    return Promise.resolve([
      { fullName: DEMO_LINEAR_TEAM, name: DEMO_TEAM_NAME, private: false },
    ]);
  }

  issue({ id }: LinearRef): Promise<TrackedIssue> {
    const number = new RegExp(`^${DEMO_LINEAR_TEAM}-(\\d+)$`, 'iu').exec(
      id,
    )?.[1];
    if (!number) return Promise.reject(notFound());
    return Promise.resolve(
      demoLinearIssue(Number(number), {
        title: `${DEMO_LINEAR_TEAM}-${number}`,
        body: null,
      }),
    );
  }

  /** A file goes nowhere: the demo's issues link it by a made-up address. */
  uploadFile(input: { readonly filename: string }): Promise<string> {
    return Promise.resolve(
      `https://uploads.linear.app/${WORKSPACE}/${encodeURIComponent(input.filename)}`,
    );
  }

  async createIssue(container: string, input: NewIssue): Promise<TrackedIssue> {
    await this.repository(container);
    return {
      ...demoLinearIssue(await this.nextNumber(), input),
      assignee: demoAssigneeName(input.assignee ?? undefined),
    };
  }

  async assignees(container: string): Promise<readonly IssueAssignee[]> {
    await this.repository(container);
    return DEMO_ASSIGNEES;
  }
}

/** An open issue in the made-up team, keyed by its identifier: the demo's issues never move. */
export function demoLinearIssue(
  number: number,
  input: { readonly title: string; readonly body: string | null },
  options: { readonly updatedAt?: Date } = {},
): TrackedIssue {
  const label = `${DEMO_LINEAR_TEAM}-${number}`;
  return {
    key: label.toLowerCase(),
    label,
    kind: 'issue',
    title: input.title,
    body: input.body,
    closed: false,
    url: `${DEFAULT_LINEAR_WEB_URL}/${WORKSPACE}/issue/${label}`,
    updatedAt: options.updatedAt ?? new Date(),
  };
}
