import { createHash } from 'node:crypto';

import {
  type ConnectionPlatform,
  type ConnectionsService,
  hasCapability,
  type OpenConnection,
  outboundProblem,
} from '@nocobase/app-plugin-connections/server';
import {
  IssueGoneError,
  withoutAttachments,
  type IssueTracker,
  type IssueTrackerContext,
} from '@nocobase/app-plugin-issue-tracking/server';
import { z } from 'zod';

import { STUDIO_PLATFORM } from '../constants.js';
import {
  isStudioProjectId,
  normalizeServer,
  serverAddress,
  parseStudioRef,
  STUDIO_NOT_FOUND,
  STUDIO_UNAUTHORIZED,
  StudioApiError,
  StudioGateway,
  type StudioClient,
  type StudioCredential,
  type StudioMember,
  type StudioRef,
  studioLabelOf,
} from '../gateway.js';
import type {
  StudioBusiness,
  StudioClientInput,
  StudioService,
} from '../tokens.js';

export const STUDIO_NOT_CONNECTED = 'STUDIO_NOT_CONNECTED';
/** What was asked of a connection whose capability for it is switched off. */
export const STUDIO_CAPABILITY_OFF = 'STUDIO_CAPABILITY_OFF';

/** What a person switches on a Studio connection: following issues and opening new ones. */
export const STUDIO_CAPABILITIES = ['issues'] as const;

/** How long Studio's people are kept for matching owners and for a settings page's list. */
const MEMBERS_KEPT_MS = 5 * 60_000;

/**
 * Whether a typed address is one: a host, with or without its scheme and application path. It is where the API key is
 * sent, so it is an `https:` address of a public host, without a user, query or fragment (`outboundProblem`).
 */
export const isStudioServer = (value: string): boolean =>
  outboundProblem(serverAddress(value)) === null;

/**
 * A Studio connection's settings: the server's address with its application path (kept as `https://host/main`), and the
 * Studio user who owns a new issue when the person it is for has no Studio account with the same email.
 */
export const studioSettingsSchema: z.ZodType<Record<string, unknown>> =
  z.strictObject({
    server: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .refine(isStudioServer, {
        message: 'Write the server’s address, such as studio.example.com/main.',
      })
      .transform(normalizeServer),
    defaultOwner: z.string().trim().min(1).max(64).nullable().optional(),
  });

export interface StudioServiceDeps {
  readonly connections: () => ConnectionsService;
  readonly logger: {
    warn(context: Record<string, unknown>, message: string): void;
  };
}

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/** The credential of an open connection. */
export function credentialOf(connection: OpenConnection): StudioCredential {
  const server = text(connection.settings.server);
  const token = connection.secrets.token ?? '';
  if (!server || !token) throw new StudioApiError(STUDIO_UNAUTHORIZED, 401);
  return { server, token };
}

/** NocoBase Studio as an issue tracker and a connection platform. Studio sends no webhooks. */
export class DefaultStudioService implements StudioService {
  private hooks: StudioBusiness = {};
  // Per credential, by a digest of it; this process only.
  private readonly memberLists = new Map<
    string,
    { readonly at: number; readonly list: readonly StudioMember[] }
  >();
  public readonly tracker: IssueTracker<StudioRef>;

  public constructor(private readonly deps: StudioServiceDeps) {
    this.tracker = this.makeTracker();
  }

  public get business(): StudioBusiness {
    return this.hooks;
  }

  public use(business: StudioBusiness): void {
    this.hooks = { ...this.hooks, ...business };
  }

  public gatewayFor(input: StudioClientInput): StudioClient {
    return this.hooks.gateway?.(input) ?? new StudioGateway(input.credential);
  }

  public async inspect(
    credential: StudioCredential,
  ): Promise<{ readonly login: string }> {
    return this.gatewayFor({ connectionId: null, credential }).viewer();
  }

  private gatewayOf(
    connection: OpenConnection,
    context: IssueTrackerContext = {},
  ): StudioClient {
    return this.gatewayFor({
      connectionId: connection.id,
      credential: credentialOf(connection),
      ...(context.transaction ? { transaction: context.transaction } : {}),
    });
  }

  private async membersOf(
    credential: StudioCredential,
    client: () => StudioClient,
  ): Promise<readonly StudioMember[]> {
    const key = createHash('sha256')
      .update(`${normalizeServer(credential.server)}\n${credential.token}`)
      .digest('hex');
    const now = Date.now();
    const kept = this.memberLists.get(key);
    if (kept && now - kept.at < MEMBERS_KEPT_MS) return kept.list;
    const list = await client().members();
    for (const [other, entry] of this.memberLists)
      if (now - entry.at >= MEMBERS_KEPT_MS) this.memberLists.delete(other);
    this.memberLists.set(key, { at: now, list });
    return list;
  }

  public async membersFor(
    credential: StudioCredential,
  ): Promise<readonly StudioMember[]> {
    return this.membersOf(credential, () =>
      this.gatewayFor({ connectionId: null, credential }),
    );
  }

  public async members(connectionId: string): Promise<readonly StudioMember[]> {
    let connection: OpenConnection | undefined;
    try {
      connection = await this.deps.connections().open(connectionId);
    } catch {
      connection = undefined;
    }
    if (connection?.platform !== STUDIO_PLATFORM || !connection.enabled)
      throw new StudioApiError(STUDIO_NOT_CONNECTED, 0);
    const open = connection;
    return this.membersOf(credentialOf(open), () => this.gatewayOf(open));
  }

