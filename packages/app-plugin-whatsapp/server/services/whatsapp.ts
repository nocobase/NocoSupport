import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';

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

import { WHATSAPP_PLATFORM, WhatsappChannel } from '../channel.js';
import {
  ChannelError,
  cloudApiChannel,
  GRAPH_BASE,
  verifySignature,
  webhookEvents,
  type NumberStanding,
  type WhatsAppChannel,
} from '../cloud-api.js';
import {
  fetchTemplates,
  renderTemplate,
  templateMessage,
  templateObstacle,
  templateValue,
  templateVariables,
  type TemplateComponent,
} from '../templates.js';
import type {
  WhatsappBusiness,
  WhatsappCredentials,
  WhatsappFilledTemplate,
  WhatsappService,
  WhatsappTemplate,
  WhatsappTemplateSync,
} from '../tokens.js';

export interface WhatsappServiceOptions {
  /** Where the Graph API is, in place of Meta's own: for tests. */
  readonly graphBase?: string;
}

export interface WhatsappServiceDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly messaging: () => MessagingService;
  readonly logger: MessagingLogger;
  readonly options: WhatsappServiceOptions;
}

/** The plugin's table of the templates copied from Meta, one row per template of a connection. */
export const WHATSAPP_TEMPLATES = 'whatsappTemplates';
/** The kind of run a template copy is recorded as. */
export const TEMPLATES_RUN = 'templates';

/** The non-secret settings of a WhatsApp connection. */
export const whatsappSettingsSchema: z.ZodType<Record<string, unknown>> =
  z.strictObject({
    phoneNumberId: z.string().trim().min(1).max(255),
    wabaId: z.string().trim().max(255).nullable().optional(),
  });

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const json = <T>(value: unknown): T | null => {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
};

const dateOf = (value: unknown): Date | null => {
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
};

const sameText = (a: string, b: string): boolean => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

export class DefaultWhatsappService implements WhatsappService {
  private readonly made = new Map<string, WhatsappChannel>();
  private hooks: WhatsappBusiness = {};

  constructor(private readonly deps: WhatsappServiceDeps) {}

  private get graphBase(): string {
    return this.deps.options.graphBase ?? GRAPH_BASE;
  }

  private root() {
    return this.deps.database.connection();
  }

  get business(): WhatsappBusiness {
    return this.hooks;
  }

  use(business: WhatsappBusiness): void {
    this.hooks = { ...this.hooks, ...business };
  }

  cloudApi(
    credentials: WhatsappCredentials & {
      readonly connectionId?: string | null;
    },
  ): WhatsAppChannel {
    const { accessToken, appSecret } = credentials;
    return (
      this.hooks.gateway?.({
        accessToken,
        appSecret,
        connectionId: credentials.connectionId ?? null,
      }) ?? cloudApiChannel({ accessToken, appSecret, base: this.graphBase })
    );
  }

  inspect(
    credentials: WhatsappCredentials,
    phoneNumberId: string,
  ): Promise<NumberStanding> {
    return this.cloudApi(credentials).standing(phoneNumberId);
  }

  newVerifyToken(): string {
    return randomBytes(24).toString('base64url');
  }

  removeChannel(connectionId: string): void {
    this.made.delete(connectionId);
    this.deps.messaging().removeChannel?.(WHATSAPP_PLATFORM, connectionId);
  }

  channel(connectionId: string): WhatsappChannel {
    let channel = this.made.get(connectionId);
    if (!channel) {
      channel = new WhatsappChannel(connectionId, {
        database: this.deps.database,
        connections: this.deps.connections,
        logger: this.deps.logger,
        graphBase: this.graphBase,
        business: () => this.hooks,
        cloudApi: (credentials) => this.cloudApi(credentials),
      });
      this.made.set(connectionId, channel);
      this.deps.messaging().addChannel(channel);
    }
    return channel;
  }

  channels(): readonly WhatsappChannel[] {
    return [...this.made.values()];
  }

