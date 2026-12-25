import { createHash } from 'node:crypto';

import {
  hasCapability,
  type ConnectionPlatform,
  type ConnectionsService,
  type IncomingWebhook,
  type OpenConnection,
  type StoredWebhookEvent,
} from '@nocobase/app-plugin-connections/server';
import {
  MESSAGING_CAPABILITY,
  type MessagingLogger,
  type MessagingService,
} from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';
import { z } from 'zod';

import { teamsAppPackage } from '../app-package.js';
import {
  TEAMS_CHANNELS_TABLE,
  TEAMS_PLATFORM,
  TeamsChannel,
  type TeamsActivity,
} from '../channel.js';
import {
  TeamsGateway,
  TeamsInboundVerifier,
  type TeamsCredentials,
  type TeamsEndpoints,
} from '../gateway.js';
import { TeamsGraph, type FileConsent } from '../graph.js';
import type {
  TeamsBusiness,
  TeamsGatewayInput,
  TeamsService,
} from '../tokens.js';

export interface TeamsServiceDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly messaging: () => MessagingService;
  readonly logger: MessagingLogger;
  readonly endpoints: TeamsEndpoints;
  readonly attachmentNote: (locale: string) => Promise<string>;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/** A busy channel needs no business call per activity to say the address works. */
const ACTIVITY_EVERY_MS = 60_000;

/** The non-secret settings of a Teams connection. */
export const teamsSettingsSchema: z.ZodType<Record<string, unknown>> =
  z.strictObject({
    appId: z.string().trim().regex(GUID),
    tenantId: z.string().trim().regex(GUID),
    multiTenant: z.boolean().default(false),
  });

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const credentialsOf = (connection: OpenConnection): TeamsCredentials => ({
  appId: str(connection.settings.appId),
  appSecret: connection.secrets.appSecret ?? '',
  tenantId: str(connection.settings.tenantId),
  multiTenant: connection.settings.multiTenant === true,
});

const inputOf = (
  credentials: TeamsCredentials & { readonly connectionId?: string | null },
): TeamsGatewayInput => ({
  appId: credentials.appId,
  appSecret: credentials.appSecret,
  tenantId: credentials.tenantId,
  multiTenant: credentials.multiTenant,
  connectionId: credentials.connectionId ?? null,
});

const credentialsOfInput = (input: TeamsGatewayInput): TeamsCredentials => ({
  appId: input.appId,
  appSecret: input.appSecret,
  tenantId: input.tenantId,
  multiTenant: input.multiTenant,
});

function parseActivity(body: string): TeamsActivity {
  try {
    const parsed = JSON.parse(body) as unknown;
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    // Said below.
  }
  throw new Error('TEAMS_INVALID_BODY: The body is not an activity.');
}

export class DefaultTeamsService implements TeamsService {
  private readonly made = new Map<string, TeamsChannel>();
  private readonly lastActivity = new Map<string, number>();
  private readonly verifier: TeamsInboundVerifier;
  private hooks: TeamsBusiness = {};

  constructor(private readonly deps: TeamsServiceDeps) {
    this.verifier = new TeamsInboundVerifier(deps.endpoints);
  }

  get business(): TeamsBusiness {
    return this.hooks;
  }

  use(business: TeamsBusiness): void {
    this.hooks = { ...this.hooks, ...business };
  }

  gatewayFor(
    credentials: TeamsCredentials & { readonly connectionId?: string | null },
  ): TeamsGateway {
    const input = inputOf(credentials);
    return (
      this.hooks.gateway?.(input) ??
      new TeamsGateway(credentialsOfInput(input), this.deps.endpoints)
    );
  }

  graphFor(
    credentials: TeamsCredentials & { readonly connectionId?: string | null },
  ): TeamsGraph {
    // Graph signs in through the bot's own tenant, whatever the bot was made as.
    const input = { ...inputOf(credentials), multiTenant: false };
    return (
      this.hooks.graph?.(input) ??
      new TeamsGraph(credentialsOfInput(input), this.deps.endpoints)
    );
  }

  async inspect(credentials: TeamsCredentials): Promise<void> {
    await this.gatewayFor({ ...credentials, connectionId: null }).signIn();
  }

  appPackage(input: {
    readonly appId: string;
    readonly origin: string;
  }): Uint8Array {
    return teamsAppPackage(input);
  }

  /** Removes what is kept of a deleted connection's channels. */
  async forget(connectionId: string): Promise<void> {
    await this.deps.database
      .connection()
      .query.deleteFrom(TEAMS_CHANNELS_TABLE)
      .where('connectionId', '=', connectionId)
      .execute();
  }

