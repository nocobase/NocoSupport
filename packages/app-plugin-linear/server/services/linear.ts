import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import {
  type ConnectionPlatform,
  hasCapability,
  type IncomingWebhook,
  type OpenConnection,
  type StoredWebhookEvent,
} from '@nocobase/app-plugin-connections/server';
import {
  IssueGoneError,
  type IssueFile,
  type IssueReceived,
  type IssueTracker,
  type IssueTrackerContext,
  type IssueTrackingService,
} from '@nocobase/app-plugin-issue-tracking/server';
import { z } from 'zod';

import { LINEAR_PLATFORM } from '../constants.js';
import {
  DEFAULT_LINEAR_API_URL,
  DEFAULT_LINEAR_WEB_URL,
  isLinearTeamKey,
  LINEAR_NOT_FOUND,
  LINEAR_UNAUTHORIZED,
  LinearApiError,
  type LinearClient,
  LinearGateway,
  type LinearRef,
  linearLabelOf,
  parseLinearRef,
} from '../gateway.js';
import type {
  LinearBusiness,
  LinearGatewayInput,
  LinearService,
} from '../tokens.js';

/** A Linear connection keeps no settings of its own: what a business keeps about it (a default team) is its own. */
export const linearSettingsSchema: z.ZodType<Record<string, unknown>> =
  z.strictObject({});

/** What was asked of a connection whose capability for it is switched off. */
export const LINEAR_CAPABILITY_OFF = 'LINEAR_CAPABILITY_OFF';

/** What a person switches on a Linear connection: following issues and opening new ones. */
export const LINEAR_CAPABILITIES = ['issues'] as const;

/** How far a delivery's own time may be from now; Linear advises a minute, this allows for clocks apart. */
export const LINEAR_WEBHOOK_SKEW_MS: number = 5 * 60_000;
/** A busy webhook needs no business call per delivery to say the address works. */
const DELIVERY_EVERY_MS = 60_000;

export interface LinearServiceDeps {
  readonly issueTracking: () => IssueTrackingService;
  readonly apiUrl?: string;
  readonly webUrl?: string;
  readonly logger: {
    warn(context: Record<string, unknown>, message: string): void;
  };
  readonly now?: () => number;
}

type Payload = Record<string, unknown>;

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

function parsePayload(body: string): Payload {
  try {
    const parsed = JSON.parse(body) as unknown;
    if (parsed && typeof parsed === 'object') return parsed as Payload;
  } catch {
    // Said below.
  }
  throw new Error('LINEAR_INVALID_BODY: The body is not a Linear delivery.');
}

/** The issue a delivery is about, as a change for the links that follow it; the layer reads it again from Linear. */
export function receivedOf(payload: Payload): IssueReceived | null {
  if (payload.type !== 'Issue') return null;
  const id = text((payload.data as Payload | undefined)?.id);
  if (!id) return null;
  if (payload.action === 'remove')
    return { key: id.toLowerCase(), deleted: true, code: LINEAR_NOT_FOUND };
  return { key: id.toLowerCase() };
}

/**
 * The description of a new issue with its files in Linear's storage: each file the body links as
 * `attachment://<id>` goes up and the link points there, an image still shown. Links to files not given stay as they
 * are, for the layer to reduce to their names.
 */
export async function withUploadedFiles(
  client: LinearClient,
  body: string | null,
  files: readonly IssueFile[],
): Promise<string | null> {
  if (body === null || files.length === 0) return body;
  const uploaded = new Map<string, string>();
  for (const file of files)
    if (body.includes(`attachment://${file.id}`))
      uploaded.set(
        file.id,
        await client.uploadFile({
          filename: file.filename,
          contentType: file.contentType,
          bytes: file.bytes,
        }),
      );
  return body.replace(
    /(!?)\[([^\]]*)\]\(attachment:\/\/([^)\s]+)\)/gu,
    (whole, bang: string, name: string, id: string) => {
      const url = uploaded.get(id);
      return url ? `${bang}[${name}](${url})` : whole;
    },
  );
}

/** Linear as an issue tracker and a connection platform. */
export class DefaultLinearService implements LinearService {
  private hooks: LinearBusiness = {};
  private readonly lastDelivery = new Map<string, number>();
  public readonly tracker: IssueTracker<LinearRef>;

  public constructor(private readonly deps: LinearServiceDeps) {
    this.tracker = this.makeTracker();
  }

  public get apiUrl(): string {
    return this.deps.apiUrl ?? DEFAULT_LINEAR_API_URL;
  }

  public get webUrl(): string {
    return (this.deps.webUrl ?? DEFAULT_LINEAR_WEB_URL).replace(/\/+$/u, '');
  }

  public get business(): LinearBusiness {
    return this.hooks;
  }

  public use(business: LinearBusiness): void {
    this.hooks = { ...this.hooks, ...business };
  }

  public gatewayFor(input: LinearGatewayInput): LinearClient {
    return (
      this.hooks.gateway?.(input) ?? new LinearGateway(input.token, this.apiUrl)
    );
  }

