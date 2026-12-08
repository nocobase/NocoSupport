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
  STUDIO_NOT_FOUND,
  StudioApiError,
  type StudioMember,
  type StudioRef,
  type StudioClient,
} from '@nocobase/app-plugin-nocobase-studio/server';

/**
 * The demo dataset's NocoBase Studio connection: its credential is this placeholder, sealed as any other, and a gateway
 * opened with it is `DemoStudioGateway`, which never reaches a Studio.
 */
export const DEMO_STUDIO_TOKEN = 'nocobase-demo-studio-credential';
/** The account the demo connection says it is. */
export const DEMO_STUDIO_LOGIN = 'demo@perchwood.demo.example';
/** The made-up project the demo's Studio tasks are in and its new issues go to, by its id. */
export const DEMO_STUDIO_PROJECT = '100000000000001';
/** Its issues' prefix. */
export const DEMO_STUDIO_PREFIX = 'NB';
/** The made-up server it says it is on. */
export const DEMO_STUDIO_SERVER = 'https://studio.perchwood.demo.example/main';
const DEMO_PROJECT_NAME = 'Perchwood ERP';

const notFound = (): StudioApiError =>
  new StudioApiError(STUDIO_NOT_FOUND, 404);

/**
 * Studio as the demo connection plays it: the one made-up project, which takes new issues numbered after the last one
 * the demo knows and answers any of its identifiers as an open issue. Every other project is one the key cannot see.
 */
export class DemoStudioGateway implements StudioClient {
  constructor(private readonly nextNumber: () => Promise<number>) {}

  viewer(): Promise<{ login: string }> {
    return Promise.resolve({ login: DEMO_STUDIO_LOGIN });
  }

  repository(
    container: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }> {
    if (container.trim() !== DEMO_STUDIO_PROJECT)
      return Promise.reject(notFound());
    return Promise.resolve({ fullName: DEMO_STUDIO_PROJECT, hasIssues: true });
  }

  repositories(): Promise<readonly IssueContainer[]> {
    return Promise.resolve([
      {
        fullName: DEMO_STUDIO_PROJECT,
        name: DEMO_PROJECT_NAME,
        private: false,
      },
    ]);
  }

  issue({ key }: StudioRef): Promise<TrackedIssue> {
    const number = new RegExp(`^${DEMO_STUDIO_PREFIX}-(\\d+)$`, 'iu').exec(
      key,
    )?.[1];
    if (!number) return Promise.reject(notFound());
    return Promise.resolve(
      demoStudioIssue(Number(number), {
        title: `${DEMO_STUDIO_PREFIX}-${number}`,
        body: null,
      }),
    );
  }

  async createIssue(
    container: string,
    input: NewIssue & { readonly ownerUserId?: string },
  ): Promise<TrackedIssue> {
    await this.repository(container);
    return {
      ...demoStudioIssue(await this.nextNumber(), input),
      assignee: demoAssigneeName(
        input.ownerUserId ?? input.assignee ?? undefined,
      ),
    };
  }

  async assignees(container: string): Promise<readonly IssueAssignee[]> {
    await this.repository(container);
    return DEMO_ASSIGNEES;
  }

  /** Nobody to match: a new issue in the made-up project needs no owner. */
  members(): Promise<readonly StudioMember[]> {
    return Promise.resolve([]);
  }

  /** A made-up file on the made-up server: nothing is sent. */
  upload(file: {
    readonly filename: string;
  }): Promise<{ readonly id: string; readonly url: string }> {
    const id = `demo-${encodeURIComponent(file.filename)}`;
    return Promise.resolve({
      id,
      url: `${DEMO_STUDIO_SERVER}/api/projects/attachments/${id}/content`,
    });
  }
}

/** An open issue in the made-up project, keyed by its identifier: the demo's issues never move. */
export function demoStudioIssue(
  number: number,
  input: { readonly title: string; readonly body: string | null },
  options: { readonly updatedAt?: Date } = {},
): TrackedIssue {
  const label = `${DEMO_STUDIO_PREFIX}-${number}`;
  return {
    key: label.toLowerCase(),
    label,
    kind: 'issue',
    title: input.title,
    body: input.body,
    closed: false,
    url: `${DEMO_STUDIO_SERVER}/issues/${label}`,
    updatedAt: options.updatedAt ?? new Date(),
  };
}
