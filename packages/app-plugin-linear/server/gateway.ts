// Linear's GraphQL API, as much of it as issue tracking needs: who the key is, its teams, an issue, a new issue, a file.

import {
  IssueTrackerError,
  type IssueAssignee,
  type IssueContainer,
  type NewIssue,
  type TrackedIssue,
} from '@nocobase/app-plugin-issue-tracking/server';

export const DEFAULT_LINEAR_API_URL = 'https://api.linear.app/graphql';
export const DEFAULT_LINEAR_WEB_URL = 'https://linear.app';
const TIMEOUT_MS = 15_000;
/** A file goes up whole; a large one takes longer than a query. */
const UPLOAD_TIMEOUT_MS = 120_000;

export const LINEAR_NOT_FOUND = 'LINEAR_NOT_FOUND';
export const LINEAR_UNAUTHORIZED = 'LINEAR_UNAUTHORIZED';
export const LINEAR_FORBIDDEN = 'LINEAR_FORBIDDEN';
export const LINEAR_UNREACHABLE = 'LINEAR_UNREACHABLE';
export const LINEAR_REFUSED = 'LINEAR_REFUSED';

/** What Linear answered, by code (`LINEAR_NOT_FOUND`, `LINEAR_UNAUTHORIZED`…). */
export class LinearApiError extends IssueTrackerError {
  public override readonly name: string = 'LinearApiError';

  public constructor(code: string, status: number, detail?: string) {
    super(code, status, `Linear answered ${code} (${status}).`, detail);
  }
}

/** An issue by its identifier (`ENG-123`) or its id, either of which Linear's `issue` query takes. */
export interface LinearRef {
  readonly id: string;
}

type Payload = Record<string, unknown>;

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const IDENTIFIER = /^[A-Za-z][A-Za-z0-9_]{0,9}-\d{1,9}$/u;
const TEAM_KEY = /^[A-Za-z][A-Za-z0-9_]{0,9}$/u;

/** A team's key as Linear writes them: letters and digits, upper case. */
export const isLinearTeamKey = (value: string): boolean =>
  TEAM_KEY.test(value.trim());

