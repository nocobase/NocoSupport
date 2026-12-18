import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import {
  type ConnectionCapabilityCheck,
  type ConnectionPlatform,
  type ConnectionsService,
  hasCapability,
  type IncomingWebhook,
  type OpenConnection,
  type StoredWebhookEvent,
} from '@nocobase/app-plugin-connections/server';
import {
  IssueGoneError,
  type IssueReceived,
  type IssueTracker,
  type IssueTrackerContext,
  type IssueTrackingService,
} from '@nocobase/app-plugin-issue-tracking/server';
import { z } from 'zod';

import {
  GITHUB_CAPABILITIES,
  GITHUB_PLATFORM,
  type GithubCapability,
} from '../constants.js';
import {
  DEFAULT_API_URL,
  DEFAULT_WEB_URL,
  GITHUB_NOT_FOUND,
  GITHUB_UNAUTHORIZED,
  GithubApiError,
  GithubGateway,
  type GithubGatewayOptions,
  type GithubRef,
  commentIdOf,
  commentOf,
  githubLabelOf,
  isGithubRepo,
  issueOf,
  parseGithubRef,
} from '../gateway.js';
import type {
  GithubBusiness,
  GithubGatewayInput,
  GithubService,
} from '../tokens.js';

export const GITHUB_NOT_CONNECTED = 'GITHUB_NOT_CONNECTED';
/** What was asked of a connection whose capability for it is switched off. */
export const GITHUB_CAPABILITY_OFF = 'GITHUB_CAPABILITY_OFF';

/** The token permission each capability needs, as GitHub's fine-grained token settings name it. */
const PERMISSION_OF: Readonly<Record<GithubCapability, string>> = {
  issues: 'Issues',
  pullRequests: 'Pull requests',
  code: 'Contents',
};

/** The webhook event each capability brings. */
const CAPABILITY_OF_EVENT: Readonly<Record<string, GithubCapability>> = {
  issues: 'issues',
  pull_request: 'pullRequests',
};

/** The read client's methods, by the capability that has to be on for each; the others need none. */
const READ_CLIENT_NEEDS: Readonly<Record<string, readonly GithubCapability[]>> =
  {
    releases: ['code'],
    hasTag: ['code'],
    compare: ['code'],
    searchCode: ['code'],
    file: ['code'],
    readsContents: ['code'],
    // Issues and pull requests are searched and read together: either capability lets them be.
    searchIssues: ['issues', 'pullRequests'],
    issueThread: ['issues', 'pullRequests'],
  };

/** The gateway with the methods of a switched-off capability refusing: GitHub is not asked. */
export function gatedGateway(
  gateway: GithubGateway,
  capabilities: readonly string[],
): GithubGateway {
  return new Proxy(gateway, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver);
      const needs =
        typeof property === 'string' ? READ_CLIENT_NEEDS[property] : undefined;
      if (
        typeof value !== 'function' ||
        !needs ||
        needs.some((capability) => capabilities.includes(capability))
      )
        return typeof value === 'function'
          ? ((value as (...args: unknown[]) => unknown).bind(target) as unknown)
          : value;
      return () =>
        Promise.reject(
          new GithubApiError(
            GITHUB_CAPABILITY_OFF,
            0,
            `${needs.map((capability) => PERMISSION_OF[capability]).join(' or ')} is switched off for this connection.`,
          ),
        );
    },
  });
}

/** A private repository the token reaches, where a refusal can only be a missing permission: a public one answers anyway. */
function probeRepository(
  identity: Readonly<Record<string, unknown>>,
): string | null {
  const repositories = Array.isArray(identity.repositories)
    ? (identity.repositories as { fullName?: unknown; private?: unknown }[])
    : [];
  const found = repositories.find(
    (repository) =>
      repository.private === true && typeof repository.fullName === 'string',
  );
  return found ? (found.fullName as string) : null;
}

/** A GitHub connection keeps no settings of its own: what a business keeps about it (a default repository) is its own. */
export const githubSettingsSchema: z.ZodType<Record<string, unknown>> =
  z.strictObject({});

/** A busy webhook needs no business call per delivery to say the address works. */
const DELIVERY_EVERY_MS = 60_000;

