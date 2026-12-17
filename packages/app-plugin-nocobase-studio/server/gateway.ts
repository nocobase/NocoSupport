// NocoBase Studio's API, as much of it as issue tracking needs: who an API key is, the projects, the people, an issue,
// a new issue and the files it takes. A connection is a Studio server's address (its application path included, such
// as `https://studio.example.com/main`) and an API key.

import { connectionFetch } from '@nocobase/app-plugin-connections/server';
import {
  IssueTrackerError,
  type IssueAssignee,
  type IssueContainer,
  type NewIssue,
  type TrackedIssue,
} from '@nocobase/app-plugin-issue-tracking/server';

const TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 60_000;

export const STUDIO_NOT_FOUND = 'STUDIO_NOT_FOUND';
export const STUDIO_UNAUTHORIZED = 'STUDIO_UNAUTHORIZED';
export const STUDIO_FORBIDDEN = 'STUDIO_FORBIDDEN';
export const STUDIO_UNREACHABLE = 'STUDIO_UNREACHABLE';
export const STUDIO_REFUSED = 'STUDIO_REFUSED';
/** A new issue needs a person to own it: a service account's key owns nothing, and no owner was named or found. */
export const STUDIO_OWNER_REQUIRED = 'STUDIO_OWNER_REQUIRED';

/** What NocoBase Studio answered, by code (`STUDIO_NOT_FOUND`, `STUDIO_OWNER_REQUIRED`…). */
export class StudioApiError extends IssueTrackerError {
  public override readonly name: string = 'StudioApiError';

  public constructor(code: string, status: number, detail?: string) {
    super(
      code,
      status,
      `NocoBase Studio answered ${code} (${status}).`,
      detail,
    );
  }
}

/** What a connection signs in with: the server's address and an API key of a person on it. */
export interface StudioCredential {
  readonly server: string;
  readonly token: string;
}

/** The two parts as one JSON text, as credentials were sealed before connections were their own. */
export const studioCredentialText = (credential: StudioCredential): string =>
  JSON.stringify({
    server: normalizeServer(credential.server),
    key: credential.token.trim(),
  });

/** A credential sealed as one JSON text (`{ server, key }`, or `token` for the key); null for anything else. */
export function parseStudioCredential(value: string): StudioCredential | null {
  try {
    const parsed = JSON.parse(value) as {
      server?: unknown;
      key?: unknown;
      token?: unknown;
    };
    const token =
      typeof parsed.key === 'string'
        ? parsed.key
        : typeof parsed.token === 'string'
          ? parsed.token
          : '';
    if (typeof parsed.server === 'string' && parsed.server && token)
      return { server: parsed.server, token };
  } catch {
    // Not a credential.
  }
  return null;
}

/**
 * A server as typed (`studio.example.com/main`, with or without its scheme or a trailing slash) as its address: the
 * origin and the application's path, under which its pages and its `/api` are.
 */
export function normalizeServer(value: string): string {
  const address = serverAddress(value);
  try {
    // A query or fragment never becomes part of the address requests go to.
    const url = new URL(address);
    return `${url.origin}${url.pathname.replace(/\/+$/u, '')}`;
  } catch {
    return address;
  }
}

