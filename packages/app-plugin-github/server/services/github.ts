import { createHmac, timingSafeEqual } from 'node:crypto';

import type {
  ConnectionPlatform,
  ConnectionsService,
  IncomingWebhook,
  OpenConnection,
  StoredWebhookEvent,
} from '@nocobase/app-plugin-connections/server';
import {
  IssueGoneError,
  type IssueReceived,
  type IssueTracker,
  type IssueTrackerContext,
  type IssueTrackingService,
} from '@nocobase/app-plugin-issue-tracking/server';
import { z } from 'zod';

import { GITHUB_PLATFORM } from '../constants.js';
import {
  DEFAULT_API_URL,
  DEFAULT_WEB_URL,
  GITHUB_NOT_FOUND,
  GITHUB_UNAUTHORIZED,
  GithubApiError,
  GithubGateway,
  type GithubGatewayOptions,
  type GithubRef,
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

/** The issue or pull request a delivery is about, as a change for the links that follow it. */
export function receivedOf(
  event: string,
  payload: Payload,
): IssueReceived | null {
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
    return this.gatewayOf(connection, options ? { options } : {});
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
      containers: (connection) => this.gatewayOf(connection).repositories(),
      container: (connection, name) =>
        this.gatewayOf(connection).repository(name),
      assignees: (connection, container) =>
        this.gatewayOf(connection).assignees(container),
      // GitHub's API takes no files with a new issue.
      create: (connection, container, input, context) =>
        this.gatewayOf(connection, context).createIssue(container, {
          title: input.title,
          body: input.body,
          ...(input.assignee ? { assignee: input.assignee } : {}),
        }),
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

  /** The `github` connection platform. */
  public platform(): ConnectionPlatform {
    return {
      id: GITHUB_PLATFORM,
      secretFields: ['token', 'webhookSecret'],
      settingsSchema: githubSettingsSchema,
      test: async (connection: OpenConnection) => {
        if (!connection.secrets.token)
          throw new Error('GITHUB_TOKEN_MISSING: Enter the token.');
        const { login } = await this.gatewayOf(connection).viewer();
        return { identity: { login } };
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
          // Only issues and pull requests mean anything here: everything else, a ping included, is answered and dropped.
          if (event !== 'issues' && event !== 'pull_request')
            return { skip: true };
          return { externalId: request.headers['x-github-delivery'] ?? null };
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