export interface GithubServiceDeps {
  readonly connections: () => ConnectionsService;
  readonly issueTracking: () => IssueTrackingService;
  readonly apiUrl?: string;
  readonly webUrl?: string;
  readonly logger: {
    warn(context: Record<string, unknown>, message: string): void;
  };
}

type Payload = Record<string, unknown>;

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const isObject = (value: unknown): boolean =>
  typeof value === 'object' && value !== null;

/**
 * Whether a signed body has the shape of the event its unsigned `X-GitHub-Event` header names, for the events read
 * here: a comment's carries the comment and its issue, an issue's carries the issue and no comment, a pull request's
 * the pull request and no comment. A header naming another of them is refused, so a comment's deletion cannot be passed
 * off as its issue's. Other events are dropped unread either way.
 */
export function bodyFitsEvent(event: string, payload: Payload): boolean {
  switch (event) {
    case 'issue_comment':
      return isObject(payload.comment) && isObject(payload.issue);
    case 'issues':
      return isObject(payload.issue) && !('comment' in payload);
    case 'pull_request':
      return (
        isObject(payload.pull_request) &&
        !('comment' in payload) &&
        !('review' in payload)
      );
    default:
      return true;
  }
}

/**
 * What tells deliveries apart: the digest of the signed body, not the unsigned `X-GitHub-Delivery` header, so a
 * delivery sent again under another id is still the one already kept. GitHub's own redelivery sends the same body.
 */
export function deliveryIdOf(body: string): string {
  return `sha256:${createHash('sha256').update(body).digest('hex')}`;
}

/** The issue or pull request a delivery is about, as a change for the links that follow it. */
export function receivedOf(
  event: string,
  payload: Payload,
): IssueReceived | null {
  if (!bodyFitsEvent(event, payload)) return null;
  if (event === 'issue_comment') return commentReceivedOf(payload);
  if (event !== 'issues' && event !== 'pull_request') return null;
  const repo = text((payload.repository as Payload | undefined)?.full_name);
  const issue = payload[event === 'issues' ? 'issue' : 'pull_request'] as
    Payload | undefined;
  if (!repo || !issue) return null;
  const found = issueOf(repo, issue);
  if (payload.action === 'deleted')
    return { key: found.key, deleted: true, code: GITHUB_NOT_FOUND };
  // A moved issue's old number stops answering; the next read follows it to its new home.
  if (payload.action === 'transferred') return null;
  return { key: found.key, issue: found };
}

/** A comment written, edited or deleted, with the issue it is on as the delivery says it now. */
function commentReceivedOf(payload: Payload): IssueReceived | null {
  const repo = text((payload.repository as Payload | undefined)?.full_name);
  const issue = payload.issue as Payload | undefined;
  const comment = payload.comment as Payload | undefined;
  if (!repo || !issue || !comment) return null;
  const found = issueOf(repo, issue);
  if (payload.action === 'deleted')
    return {
      key: found.key,
      issue: found,
      deletedComments: [commentIdOf(comment)].filter(Boolean),
    };
  const kept = commentOf(comment);
  return {
    key: found.key,
    issue: found,
    ...(kept ? { comments: [kept] } : {}),
  };
}

/** The capability a delivery needs: a comment's is its issue's or its pull request's. */
function capabilityOfDelivery(
  event: string,
  body: string,
): GithubCapability | undefined {
  if (event !== 'issue_comment') return CAPABILITY_OF_EVENT[event];
  try {
    const issue = (JSON.parse(body) as Payload).issue as Payload | undefined;
    return typeof issue?.pull_request === 'object' ? 'pullRequests' : 'issues';
  } catch {
    return undefined;
  }
}

/** GitHub as an issue tracker and a connection platform. */
export class DefaultGithubService implements GithubService {
  private hooks: GithubBusiness = {};
  private readonly lastDelivery = new Map<string, number>();
  public readonly tracker: IssueTracker<GithubRef>;

  public constructor(private readonly deps: GithubServiceDeps) {
    this.tracker = this.makeTracker();
  }

  public get apiUrl(): string {
    return (this.deps.apiUrl ?? DEFAULT_API_URL).replace(/\/+$/u, '');
  }