  public async inspect(
    token: string,
  ): Promise<{ readonly login: string; readonly workspace?: string }> {
    return this.gatewayFor({ connectionId: null, token }).viewer();
  }

  /** The client of an open connection. */
  private clientOf(
    connection: OpenConnection,
    context: IssueTrackerContext = {},
  ): LinearClient {
    const token = connection.secrets.token;
    if (!token) throw new LinearApiError(LINEAR_UNAUTHORIZED, 401);
    return this.gatewayFor({
      connectionId: connection.id,
      token,
      ...(context.transaction ? { transaction: context.transaction } : {}),
    });
  }

  private makeTracker(): IssueTracker<LinearRef> {
    /** An issue gone, or out of the key's reach, is the link's trouble. */
    const gone = (error: unknown): never => {
      if (error instanceof LinearApiError && error.code === LINEAR_NOT_FOUND)
        throw new IssueGoneError(error.code, error.status);
      throw error;
    };
    return {
      platform: LINEAR_PLATFORM,
      supportsFiles: true,
      parseRef: (value) => parseLinearRef(value, this.webUrl),
      keyOf: (ref) => ref.id.toLowerCase(),
      // A stored key is the issue's id, which stays when it moves to another team.
      refOf: (key) => (key ? { id: key } : null),
      labelOf: (url, key) => linearLabelOf(url, key),
      validContainer: (name) => isLinearTeamKey(name),
      read: (connection, ref, context) =>
        this.clientOf(connection, context).issue(ref).catch(gone),
      // Where a new issue may go: none while issues are switched off.
      containers: async (connection) =>
        hasCapability(connection, 'issues')
          ? this.clientOf(connection).repositories()
          : [],
      container: (connection, name) =>
        this.clientOf(connection).repository(name),
      assignees: (connection, container) =>
        this.clientOf(connection).assignees(container),
      // Following an issue already linked goes on while issues are off; opening one does not.
      create: async (connection, container, input, context) => {
        if (!hasCapability(connection, 'issues'))
          throw new LinearApiError(
            LINEAR_CAPABILITY_OFF,
            0,
            'Issues is switched off for this connection.',
          );
        const client = this.clientOf(connection, context);
        return client.createIssue(container, {
          title: input.title,
          body: await withUploadedFiles(client, input.body, input.files ?? []),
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
        'Could not note a Linear delivery.',
      );
    }
  }

  /** The `linear` connection platform. */
  public platform(): ConnectionPlatform {
    return {
      id: LINEAR_PLATFORM,
      secretFields: ['token', 'webhookSecret'],
      settingsSchema: linearSettingsSchema,
      capabilities: LINEAR_CAPABILITIES.map((id) => ({ id })),
      test: async (connection: OpenConnection) => {
        if (!connection.secrets.token)
          throw new Error('LINEAR_TOKEN_MISSING: Enter the API key.');
        const { login, workspace } = await this.clientOf(connection).viewer();
        return { identity: { login, ...(workspace ? { workspace } : {}) } };
      },
      webhook: {
        verify: async (
          request: IncomingWebhook,
          connection: OpenConnection,
        ) => {
          const secret = connection.secrets.webhookSecret;
          const signature = request.headers['linear-signature'];
          if (!secret || !signature)
            throw new Error(
              'LINEAR_SIGNATURE_MISSING: The delivery is not signed, or no webhook secret is saved.',
            );
          const expected = Buffer.from(
            createHmac('sha256', secret).update(request.body).digest('hex'),
          );
          const given = Buffer.from(signature);
          if (
            expected.length !== given.length ||
            !timingSafeEqual(expected, given)
          )
            throw new Error(
              'LINEAR_SIGNATURE_REFUSED: The delivery is not signed with this connection’s secret.',
            );
          const payload = parsePayload(request.body);
          const sentAt = payload.webhookTimestamp;
          const now = this.deps.now?.() ?? Date.now();
          // Without a usable timestamp the delivery's age is unknown, so it is refused like a stale one: a replayed
          // body cannot slip past the window by leaving the field out. Linear sends a JSON number; anything else, a
          // numeric string or a one-element array included, is not read as one.
          if (
            typeof sentAt !== 'number' ||
            !Number.isFinite(sentAt) ||
            Math.abs(now - sentAt) > LINEAR_WEBHOOK_SKEW_MS
          )
            throw new Error(
              'LINEAR_DELIVERY_STALE: The delivery was sent too long ago.',
            );
          await this.noteDelivery(connection.id);
          // Only issues mean anything here, and only while switched on: everything else is answered and dropped.
          if (payload.type !== 'Issue' || !hasCapability(connection, 'issues'))
            return { skip: true };
          // The delivery's own id comes in a header the signature does not cover; the body it does. The same body sent
          // again is the same delivery.
          return {
            externalId: `sha256:${createHash('sha256').update(request.body).digest('hex')}`,
          };
        },
        handle: async (
          event: StoredWebhookEvent,
          connection: OpenConnection,
        ) => {
          const change = receivedOf(parsePayload(event.body));
          if (change)
            await this.deps.issueTracking().received(connection.id, [change]);
        },
      },
    };
  }
}