/** A server as typed, with `https://` when it has none and no trailing slash. */
export function serverAddress(value: string): string {
  const trimmed = value.trim().replace(/\/+$/u, '');
  return /^https?:\/\//iu.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** A person on Studio, who can own an issue. */
export interface StudioMember {
  readonly id: string;
  readonly name: string;
  readonly email: string | null;
}

/** An issue by its identifier (`PM-12`) or its id, either of which Studio's issue route takes; `server`, a link's. */
export interface StudioRef {
  readonly key: string;
  readonly server?: string;
}

export type StudioPayload = Record<string, unknown>;
type Payload = StudioPayload;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : '';

const IDENTIFIER = /^[A-Za-z][A-Za-z0-9]{0,9}-\d{1,9}$/u;
// Studio's issue pages: among all issues, among mine, or in a project.
const ISSUE_PAGE =
  /^(.*?)\/(?:issues|my-issues|projects\/[^/]+\/issues)\/([^/]+)/u;

/** A project's id, as Studio writes them. */
export const isStudioProjectId = (value: string): boolean =>
  /^[A-Za-z0-9_-]{1,64}$/u.test(value.trim());

/**
 * A pasted link to an issue's page (`…/main/issues/PM-12`, `…/my-issues/PM-12`, `…/projects/<id>/issues/PM-12`),
 * with the server it is on, or `PM-12`; null for anything else. Only the connection's server is ever asked: a link to
 * another is refused when it is read.
 */
export function parseStudioRef(value: string): StudioRef | null {
  const trimmed = value.trim();
  if (IDENTIFIER.test(trimmed)) return { key: trimmed.toUpperCase() };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const page = ISSUE_PAGE.exec(url.pathname);
  if (!page) return null;
  let key: string;
  try {
    key = decodeURIComponent(page[2] ?? '');
  } catch {
    return null;
  }
  // An identifier, or an issue's id; not a fixed page such as `new` or `board`. An id is taken only right under the
  // application's path (`/main/issues/123`): a number there is also how GitHub's and others' issue links end, with an
  // owner and a repository in front.
  if (IDENTIFIER.test(key)) key = key.toUpperCase();
  else if (
    !/^\d{1,30}$/u.test(key) ||
    page[1].split('/').filter(Boolean).length > 1
  )
    return null;
  return { key, server: `${url.origin}${page[1]}` };
}

/** How a stored issue reads to people: its identifier, from its address, else what is stored. */
export function studioLabelOf(url: string, key: string): string {
  return /\/issues\/([A-Za-z][A-Za-z0-9]{0,9}-\d{1,9})/u.exec(url)?.[1] ?? key;
}

/** Done or cancelled: finished either way, so the task is done with it. */
const FINISHED = new Set(['done', 'cancelled']);

/** An issue as a link keeps it: by its id, which stays whatever its identifier. */
export function studioIssueOf(
  server: string,
  node: StudioPayload,
): TrackedIssue {
  const identifier = str(node.identifier) || str(node.id);
  const description = str(node.description);
  return {
    key: str(node.id),
    label: identifier,
    kind: 'issue',
    title: str(node.title).slice(0, 255),
    body: description ? description.slice(0, 30000) : null,
    closed: FINISHED.has(str(node.statusKey)),
    url: `${normalizeServer(server)}/issues/${encodeURIComponent(identifier)}`,
    updatedAt: new Date(str(node.updatedAt) || Date.now()),
    // Studio's owner is who the issue is given to.
    ...('owner' in node
      ? { assignee: str((node.owner as Payload | null)?.name) || null }
      : {}),
  };
}

/** A file a new issue takes, uploaded before the issue is made. */
export interface StudioUpload {
  readonly filename: string;
  readonly contentType: string;
  readonly bytes: Uint8Array;
}

/** What a new issue is made with on Studio. */
export interface StudioNewIssue extends NewIssue {
  /** Files uploaded first (`upload`), attached as the issue is made. */
  readonly attachmentIds?: readonly string[];
  /** The Studio user who owns it; left out, the key's own person, which a service account's key has none of. */
  readonly ownerUserId?: string;
}

/**
 * The calls issue tracking and a settings page make on a Studio server. `StudioGateway` makes them over HTTP; a
 * business may answer its own, such as a demonstration that never reaches Studio.
 */
export interface StudioClient {
  /** The person the API key is. */
  viewer(): Promise<{ login: string }>;
  /** A project by its id: what a default project has to be. */
  repository(
    container: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }>;
  /** The projects the key sees, by name. */
  repositories(): Promise<readonly IssueContainer[]>;
  /** Studio's people, with their email. */
  members(): Promise<readonly StudioMember[]>;
  issue(ref: StudioRef): Promise<TrackedIssue>;
  /** Who can own a new issue in the project: Studio's people. */
  assignees(container: string): Promise<readonly IssueAssignee[]>;
  createIssue(container: string, input: StudioNewIssue): Promise<TrackedIssue>;
  /** A file uploaded to attach to a new issue: its id, and the address its content is at. */
  upload(
    file: StudioUpload,
  ): Promise<{ readonly id: string; readonly url: string }>;
}

export class StudioGateway implements StudioClient {
  private readonly server: string;

  public constructor(private readonly credential: StudioCredential) {
    this.server = normalizeServer(credential.server);
  }

  private async request(
    path: string,
    init: { method?: string; json?: unknown; form?: FormData } = {},
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await connectionFetch(`${this.server}/api${path}`, {
        method: init.method ?? 'GET',
        headers: {
          accept: 'application/json',
          'x-api-key': this.credential.token,
          'user-agent': 'NocoBase',
          ...(init.json === undefined
            ? {}
            : { 'content-type': 'application/json' }),
        },
        ...(init.json === undefined ? {} : { body: JSON.stringify(init.json) }),
        ...(init.form ? { body: init.form } : {}),
        signal: AbortSignal.timeout(init.form ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS),
      });
    } catch {
      throw new StudioApiError(STUDIO_UNREACHABLE, 0);
    }
    const { status } = response;
    if (response.ok) {
      const text = await response.text();
      if (!text) return null;
      try {
        return JSON.parse(text) as unknown;
      } catch {
        // Not Studio's API at this address: a page, a proxy's answer.
        throw new StudioApiError(STUDIO_UNREACHABLE, status);
      }
    }
    if (status === 401) throw new StudioApiError(STUDIO_UNAUTHORIZED, status);
    // An issue or a project the key cannot see answers 404 too.
    if (status === 404) throw new StudioApiError(STUDIO_NOT_FOUND, status);
    if (status === 403) throw new StudioApiError(STUDIO_FORBIDDEN, status);
    if (status === 429 || status >= 500)
      throw new StudioApiError(STUDIO_UNREACHABLE, status);
    // An issue no person owns: Studio says so by its reason, which is worth telling apart from any other refusal.
    if (status === 400) {
      const reason = await response
        .json()
        .then((body: Payload) =>
          str((body.error as Payload | undefined)?.reason),
        )
        .catch(() => '');
      if (reason === 'OWNER_REQUIRED' || reason === 'INVALID_OWNER')
        throw new StudioApiError(STUDIO_OWNER_REQUIRED, status);
    }
    throw new StudioApiError(STUDIO_REFUSED, status);
  }

  /** `{ data }` from Studio's routes. */
  private async data(
    path: string,
    init?: Parameters<StudioGateway['request']>[1],
  ): Promise<unknown> {
    const body = (await this.request(path, init)) as Payload | null;
    return body?.data ?? null;
  }

  /** The person the API key is: a key is a session of its owner, which the session route tells. */
  async viewer(): Promise<{ login: string }> {
    const session = (await this.request('/auth/get-session')) as Payload | null;
    const user = (session?.user ?? null) as Payload | null;
    if (!user) throw new StudioApiError(STUDIO_UNAUTHORIZED, 401);
    // A service account's (an organization key's) address is made up on Studio's reserved domain: its name says who it is.
    const email = str(user.email);
    const service = email.endsWith('@service.invalid');
    return {
      login:
        (service ? str(user.name) : email) ||
        str(user.name) ||
        email ||
        str(user.id),
    };
  }

  /** A project by its id: what the default project has to be. */
  async repository(
    container: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }> {
    const project = (await this.data(
      `/projects/${encodeURIComponent(container.trim())}`,
    )) as Payload | null;
    if (!project) throw new StudioApiError(STUDIO_NOT_FOUND, 404);
    return { fullName: str(project.id), hasIssues: true };
  }

  /** The projects the key sees, by name. */
  async repositories(): Promise<readonly IssueContainer[]> {
    const projects = await this.data('/projects');
    return ((Array.isArray(projects) ? projects : []) as Payload[])
      .filter((project) => str(project.id))
      .map((project) => ({
        fullName: str(project.id),
        name: str(project.name) || str(project.id),
        private: str(project.visibility) === 'private',
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Studio's people, every active one, with their email: who a new issue's owner is, matched by email. */
  async members(): Promise<readonly StudioMember[]> {
    const members = await this.data('/projects/members');
    return ((Array.isArray(members) ? members : []) as Payload[])
      .filter((member) => str(member.userId))
      .map((member) => ({
        id: str(member.userId),
        name: str(member.name) || str(member.email) || str(member.userId),
        email: str(member.email) || null,
      }));
  }

  async issue({ key }: StudioRef): Promise<TrackedIssue> {
    const issue = (await this.data(
      `/projects/issues/${encodeURIComponent(key)}`,
    )) as Payload | null;
    if (!issue) throw new StudioApiError(STUDIO_NOT_FOUND, 404);
    return studioIssueOf(this.server, issue);
  }

  /** Who owns a new issue: Studio's people; a project does not narrow them. */
  async assignees(): Promise<readonly IssueAssignee[]> {
    return (await this.members()).map((member) => ({
      id: member.id,
      name: member.name,
      detail: member.email,
    }));
  }

  async createIssue(
    container: string,
    input: StudioNewIssue,
  ): Promise<TrackedIssue> {
    const made = (await this.data('/projects/issues', {
      method: 'POST',
      json: {
        projectId: container.trim(),
        title: input.title,
        ...(input.body ? { description: input.body } : {}),
        ...(input.attachmentIds?.length
          ? { attachmentIds: input.attachmentIds }
          : {}),
        ...((input.ownerUserId ?? input.assignee)
          ? { ownerUserId: input.ownerUserId ?? input.assignee }
          : {}),
      },
    })) as Payload | null;
    if (!made) throw new StudioApiError(STUDIO_REFUSED, 200);
    return studioIssueOf(this.server, made);
  }

  /**
   * A file uploaded to attach to a new issue: its id, and the address its content is at, for the description to link.
   * Studio forgets an upload attached to nothing after a day.
   */
  async upload(
    file: StudioUpload,
  ): Promise<{ readonly id: string; readonly url: string }> {
    const form = new FormData();
    form.append(
      'file',
      new Blob([file.bytes as Uint8Array<ArrayBuffer>], {
        type: file.contentType,
      }),
      file.filename,
    );
    const uploaded = (await this.data('/projects/attachments', {
      method: 'POST',
      form,
    })) as Payload | null;
    const id = str(uploaded?.id);
    if (!id) throw new StudioApiError(STUDIO_REFUSED, 200);
    return { id, url: this.absolute(str(uploaded?.contentUrl)) };
  }

  /** An address Studio answers relative to its origin, made whole. */
  private absolute(path: string): string {
    if (!path) return '';
    if (/^https?:\/\//iu.test(path)) return path;
    return `${new URL(this.server).origin}${path.startsWith('/') ? '' : '/'}${path}`;
  }
}