  async verifySubscription(
    connectionId: string,
    query: {
      readonly mode?: string;
      readonly verifyToken?: string;
      readonly challenge?: string;
    },
  ): Promise<string | null> {
    if (query.mode !== 'subscribe' || !query.verifyToken) return null;
    let connection: OpenConnection | undefined;
    try {
      connection = await this.deps.connections().open(connectionId);
    } catch {
      return null;
    }
    const saved = connection?.secrets.verifyToken;
    if (connection?.platform !== WHATSAPP_PLATFORM || !saved) return null;
    return sameText(saved, query.verifyToken) ? (query.challenge ?? '') : null;
  }

  async syncTemplates(
    connectionId: string,
  ): Promise<{ readonly state: string; readonly error?: string } | null> {
    const record = await this.deps.connections().get(connectionId);
    const wabaId = str(record?.settings.wabaId);
    if (record?.platform !== WHATSAPP_PLATFORM || !wabaId) return null;
    const outcome = await this.deps
      .connections()
      .run(connectionId, TEMPLATES_RUN, async (connection) => {
        const found = await fetchTemplates(
          {
            base: this.graphBase,
            accessToken: connection.secrets.accessToken ?? '',
          },
          wabaId,
        );
        const now = new Date();
        await this.root().transaction(async (db) => {
          await db.query
            .deleteFrom(WHATSAPP_TEMPLATES)
            .where('connectionId', '=', connectionId)
            .execute();
          for (const template of found)
            await db.query
              .insertInto(WHATSAPP_TEMPLATES)
              .values({
                id: randomUUID(),
                connectionId,
                templateId: template.id,
                name: template.name,
                language: template.language,
                category: template.category,
                status: template.status,
                parameterFormat: template.parameterFormat,
                components: template.components,
                syncedAt: now,
              })
              .execute();
        });
        return { counts: { templates: found.length } };
      });
    return outcome;
  }

  async templateSync(connectionId: string): Promise<WhatsappTemplateSync> {
    // The runs are `@nocobase/app-plugin-connections`' record of every copy; a skipped one says nothing of Meta.
    const runs = await this.root()
      .query.selectFrom('connectionRuns')
      .select(['state', 'error', 'finishedAt'])
      .where('connectionId', '=', connectionId)
      .where('kind', '=', TEMPLATES_RUN)
      .where('state', 'in', ['succeeded', 'failed'])
      .orderBy('startedAt', 'desc')
      .limit(20)
      .execute();
    const last = runs[0];
    const succeeded = runs.find((run) => run.state === 'succeeded');
    return {
      syncedAt: dateOf(succeeded?.finishedAt),
      error: last?.state === 'failed' ? str(last.error) || 'SYNC_FAILED' : null,
    };
  }

  async templates(connectionId: string): Promise<readonly WhatsappTemplate[]> {
    const rows = await this.root()
      .query.selectFrom(WHATSAPP_TEMPLATES)
      .selectAll()
      .where('connectionId', '=', connectionId)
      .orderBy('name', 'asc')
      .orderBy('language', 'asc')
      .execute();
    return rows.map((row) => {
      const stored = json<unknown>(row.components);
      const components = (
        Array.isArray(stored) ? stored : []
      ) as TemplateComponent[];
      const template = {
        id: str(row.templateId),
        name: str(row.name),
        language: str(row.language),
        category: str(row.category),
        status: str(row.status),
        parameterFormat:
          row.parameterFormat === 'NAMED'
            ? ('NAMED' as const)
            : ('POSITIONAL' as const),
        components,
      };
      return {
        ...template,
        variables: templateVariables(components),
        obstacle: templateObstacle(template),
      };
    });
  }

