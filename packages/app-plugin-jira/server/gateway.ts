// Jira Cloud's REST API (v3), as much of it as issue tracking needs: who the credentials are, the projects, an issue, a
// new issue and its attachments. A connection signs in with a site, an account's email and an API token.

import {
  IssueTrackerError,
  type IssueAssignee,
  type IssueContainer,
  type NewIssue,
  type TrackedIssue,
} from '@nocobase/app-plugin-issue-tracking/server';

import { connectionFetch } from '@nocobase/app-plugin-connections/server';

import { adfToMarkdown, markdownToAdf } from './adf.js';

const TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 60_000;

export const JIRA_NOT_FOUND = 'JIRA_NOT_FOUND';
export const JIRA_UNAUTHORIZED = 'JIRA_UNAUTHORIZED';
export const JIRA_FORBIDDEN = 'JIRA_FORBIDDEN';
export const JIRA_UNREACHABLE = 'JIRA_UNREACHABLE';
export const JIRA_REFUSED = 'JIRA_REFUSED';

/** What Jira answered, by code (`JIRA_NOT_FOUND`, `JIRA_UNAUTHORIZED`…). */
export class JiraApiError extends IssueTrackerError {
  public override readonly name: string = 'JiraApiError';

  public constructor(code: string, status: number, detail?: string) {
    super(code, status, `Jira answered ${code} (${status}).`, detail);
  }
}

/** What a connection signs in with: the site (`https://acme.atlassian.net`), an account's email and its API token. */
export interface JiraCredential {
  readonly site: string;
  readonly email: string;
  readonly token: string;
}

/** As the connection keeps it, sealed: the three parts as one JSON text. */
export const jiraCredentialText = (credential: JiraCredential): string =>
  JSON.stringify({
    site: normalizeSite(credential.site),
    email: credential.email.trim(),
    token: credential.token.trim(),
  });

export function parseJiraCredential(value: string): JiraCredential | null {
  try {
    const parsed = JSON.parse(value) as Partial<JiraCredential>;
    if (parsed.site && parsed.email && parsed.token)
      return {
        site: parsed.site,
        email: parsed.email,
        token: parsed.token,
      };
  } catch {
    // Not a credential.
  }
  return null;
}