  removeChannel(connectionId: string): void {
    this.made.delete(connectionId);
    this.lastActivity.delete(connectionId);
    this.deps.messaging().removeChannel?.(TEAMS_PLATFORM, connectionId);
  }

  channel(connectionId: string): TeamsChannel {
    let channel = this.made.get(connectionId);
    if (!channel) {
      channel = new TeamsChannel(connectionId, {
        database: this.deps.database,
        connections: this.deps.connections,
        logger: this.deps.logger,
        endpoints: this.deps.endpoints,
        business: () => this.hooks,
        gatewayFor: (credentials) => this.gatewayFor(credentials),
        graphFor: (credentials) => this.graphFor(credentials),
        attachmentNote: this.deps.attachmentNote,
      });
      this.made.set(connectionId, channel);
      this.deps.messaging().addChannel(channel);
    }
    return channel;
  }

  channels(): readonly TeamsChannel[] {
    return [...this.made.values()];
  }

  fileConsent(connectionId: string): Promise<FileConsent> {
    return this.channel(connectionId).fileConsent();
  }

  async verify(
    connectionId: string,
    request: {
      readonly authorization: string | undefined;
      readonly body: string;
    },
  ): Promise<boolean> {
    const record = await this.deps.connections().get(connectionId);
    if (record?.platform !== TEAMS_PLATFORM) return false;
    let activity: TeamsActivity;
    try {
      activity = parseActivity(request.body);
    } catch {
      return false;
    }
    return this.proves(
      str(record.settings.appId),
      request.authorization,
      activity,
    );
  }

  private async proves(
    appId: string,
    authorization: string | undefined,
    activity: TeamsActivity,
  ): Promise<boolean> {
    return this.verifier.verify({
      authorization,
      appId,
      serviceUrl: activity.serviceUrl ?? '',
    });
  }

  private async noteActivity(connectionId: string): Promise<void> {
    const now = Date.now();
    if (now - (this.lastActivity.get(connectionId) ?? 0) < ACTIVITY_EVERY_MS)
      return;
    this.lastActivity.set(connectionId, now);
    try {
      await this.hooks.activity?.(connectionId);
    } catch (error) {
      this.deps.logger.warn(
        { connectionId, error: String(error) },
        'Could not note a Teams activity.',
      );
    }
  }

  /** The `teams` connection platform. */
  platform(): ConnectionPlatform {
    return {
      id: TEAMS_PLATFORM,
      // Two-way chat is the one thing a connection does; switched off, nothing is received or sent.
      capabilities: [{ id: MESSAGING_CAPABILITY }],
      secretFields: ['appSecret'],
      settingsSchema: teamsSettingsSchema,
      test: async (connection: OpenConnection) => {
        const credentials = credentialsOf(connection);
        if (!credentials.appSecret)
          throw new Error('APP_SECRET_MISSING: Enter the client secret.');
        await this.gatewayFor({
          ...credentials,
          connectionId: connection.id,
        }).signIn();
        return {
          identity: {
            appId: credentials.appId,
            tenantId: credentials.tenantId,
            fileConsent: await this.channel(connection.id)
              .fileConsent()
              .catch(() => 'unavailable'),
          },
        };
      },
      webhook: {
        verify: async (
          request: IncomingWebhook,
          connection: OpenConnection,
        ) => {
          const activity = parseActivity(request.body);
          if (
            !(await this.proves(
              str(connection.settings.appId),
              request.headers.authorization,
              activity,
            ))
          )
            throw new Error(
              'TEAMS_TOKEN_REFUSED: The request does not carry the Bot Framework’s token for this bot.',
            );
          await this.noteActivity(connection.id);
          // With chat switched off an activity is answered and not stored.
          if (!hasCapability(connection, MESSAGING_CAPABILITY))
            return { skip: true };
          // Activity ids repeat across conversations, and a conversation id can be long: the pair, hashed.
          return {
            externalId: activity.id
              ? createHash('sha256')
                  .update(`${activity.conversation?.id ?? ''}|${activity.id}`)
                  .digest('hex')
              : null,
          };
        },
        handle: async (
          event: StoredWebhookEvent,
          connection: OpenConnection,
        ) => {
          // One stored before chat was switched off is not handed over.
          if (!hasCapability(connection, MESSAGING_CAPABILITY)) return;
          await this.channel(connection.id).receive(parseActivity(event.body));
        },
      },
    };
  }
}