  /**
   * Who owns a new issue on Studio: the person there with the email asked for, else the connection's default owner,
   * else nobody named, which a person's key takes as itself and a service account's key is refused for
   * (`STUDIO_OWNER_REQUIRED`).
   */
  private async ownerFor(
    connection: OpenConnection,
    client: StudioClient,
    email: string | null | undefined,
  ): Promise<string | undefined> {
    const fallback = text(connection.settings.defaultOwner) || undefined;
    if (!email) return fallback;
    try {
      const wanted = email.trim().toLowerCase();
      const match = (
        await this.membersOf(credentialOf(connection), () => client)
      ).find((member) => member.email?.toLowerCase() === wanted);
      return match?.id ?? fallback;
    } catch (error) {
      // Studio's people out of reach: the default, as no match would give.
      this.deps.logger.warn(
        { err: error },
        'NocoBase Studio’s people could not be read to name an owner.',
      );
      return fallback;
    }
  }

  private makeTracker(): IssueTracker<StudioRef> {
    const gone = (error: unknown): never => {
      if (error instanceof StudioApiError && error.code === STUDIO_NOT_FOUND)
        throw new IssueGoneError(error.code, error.status);
      throw error;
    };
    return {
      platform: STUDIO_PLATFORM,
      supportsFiles: true,
      parseRef: (value) => parseStudioRef(value),
      // A link names an identifier or an id; what a link keeps is the id the issue answers with.
      keyOf: (ref) => ref.key,
      // A stored key is the issue's id, which Studio's issue route takes as it takes an identifier.
      refOf: (key) => (key ? { key } : null),
      labelOf: (url, key) => studioLabelOf(url, key),
      validContainer: (name) => isStudioProjectId(name),
      read: async (connection, ref, context) => {
        // A link to another server than the connection's is refused, as an issue the key cannot see.
        if (
          ref.server &&
          normalizeServer(ref.server).toLowerCase() !==
            normalizeServer(text(connection.settings.server)).toLowerCase()
        )
          throw new IssueGoneError(STUDIO_NOT_FOUND);
        return this.gatewayOf(connection, context)
          .issue({ key: ref.key })
          .catch(gone);
      },
      // Where a new issue may go: none while issues are switched off.
      containers: async (connection) =>
        hasCapability(connection, 'issues')
          ? this.gatewayOf(connection).repositories()
          : [],
      container: (connection, name) =>
        this.gatewayOf(connection).repository(name),
      assignees: (connection, container) =>
        this.gatewayOf(connection).assignees(container),
      // Following an issue already linked goes on while issues are off; opening one does not.
      create: async (connection, container, input, context) => {
        if (!hasCapability(connection, 'issues'))
          throw new StudioApiError(
            STUDIO_CAPABILITY_OFF,
            0,
            'Issues is switched off for this connection.',
          );
        const client = this.gatewayOf(connection, context);
        // The person picked on the form, else the one the email names, else the default owner.
        const ownerUserId =
          input.assignee ??
          (await this.ownerFor(connection, client, input.ownerEmail));
        // Each file goes up first and the issue is made with it attached; one that does not go up is left out, its
        // link reading as its name, rather than the issue not being opened.
        const uploaded = new Map<string, { id: string; url: string }>();
        for (const file of input.files ?? [])
          try {
            uploaded.set(
              file.id,
              await client.upload({
                filename: file.filename,
                contentType: file.contentType,
                bytes: file.bytes,
              }),
            );
          } catch (error) {
            this.deps.logger.warn(
              { err: error, file: file.id },
              'A file did not go up to NocoBase Studio for a new issue.',
            );
          }
        const body =
          input.body === null
            ? null
            : withoutAttachments(
                input.body.replace(
                  /(!?)\[([^\]]*)\]\(attachment:\/\/([^)\s]+)\)/gu,
                  (whole, bang: string, name: string, id: string) => {
                    const url = uploaded.get(id)?.url;
                    return url ? `${bang}[${name}](${url})` : whole;
                  },
                ),
              );
        return client.createIssue(container, {
          title: input.title,
          body,
          attachmentIds: [...uploaded.values()].map((file) => file.id),
          ...(ownerUserId ? { ownerUserId } : {}),
        });
      },
    };
  }

  /** The `studio` connection platform: no webhook, since Studio sends none. */
  public platform(): ConnectionPlatform {
    return {
      id: STUDIO_PLATFORM,
      secretFields: ['token'],
      settingsSchema: studioSettingsSchema,
      // The API key goes to the server: another server needs it again.
      credentialTarget: {
        of: (settings) =>
          normalizeServer(
            typeof settings.server === 'string' ? settings.server : '',
          ),
        secrets: ['token'],
      },
      capabilities: STUDIO_CAPABILITIES.map((id) => ({ id })),
      test: async (connection: OpenConnection) => {
        if (!connection.secrets.token)
          throw new Error('STUDIO_TOKEN_MISSING: Enter an API key.');
        const { login } = await this.gatewayOf(connection).viewer();
        return { identity: { login } };
      },
    };
  }
}