  public get webUrl(): string {
    return (this.deps.webUrl ?? DEFAULT_WEB_URL).replace(/\/+$/u, '');
  }

  public get business(): GithubBusiness {
    return this.hooks;
  }

  public use(business: GithubBusiness): void {
    this.hooks = { ...this.hooks, ...business };
  }

  public gatewayFor(input: GithubGatewayInput): GithubGateway {
    return (
      this.hooks.gateway?.(input) ??
      new GithubGateway(input.token, this.apiUrl, input.options ?? {})
    );
  }

  public async inspect(token: string): Promise<{ readonly login: string }> {
    return this.gatewayFor({ connectionId: null, token }).viewer();
  }

  /** The gateway of an open connection. */
  private gatewayOf(
    connection: OpenConnection,
    context: IssueTrackerContext & { options?: GithubGatewayOptions } = {},
  ): GithubGateway {
    const token = connection.secrets.token;
    if (!token) throw new GithubApiError(GITHUB_UNAUTHORIZED, 401);
    return this.gatewayFor({
      connectionId: connection.id,
      token,
      ...(context.transaction ? { transaction: context.transaction } : {}),
      ...(context.options ? { options: context.options } : {}),
    });
  }

  public async client(
    connectionId: string,
    options?: GithubGatewayOptions,
  ): Promise<GithubGateway> {
    let connection: OpenConnection | undefined;
    try {
      connection = await this.deps.connections().open(connectionId);
    } catch {
      connection = undefined;
    }
    if (connection?.platform !== GITHUB_PLATFORM || !connection.enabled)
      throw new GithubApiError(GITHUB_NOT_CONNECTED, 0);
    return gatedGateway(
      this.gatewayOf(connection, options ? { options } : {}),
      connection.capabilities,
    );
  }

  private makeTracker(): IssueTracker<GithubRef> {
    /** An issue gone, or out of the token's reach (GitHub answers both with 404), is the link's trouble. */
    const gone = (error: unknown): never => {
      if (error instanceof GithubApiError && error.code === GITHUB_NOT_FOUND)
        throw new IssueGoneError(error.code, error.status, error.detail);
      throw error;
    };
    return {
      platform: GITHUB_PLATFORM,
      supportsFiles: false,
      parseRef: (value) => parseGithubRef(value, this.webUrl),
      keyOf: (ref) => `${ref.repo}#${ref.number}`.toLowerCase(),
      refOf: (key) => parseGithubRef(key, this.webUrl),
      labelOf: (url, key) => githubLabelOf(url, key).label,
      validContainer: (name) => isGithubRepo(name.trim()),
      read: (connection, ref, context) =>
        this.gatewayOf(connection, context).issue(ref).catch(gone),
      // The conversation's comments, read with the issue: an issue's under Issues, a pull request's under Pull requests.
      comments: (connection, ref, since, context) =>
        this.gatewayOf(connection, context)
          .issueComments(ref, since)
          .catch(gone),
      // Where a new issue may go: only repositories that take issues, and none while issues are switched off.
      containers: async (connection) =>
        hasCapability(connection, 'issues')
          ? this.gatewayOf(connection).repositories({ issuesOnly: true })
          : [],
      container: (connection, name) =>
        this.gatewayOf(connection).repository(name),
      assignees: (connection, container) =>
        this.gatewayOf(connection).assignees(container),
      // GitHub's API takes no files with a new issue. Following one already linked goes on while issues are off.
      create: async (connection, container, input, context) => {
        if (!hasCapability(connection, 'issues'))
          throw new GithubApiError(
            GITHUB_CAPABILITY_OFF,
            0,
            'Issues is switched off for this connection.',
          );
        return this.gatewayOf(connection, context).createIssue(container, {
          title: input.title,
          body: input.body,
          ...(input.assignee ? { assignee: input.assignee } : {}),
        });
      },
    };
  }

  private async noteDelivery(connectionId: string): Promise<void> {
    const now = Date.now();
    if (now - (this.lastDelivery.get(connectionId) ?? 0) < DELIVERY_EVERY_MS)
      return;
    this.lastDelivery.set(connectionId, now);
    try {
      await this.hooks.delivery?.(connectionId);
    } catch (error) {
      this.deps.logger.warn(
        { connectionId, error: String(error) },
        'Could not note a GitHub delivery.',
      );
    }
  }