/** A pasted link, or `ENG-123`; null for anything else, so only Linear's own address is ever asked. */
export function parseLinearRef(
  value: string,
  webUrl: string = DEFAULT_LINEAR_WEB_URL,
): LinearRef | null {
  const trimmed = value.trim();
  if (IDENTIFIER.test(trimmed)) return { id: trimmed.toUpperCase() };
  const base = webUrl.replace(/\/+$/u, '');
  if (!trimmed.startsWith(`${base}/`)) return null;
  // `<workspace>/issue/ENG-123/<slug>`; the workspace is left out in some of Linear's own links.
  const path =
    /^(?:[\w.-]+\/)?issue\/([A-Za-z][A-Za-z0-9_]{0,9}-\d{1,9})(?:[/?#].*)?$/u.exec(
      trimmed.slice(base.length + 1),
    );
  return path ? { id: path[1].toUpperCase() } : null;
}

/** How a stored issue reads to people: its identifier, from its address, else its key. */
export function linearLabelOf(url: string, key: string): string {
  return /\/issue\/([A-Za-z][A-Za-z0-9_]{0,9}-\d{1,9})/u.exec(url)?.[1] ?? key;
}

const ISSUE_FIELDS =
  'id identifier title description url updatedAt state { type } assignee { name displayName }';

/** An issue as a link keeps it: its id is what stays when it moves to another team and takes another identifier. */
export function linearIssueOf(node: Payload): TrackedIssue {
  const state = text((node.state as Payload | undefined)?.type);
  const description = text(node.description);
  return {
    key: text(node.id).toLowerCase(),
    label: text(node.identifier),
    kind: 'issue',
    title: text(node.title).slice(0, 255),
    body: description.trim() ? description.slice(0, 30000) : null,
    // Completed and canceled are both done here: nothing more will happen to it.
    closed: state === 'completed' || state === 'canceled',
    url: text(node.url),
    updatedAt: new Date(text(node.updatedAt)),
    // A webhook's data may leave the person out: then nothing is said of them.
    ...('assignee' in node
      ? {
          assignee:
            text((node.assignee as Payload | null)?.name) ||
            text((node.assignee as Payload | null)?.displayName) ||
            null,
        }
      : {}),
  };
}

/** What a GraphQL error says, as one of the codes above. */
function codeOf(errors: readonly Payload[]): string {
  const said = errors
    .map((error) =>
      [
        text(error.message),
        text((error.extensions as Payload | undefined)?.code),
        text((error.extensions as Payload | undefined)?.type),
      ].join(' '),
    )
    .join(' ');
  if (/authenticat|api key/iu.test(said)) return LINEAR_UNAUTHORIZED;
  if (/ratelimit|rate limit/iu.test(said)) return LINEAR_FORBIDDEN;
  if (/not found|could not find|entity not found/iu.test(said))
    return LINEAR_NOT_FOUND;
  if (/forbidden|permission|not allowed/iu.test(said)) return LINEAR_FORBIDDEN;
  return LINEAR_REFUSED;
}

/** A file to send to Linear's storage. */
export interface LinearUpload {
  readonly filename: string;
  readonly contentType: string;
  readonly bytes: Uint8Array;
}

/** The calls the tracker and a settings page make on Linear; a demonstration implements it without reaching Linear. */
export interface LinearClient {
  /** The account the key is, and the name of the workspace it belongs to when Linear says. */
  viewer(): Promise<{ readonly login: string; readonly workspace?: string }>;
  /** A team by its key, as Linear writes it. Every team takes issues. */
  repository(
    container: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }>;
  /** The teams the key reaches, by name. */
  repositories(): Promise<readonly IssueContainer[]>;
  issue(ref: LinearRef): Promise<TrackedIssue>;
  createIssue(container: string, input: NewIssue): Promise<TrackedIssue>;
  /** The team's active members, who an issue in it can be assigned to. */
  assignees(container: string): Promise<readonly IssueAssignee[]>;
  /** Puts a file in Linear's storage and answers the address an issue links to. */
  uploadFile(input: LinearUpload): Promise<string>;
}

export class LinearGateway implements LinearClient {
  private readonly apiUrl: string;

  public constructor(
    private readonly apiKey: string,
    apiUrl: string = DEFAULT_LINEAR_API_URL,
  ) {
    this.apiUrl = apiUrl;
  }

  private async request(
    query: string,
    variables: Record<string, unknown> = {},
  ): Promise<Payload> {
    let response: Response;
    try {
      response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          // A personal API key goes as it is, without `Bearer`.
          authorization: this.apiKey,
          'content-type': 'application/json',
          'user-agent': 'NocoBase',
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new LinearApiError(LINEAR_UNREACHABLE, 0);
    }
    const { status } = response;
    if (status >= 500) throw new LinearApiError(LINEAR_UNREACHABLE, status);
    let body: Payload;
    try {
      body = (await response.json()) as Payload;
    } catch {
      throw new LinearApiError(
        status === 401 ? LINEAR_UNAUTHORIZED : LINEAR_REFUSED,
        status,
      );
    }
    const errors = Array.isArray(body.errors) ? (body.errors as Payload[]) : [];
    if (errors.length) throw new LinearApiError(codeOf(errors), status);
    if (status === 401) throw new LinearApiError(LINEAR_UNAUTHORIZED, status);
    if (status === 429) throw new LinearApiError(LINEAR_FORBIDDEN, status);
    if (!response.ok) throw new LinearApiError(LINEAR_REFUSED, status);
    return (body.data as Payload | undefined) ?? {};
  }

  /** The account the key is, and its workspace's name. */
  public async viewer(): Promise<{ login: string; workspace?: string }> {
    const data = await this.request(
      'query { viewer { name email organization { name } } }',
    );
    const viewer = (data.viewer as Payload | undefined) ?? {};
    const organization = (viewer.organization as Payload | undefined) ?? {};
    const workspace = text(organization.name);
    return {
      login: text(viewer.email) || text(viewer.name),
      ...(workspace ? { workspace } : {}),
    };
  }

  private async team(key: string): Promise<Payload> {
    const data = await this.request(
      'query Team($key: String!) { teams(filter: { key: { eq: $key } }) { nodes { id key name private } } }',
      { key: key.trim().toUpperCase() },
    );
    const nodes = ((data.teams as Payload | undefined)?.nodes ??
      []) as Payload[];
    const found = nodes[0];
    if (!found) throw new LinearApiError(LINEAR_NOT_FOUND, 200);
    return found;
  }

  /** A team by its key, as Linear writes it: what the default team has to be. Every team takes issues. */
  public async repository(
    container: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }> {
    const team = await this.team(container);
    return { fullName: text(team.key), hasIssues: true };
  }

  /** The teams the key reaches, by name. */
  public async repositories(): Promise<readonly IssueContainer[]> {
    const data = await this.request(
      'query { teams(first: 100) { nodes { key name private } } }',
    );
    const nodes = ((data.teams as Payload | undefined)?.nodes ??
      []) as Payload[];
    return nodes
      .filter((node) => text(node.key))
      .map((node) => ({
        fullName: text(node.key),
        name: text(node.name) || text(node.key),
        private: node.private === true,
      }))
      .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
  }

  public async issue({ id }: LinearRef): Promise<TrackedIssue> {
    const data = await this.request(
      `query Issue($id: String!) { issue(id: $id) { ${ISSUE_FIELDS} } }`,
      { id },
    );
    const node = data.issue as Payload | null | undefined;
    if (!node) throw new LinearApiError(LINEAR_NOT_FOUND, 200);
    return linearIssueOf(node);
  }

  /**
   * Uploads a file to Linear's storage, as its own editor does: Linear answers where to put the bytes and the address
   * the issue links to, which only members of the workspace can open.
   */
  public async uploadFile(input: LinearUpload): Promise<string> {
    const data = await this.request(
      'mutation Upload($contentType: String!, $filename: String!, $size: Int!) { fileUpload(contentType: $contentType, filename: $filename, size: $size) { success uploadFile { uploadUrl assetUrl headers { key value } } } }',
      {
        contentType: input.contentType,
        filename: input.filename,
        size: input.bytes.byteLength,
      },
    );
    const upload =
      ((data.fileUpload as Payload | undefined)?.uploadFile as
        Payload | undefined) ?? {};
    const uploadUrl = text(upload.uploadUrl);
    const assetUrl = text(upload.assetUrl);
    if (!uploadUrl || !assetUrl) throw new LinearApiError(LINEAR_REFUSED, 200);
    const headers: Record<string, string> = {
      'content-type': input.contentType,
      'cache-control': 'public, max-age=31536000',
    };
    for (const header of (upload.headers ?? []) as Payload[])
      if (text(header.key)) headers[text(header.key)] = text(header.value);
    let response: Response;
    try {
      response = await fetch(uploadUrl, {
        method: 'PUT',
        headers,
        body: new Blob([input.bytes as Uint8Array<ArrayBuffer>]),
        signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      });
    } catch {
      throw new LinearApiError(LINEAR_UNREACHABLE, 0);
    }
    if (!response.ok) throw new LinearApiError(LINEAR_REFUSED, response.status);
    return assetUrl;
  }

  /** The team's members, who an issue in it can be assigned to. */
  public async assignees(container: string): Promise<readonly IssueAssignee[]> {
    const data = await this.request(
      'query Members($key: String!) { teams(filter: { key: { eq: $key } }) { nodes { members(first: 250) { nodes { id name displayName email active } } } } }',
      { key: container.trim().toUpperCase() },
    );
    const team = (
      ((data.teams as Payload | undefined)?.nodes ?? []) as Payload[]
    )[0];
    if (!team) throw new LinearApiError(LINEAR_NOT_FOUND, 200);
    return (((team.members as Payload | undefined)?.nodes ?? []) as Payload[])
      .filter((user) => text(user.id) && user.active !== false)
      .map((user) => ({
        id: text(user.id),
        name: text(user.name) || text(user.displayName) || text(user.email),
        detail: text(user.email) || null,
      }));
  }

  public async createIssue(
    container: string,
    input: NewIssue,
  ): Promise<TrackedIssue> {
    const team = await this.team(container);
    const data = await this.request(
      `mutation Create($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { ${ISSUE_FIELDS} } } }`,
      {
        input: {
          teamId: text(team.id),
          title: input.title,
          ...(input.body ? { description: input.body } : {}),
          ...(input.assignee ? { assigneeId: input.assignee } : {}),
        },
      },
    );
    const created = (data.issueCreate as Payload | undefined) ?? {};
    const node = created.issue as Payload | null | undefined;
    if (created.success !== true || !node)
      throw new LinearApiError(LINEAR_REFUSED, 200);
    return linearIssueOf(node);
  }
}