/** A site as typed (`acme.atlassian.net`, with or without its scheme), with `https://` when it has none. */
export function siteAddress(value: string): string {
  const trimmed = value.trim().replace(/\/+$/u, '');
  return /^https?:\/\//iu.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/**
 * A site as typed (`acme.atlassian.net`, with or without its scheme or a trailing slash) as its origin: a path, query
 * or fragment never becomes part of the address requests go to.
 */
export function normalizeSite(value: string): string {
  const address = siteAddress(value);
  try {
    return new URL(address).origin;
  } catch {
    return address;
  }
}

/**
 * An issue by its key (`SUP-12`) or its id, either of which Jira's issue resource takes; `site`, the site a pasted link
 * named, which has to be the connection's.
 */
export interface JiraRef {
  readonly key: string;
  readonly site?: string;
}

type Payload = Record<string, unknown>;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : '';

const KEY = /^[A-Za-z][A-Za-z0-9_]{0,9}-\d{1,9}$/u;
const PROJECT_KEY = /^[A-Za-z][A-Za-z0-9_]{0,9}$/u;

/** A project's key as Jira writes them: letters and digits, upper case. */
export const isJiraProjectKey = (value: string): boolean =>
  PROJECT_KEY.test(value.trim());

/**
 * A pasted link (`…/browse/SUP-12`, or a board's `?selectedIssue=SUP-12`), with the site it is on, or `SUP-12`; null for
 * anything else. Only the connection's site is ever asked: a link to another site is refused when it is read.
 */
export function parseJiraRef(value: string): JiraRef | null {
  const trimmed = value.trim();
  if (KEY.test(trimmed)) return { key: trimmed.toUpperCase() };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const found =
    /\/browse\/([A-Za-z][A-Za-z0-9_]{0,9}-\d{1,9})\/?$/u.exec(
      url.pathname,
    )?.[1] ?? url.searchParams.get('selectedIssue');
  return found && KEY.test(found)
    ? { key: found.toUpperCase(), site: url.origin }
    : null;
}

/** How a stored issue reads to people: its key, from its address, else what is stored. */
export function jiraLabelOf(url: string, key: string): string {
  return /\/browse\/([A-Za-z][A-Za-z0-9_]{0,9}-\d{1,9})/u.exec(url)?.[1] ?? key;
}

/** Jira writes times as `2026-11-10T09:30:00.000+0800`, which not every parser reads: the offset gets its colon. */
function jiraDate(value: unknown): Date {
  return new Date(str(value).replace(/([+-]\d{2})(\d{2})$/u, '$1:$2'));
}

/** An issue as a link keeps it: by its id, which stays when it moves to another project and takes another key. */
export function jiraIssueOf(site: string, node: Payload): TrackedIssue {
  const fields = (node.fields ?? {}) as Payload;
  const category = str(
    (
      (fields.status as Payload | undefined)?.statusCategory as
        Payload | undefined
    )?.key,
  );
  const key = str(node.key);
  return {
    key: str(node.id),
    label: key,
    kind: 'issue',
    title: str(fields.summary).slice(0, 255),
    body: adfToMarkdown(fields.description)?.slice(0, 30000) ?? null,
    // Whatever a project calls its states, those in the Done category are done.
    closed: category === 'done',
    url: `${normalizeSite(site)}/browse/${key}`,
    updatedAt: jiraDate(fields.updated),
    ...('assignee' in fields
      ? {
          assignee:
            str((fields.assignee as Payload | null)?.displayName) || null,
        }
      : {}),
  };
}

const ISSUE_FIELDS = 'summary,description,status,updated,assignee';

/** A file sent to an issue's Attachments. */
export interface JiraFile {
  readonly filename: string;
  readonly contentType: string;
  readonly bytes: Uint8Array;
}

/**
 * What the tracker and a settings page ask of Jira. `JiraGateway` is Jira's own; a business may answer another through
 * the `gateway` hook, such as a demonstration that never reaches Jira.
 */
export interface JiraClient {
  /** The account the credentials are. */
  viewer(): Promise<{ login: string }>;
  /** A project by its key, as Jira writes it. */
  repository(
    container: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }>;
  /** The projects the account can see, by name, at most a hundred. */
  repositories(): Promise<readonly IssueContainer[]>;
  issue(ref: JiraRef): Promise<TrackedIssue>;
  createIssue(container: string, input: NewIssue): Promise<TrackedIssue>;
  /** Who an issue in the project can be assigned to: its assignable people, not apps. */
  assignees(container: string): Promise<readonly IssueAssignee[]>;
  /** A file attached to an issue; answers the address it opens at. */
  attach(key: string, file: JiraFile): Promise<string>;
  /** An issue's description written again. */
  describe(key: string, markdown: string | null): Promise<void>;
}

export class JiraGateway implements JiraClient {
  private readonly site: string;

  public constructor(private readonly credential: JiraCredential) {
    this.site = normalizeSite(credential.site);
  }

  private async request(
    path: string,
    init: { method?: string; json?: unknown; form?: FormData } = {},
  ): Promise<Payload> {
    let response: Response;
    try {
      response = await connectionFetch(`${this.site}${path}`, {
        method: init.method ?? 'GET',
        headers: {
          accept: 'application/json',
          authorization: `Basic ${Buffer.from(
            `${this.credential.email}:${this.credential.token}`,
          ).toString('base64')}`,
          'user-agent': 'NocoBase',
          ...(init.json === undefined
            ? {}
            : { 'content-type': 'application/json' }),
          // Jira refuses an upload without it, as its guard against cross-site forms.
          ...(init.form ? { 'x-atlassian-token': 'no-check' } : {}),
        },
        ...(init.json === undefined ? {} : { body: JSON.stringify(init.json) }),
        ...(init.form ? { body: init.form } : {}),
        signal: AbortSignal.timeout(init.form ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS),
      });
    } catch {
      throw new JiraApiError(JIRA_UNREACHABLE, 0);
    }
    const { status } = response;
    if (response.ok) {
      const body = await response.text();
      if (!body) return {};
      let parsed: unknown;
      try {
        parsed = JSON.parse(body) as unknown;
      } catch {
        // Not Jira's API at this address: a page, a proxy's answer. Its text stays out of the error.
        throw new JiraApiError(JIRA_UNREACHABLE, status);
      }
      // An upload answers with the list of what it attached.
      return Array.isArray(parsed) ? { values: parsed } : (parsed as Payload);
    }
    if (status === 401) throw new JiraApiError(JIRA_UNAUTHORIZED, status);
    // An issue or a project the account cannot see answers 404 too: Jira does not say which it is.
    if (status === 404) throw new JiraApiError(JIRA_NOT_FOUND, status);
    if (status === 403 || status === 429)
      throw new JiraApiError(JIRA_FORBIDDEN, status);
    if (status >= 500) throw new JiraApiError(JIRA_UNREACHABLE, status);
    throw new JiraApiError(JIRA_REFUSED, status);
  }

  /** The account the credentials are. */
  async viewer(): Promise<{ login: string }> {
    const body = await this.request('/rest/api/3/myself');
    return { login: str(body.emailAddress) || str(body.displayName) };
  }

  /** A project by its key, as Jira writes it: what the default project has to be. */
  async repository(
    container: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }> {
    const body = await this.request(
      `/rest/api/3/project/${encodeURIComponent(container.trim().toUpperCase())}`,
    );
    return { fullName: str(body.key), hasIssues: true };
  }

  /** The projects the account can see, by name, at most a hundred. */
  async repositories(): Promise<readonly IssueContainer[]> {
    const body = await this.request(
      '/rest/api/3/project/search?maxResults=100&orderBy=name',
    );
    const values = (Array.isArray(body.values) ? body.values : []) as Payload[];
    return values
      .filter((project) => str(project.key))
      .map((project) => ({
        fullName: str(project.key),
        name: str(project.name) || str(project.key),
        private: project.isPrivate === true,
      }));
  }

  async issue({ key }: JiraRef): Promise<TrackedIssue> {
    const body = await this.request(
      `/rest/api/3/issue/${encodeURIComponent(key)}?fields=${ISSUE_FIELDS}`,
    );
    return jiraIssueOf(this.site, body);
  }

  /**
   * The issue type a new issue takes in a project: its Task, else its first that is neither a sub-task nor an epic, as
   * the project names them in its own language.
   */
  private async issueType(project: string): Promise<string> {
    const body = await this.request(
      `/rest/api/3/project/${encodeURIComponent(project)}`,
    );
    const types = (
      Array.isArray(body.issueTypes) ? body.issueTypes : []
    ) as Payload[];
    const usable = types.filter(
      (type) => type.subtask !== true && str(type.hierarchyLevel) !== '1',
    );
    const chosen =
      usable.find((type) => /^(task|任务)$/iu.test(str(type.name))) ??
      usable[0];
    if (!chosen) throw new JiraApiError(JIRA_REFUSED, 200);
    return str(chosen.id);
  }

  /** Who an issue in the project can be assigned to: its assignable people, not apps. */
  async assignees(container: string): Promise<readonly IssueAssignee[]> {
    const body = await this.request(
      `/rest/api/3/user/assignable/search?project=${encodeURIComponent(container.trim().toUpperCase())}&maxResults=100`,
    );
    return ((body.values ?? []) as Payload[])
      .filter(
        (user) =>
          str(user.accountId) &&
          (!user.accountType || user.accountType === 'atlassian') &&
          user.active !== false,
      )
      .map((user) => ({
        id: str(user.accountId),
        name: str(user.displayName) || str(user.accountId),
        detail: str(user.emailAddress) || null,
      }));
  }

  async createIssue(container: string, input: NewIssue): Promise<TrackedIssue> {
    const project = container.trim().toUpperCase();
    const description = markdownToAdf(input.body);
    const made = await this.request('/rest/api/3/issue', {
      method: 'POST',
      json: {
        fields: {
          project: { key: project },
          issuetype: { id: await this.issueType(project) },
          summary: input.title,
          ...(description ? { description } : {}),
          ...(input.assignee
            ? { assignee: { accountId: input.assignee } }
            : {}),
        },
      },
    });
    return this.issue({ key: str(made.key) });
  }

  /** A file attached to an issue, in its Attachments; the address it answers with opens it for who can see the issue. */
  async attach(key: string, file: JiraFile): Promise<string> {
    const form = new FormData();
    form.append(
      'file',
      new Blob([file.bytes as Uint8Array<ArrayBuffer>], {
        type: file.contentType,
      }),
      file.filename,
    );
    const body = await this.request(
      `/rest/api/3/issue/${encodeURIComponent(key)}/attachments`,
      { method: 'POST', form },
    );
    const attached = ((body.values ?? []) as Payload[])[0];
    const content = str(attached?.content);
    if (!content) throw new JiraApiError(JIRA_REFUSED, 200);
    return content;
  }

  /** An issue's description written again. */
  async describe(key: string, markdown: string | null): Promise<void> {
    await this.request(`/rest/api/3/issue/${encodeURIComponent(key)}`, {
      method: 'PUT',
      json: { fields: { description: markdownToAdf(markdown) } },
    });
  }
}