  /**
   * Whether the token has what each capability needs, read from one private repository it reaches: a public one answers
   * any token, so it proves nothing. Without one, nothing can be told.
   */
  private async checkCapabilities(
    connection: OpenConnection,
    capabilities: readonly string[],
  ): Promise<Record<string, ConnectionCapabilityCheck>> {
    const repository = probeRepository(connection.identity ?? {});
    const gateway = this.gatewayOf(connection);
    const probes: Record<GithubCapability, (repo: string) => Promise<boolean>> =
      {
        issues: (repo) => gateway.readsIssues(repo),
        pullRequests: (repo) => gateway.readsPullRequests(repo),
        code: (repo) => gateway.readsContents(repo),
      };
    const checks: Record<string, ConnectionCapabilityCheck> = {};
    for (const capability of capabilities) {
      if (!(capability in probes)) continue;
      const id = capability as GithubCapability;
      if (!repository) {
        checks[id] = { state: 'unverified' };
        continue;
      }
      try {
        checks[id] = (await probes[id](repository))
          ? { state: 'ok' }
          : { state: 'missing', missing: [PERMISSION_OF[id]] };
      } catch {
        // Rate limited or unreachable: the next test tells.
        checks[id] = { state: 'unverified' };
      }
    }
    return checks;
  }

  /** The `github` connection platform. */
  public platform(): ConnectionPlatform {
    return {
      id: GITHUB_PLATFORM,
      secretFields: ['token', 'webhookSecret'],
      settingsSchema: githubSettingsSchema,
      capabilities: GITHUB_CAPABILITIES.map((id) => ({ id })),
      checkCapabilities: (connection, capabilities) =>
        this.checkCapabilities(connection, capabilities),
      test: async (connection: OpenConnection) => {
        if (!connection.secrets.token)
          throw new Error('GITHUB_TOKEN_MISSING: Enter the token.');
        const gateway = this.gatewayOf(connection);
        const { login } = await gateway.viewer();
        // Every repository the token reaches, for the settings page, issues or not: pull requests and code are read
        // there too. A token that cannot list them still connects.
        const repositories = await gateway
          .repositories()
          .catch(() => undefined);
        return {
          identity: { login, ...(repositories ? { repositories } : {}) },
        };
      },
      webhook: {
        verify: async (
          request: IncomingWebhook,
          connection: OpenConnection,
        ) => {
          const secret = connection.secrets.webhookSecret;
          const signature = request.headers['x-hub-signature-256'];
          if (!secret || !signature)
            throw new Error(
              'GITHUB_SIGNATURE_MISSING: The delivery is not signed, or no webhook secret is saved.',
            );
          const expected = Buffer.from(
            `sha256=${createHmac('sha256', secret).update(request.body).digest('hex')}`,
          );
          const given = Buffer.from(signature);
          if (
            expected.length !== given.length ||
            !timingSafeEqual(expected, given)
          )
            throw new Error(
              'GITHUB_SIGNATURE_REFUSED: The delivery is not signed with this connection’s secret.',
            );
          await this.noteDelivery(connection.id);
          const event = request.headers['x-github-event'] ?? '';
          // Only issues, pull requests and their comments mean anything here, and only while switched on: everything
          // else, a ping included, is answered and dropped.
          const capability = capabilityOfDelivery(event, request.body);
          if (!capability || !hasCapability(connection, capability))
            return { skip: true };
          let payload: Payload;
          try {
            payload = JSON.parse(request.body) as Payload;
          } catch {
            throw new Error('GITHUB_INVALID_BODY: The body is not JSON.');
          }
          if (!bodyFitsEvent(event, payload))
            throw new Error(
              'GITHUB_EVENT_MISMATCH: The X-GitHub-Event header does not match the signed body.',
            );
          return { externalId: deliveryIdOf(request.body) };
        },
        handle: async (
          event: StoredWebhookEvent,
          connection: OpenConnection,
        ) => {
          const change = receivedOf(
            event.headers['x-github-event'] ?? '',
            JSON.parse(event.body) as Payload,
          );
          if (change)
            await this.deps.issueTracking().received(connection.id, [change]);
        },
      },
    };
  }
}