  async fillTemplate(
    connectionId: string,
    templateId: string,
    given: Readonly<Record<string, string>>,
  ): Promise<WhatsappFilledTemplate | null> {
    const template = (await this.templates(connectionId)).find(
      ({ id }) => id === templateId,
    );
    if (!template || template.obstacle) return null;
    const values = Object.fromEntries(
      template.variables.map((name) => [
        name,
        templateValue(given[name] ?? ''),
      ]),
    );
    return {
      content: renderTemplate(template.components, values),
      payload: {
        template: templateMessage(template, template.variables, values),
      },
      missing: template.variables.filter((name) => !values[name]),
    };
  }

  /** Removes what the plugin keeps of a deleted connection: its templates. */
  async forget(connectionId: string): Promise<void> {
    await this.root()
      .query.deleteFrom(WHATSAPP_TEMPLATES)
      .where('connectionId', '=', connectionId)
      .execute();
  }

  async lastWebhookAt(connectionId: string): Promise<Date | null> {
    const row = await this.root()
      .query.selectFrom('connectionWebhookEvents')
      .select('receivedAt')
      .where('connectionId', '=', connectionId)
      .orderBy('receivedAt', 'desc')
      .limit(1)
      .executeTakeFirst();
    return dateOf(row?.receivedAt);
  }

  /** Hands a stored delivery's messages and statuses for the connection's number to its channel. */
  async handle(
    event: StoredWebhookEvent,
    connection: OpenConnection,
  ): Promise<void> {
    // One stored before chat was switched off is not handed over.
    if (!hasCapability(connection, MESSAGING_CAPABILITY)) return;
    let payload: unknown;
    try {
      payload = JSON.parse(event.body);
    } catch {
      return;
    }
    const number = str(connection.settings.phoneNumberId);
    const channel = this.channel(connection.id);
    for (const item of webhookEvents(payload, event.receivedAt.toISOString())) {
      // Another number on the same Meta app is not this connection's.
      if (item.phoneNumberId !== number) continue;
      if (item.kind === 'status') await channel.status(item);
      else await channel.receive(item);
    }
  }

  /** The `whatsapp` connection platform. */
  platform(): ConnectionPlatform {
    return {
      id: WHATSAPP_PLATFORM,
      // Two-way chat is the one thing a connection does; switched off, nothing is received or sent.
      capabilities: [{ id: MESSAGING_CAPABILITY }],
      secretFields: ['accessToken', 'appSecret', 'verifyToken'],
      settingsSchema: whatsappSettingsSchema,
      test: async (connection: OpenConnection) => {
        const { accessToken, appSecret } = connection.secrets;
        if (!accessToken)
          throw new Error('ACCESS_TOKEN_MISSING: Enter the access token.');
        const phoneNumberId = str(connection.settings.phoneNumberId);
        let standing: NumberStanding;
        try {
          standing = await this.cloudApi({
            accessToken,
            appSecret: appSecret ?? '',
            connectionId: connection.id,
          }).standing(phoneNumberId);
        } catch (error) {
          throw error instanceof ChannelError
            ? new Error(
                `WHATSAPP_REFUSED: Meta refused the number or token (${error.reason}).`,
              )
            : error;
        }
        return {
          identity: {
            name: standing.displayName ?? null,
            displayPhone: standing.displayPhone ?? null,
            qualityRating: standing.qualityRating ?? null,
          },
        };
      },
      webhook: {
        verify: (request: IncomingWebhook, connection: OpenConnection) => {
          const signature = request.headers['x-hub-signature-256'];
          const body = Buffer.from(request.body, 'utf8');
          if (
            !verifySignature(
              connection.secrets.appSecret ?? '',
              body,
              signature,
            )
          )
            return Promise.reject(
              new Error('The delivery is not signed with the app secret.'),
            );
          // With chat switched off a delivery is answered and not stored.
          if (!hasCapability(connection, MESSAGING_CAPABILITY))
            return Promise.resolve({ skip: true });
          // Meta gives a delivery no id of its own; the same body delivered again is the same delivery.
          return Promise.resolve({
            externalId: createHash('sha256').update(body).digest('hex'),
          });
        },
        handle: (event, connection) => this.handle(event, connection),
      },
    };
  }
}
