import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import {
  type ConnectionPlatform,
  hasCapability,
  type IncomingWebhook,
  type OpenConnection,
  outboundProblem,
  type StoredWebhookEvent,
} from '@nocobase/app-plugin-connections/server';
import {
  IssueGoneError,
  withoutAttachments,
  type IssueReceived,
  type IssueTracker,
  type IssueTrackerContext,
  type IssueTrackingService,
  type NewIssue,
  type TrackedIssue,
} from '@nocobase/app-plugin-issue-tracking/server';
import { z } from 'zod';

import { JIRA_PLATFORM } from '../constants.js';
import {
  isJiraProjectKey,
  JIRA_NOT_FOUND,
  JIRA_UNAUTHORIZED,
  JiraApiError,
  JiraGateway,
  jiraLabelOf,
  normalizeSite,
  siteAddress,
  parseJiraRef,
  type JiraClient,
  type JiraCredential,
  type JiraRef,
} from '../gateway.js';
import type { JiraBusiness, JiraGatewayInput, JiraService } from '../tokens.js';

/**
 * A site as typed (`acme.atlassian.net`), kept as its origin. It is where the API token is sent, so it is an `https:`
 * address of a public host, without a user, query or fragment (`outboundProblem`).
 */
export const isJiraSite = (value: string): boolean =>
  outboundProblem(siteAddress(value)) === null;

const Site = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine(isJiraSite, {
    message: 'Write the site, such as acme.atlassian.net.',
  })
  .transform(normalizeSite);

/** The non-secret settings of a Jira connection: the site, and the email of the account the API token is. */
export const jiraSettingsSchema: z.ZodType<Record<string, unknown>> =
  z.strictObject({
    site: Site,
    email: z.string().trim().min(3).max(255).email(),
  });

/** What was asked of a connection whose capability for it is switched off. */
export const JIRA_CAPABILITY_OFF = 'JIRA_CAPABILITY_OFF';

/** What a person switches on a Jira connection: following work items and opening new ones. */
export const JIRA_CAPABILITIES = ['issues'] as const;

/** A busy webhook needs no business call per delivery to say the address works. */
const DELIVERY_EVERY_MS = 60_000;

export interface JiraServiceDeps {
  readonly issueTracking: () => IssueTrackingService;
  readonly logger: {
    warn(context: Record<string, unknown>, message: string): void;
  };
}

type Payload = Record<string, unknown>;

const text = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : '';

/** A connection's credential: its site and email, and its API token. */
export const credentialOf = (connection: OpenConnection): JiraCredential => ({
  site: text(connection.settings.site),
  email: text(connection.settings.email),
  token: connection.secrets.token ?? '',
});

/** The issue a delivery is about, as a change for the links that follow it; the layer reads it again from Jira. */
export function receivedOf(payload: Payload): IssueReceived | null {
  const event = text(payload.webhookEvent);
  if (!event.startsWith('jira:issue_')) return null;
  const id = text((payload.issue as Payload | undefined)?.id);
  if (!id) return null;
  if (event === 'jira:issue_deleted')
    return { key: id, deleted: true, code: JIRA_NOT_FOUND };
  return { key: id };
}

/** Our files' links in a description, pointing at the attachments Jira answered; an image reads as its link. */
const linkedTo = (
  description: string,
  attached: ReadonlyMap<string, string>,
): string | null =>
  withoutAttachments(
    description.replace(
      /!?\[([^\]]*)\]\(attachment:\/\/([^)\s]+)\)/gu,
      (whole, name: string, id: string) => {
        const url = attached.get(id);
        return url ? `[${name}](${url})` : whole;
      },
    ),
  );

/** Jira Cloud as an issue tracker and a connection platform. */
export class DefaultJiraService implements JiraService {
  private hooks: JiraBusiness = {};
  private readonly lastDelivery = new Map<string, number>();
  public readonly tracker: IssueTracker<JiraRef>;

  public constructor(private readonly deps: JiraServiceDeps) {
    this.tracker = this.makeTracker();
  }

  public get business(): JiraBusiness {
    return this.hooks;
  }

  public use(business: JiraBusiness): void {
    this.hooks = { ...this.hooks, ...business };
  }

  public gatewayFor(input: JiraGatewayInput): JiraClient {
    return this.hooks.gateway?.(input) ?? new JiraGateway(input.credential);
  }

  public async inspect(
    credential: JiraCredential,
  ): Promise<{ readonly login: string }> {
    return this.gatewayFor({ connectionId: null, credential }).viewer();
  }

  /** The client of an open connection. */
  private gatewayOf(
    connection: OpenConnection,
    context: IssueTrackerContext = {},
  ): JiraClient {
    const credential = credentialOf(connection);
    if (!credential.site || !credential.email || !credential.token)
      throw new JiraApiError(JIRA_UNAUTHORIZED, 401);
    return this.gatewayFor({
      connectionId: connection.id,
      credential,
      ...(context.transaction ? { transaction: context.transaction } : {}),
    });
  }

  /**
   * Jira takes files only on an issue that exists: it is opened with the description's links to our files as their
   * names, then each file goes to its Attachments, and the description is written again with those links pointing there.
   * A file that does not go up is left out rather than undo the issue, which is already in Jira.
   */
  private async create(
    gateway: JiraClient,
    container: string,
    input: NewIssue,
  ): Promise<TrackedIssue> {
    const issue = await gateway.createIssue(container, {
      title: input.title,
      body: withoutAttachments(input.body),
      ...(input.assignee ? { assignee: input.assignee } : {}),
    });
    const files = input.files ?? [];
    if (files.length === 0) return issue;
    const attached = new Map<string, string>();
    for (const file of files)
      try {
        attached.set(
          file.id,
          await gateway.attach(issue.label, {
            filename: file.filename,
            contentType: file.contentType,
            bytes: file.bytes,
          }),
        );
      } catch (error) {
        this.deps.logger.warn(
          { error: String(error), issue: issue.label, file: file.id },
          'A file did not go to the new Jira issue.',
        );
      }
    const description = input.body;
    if (!description || !/\]\(attachment:\/\//u.test(description)) return issue;
    const linked = linkedTo(description, attached);
    try {
      await gateway.describe(issue.label, linked);
    } catch (error) {
      this.deps.logger.warn(
        { error: String(error), issue: issue.label },
        'The new Jira issue kept its description without links to its files.',
      );
      return issue;
    }
    return { ...issue, body: linked };
  }

  private makeTracker(): IssueTracker<JiraRef> {
    /** An issue gone, or out of the account's reach (Jira answers both with 404), is the link's trouble. */
    const gone = (error: unknown): never => {
      if (error instanceof JiraApiError && error.code === JIRA_NOT_FOUND)
        throw new IssueGoneError(error.code, error.status);
      throw error;
    };
    return {
      platform: JIRA_PLATFORM,
      supportsFiles: true,
      parseRef: (value) => parseJiraRef(value),
      keyOf: (ref) => ref.key.toLowerCase(),
      // Stored keys are issue ids, which Jira's issue resource takes as it takes a key.
      refOf: (key) => (key ? { key } : null),
      labelOf: (url, key) => jiraLabelOf(url, key),
      validContainer: (name) => isJiraProjectKey(name),
      read: async (connection, ref, context) => {
        // A link to another site than the connection's is refused, as an issue the account cannot see.
        if (
          ref.site &&
          normalizeSite(ref.site).toLowerCase() !==
            normalizeSite(text(connection.settings.site)).toLowerCase()
        )
          throw new IssueGoneError(JIRA_NOT_FOUND);
        return this.gatewayOf(connection, context)
          .issue({ key: ref.key })
          .catch(gone);
      },
      // Where a new work item may go: none while issues are switched off.
      containers: async (connection) =>
        hasCapability(connection, 'issues')
          ? this.gatewayOf(connection).repositories()
          : [],
      container: (connection, name) =>
        this.gatewayOf(connection).repository(name),
      assignees: (connection, container) =>
        this.gatewayOf(connection).assignees(container),
      // Following a work item already linked goes on while issues are off; opening one does not.
      create: async (connection, container, input, context) => {
        if (!hasCapability(connection, 'issues'))
          throw new JiraApiError(
            JIRA_CAPABILITY_OFF,
            0,
            'Issues is switched off for this connection.',
          );
        return this.create(
          this.gatewayOf(connection, context),
          container,
          input,
        );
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
        'Could not note a Jira delivery.',
      );
    }
  }

  /** The `jira` connection platform. */
  public platform(): ConnectionPlatform {
    return {
      id: JIRA_PLATFORM,
      secretFields: ['token', 'webhookSecret'],
      settingsSchema: jiraSettingsSchema,
      // The API token goes to the site: another site needs it again.
      credentialTarget: {
        of: (settings) =>
          normalizeSite(typeof settings.site === 'string' ? settings.site : ''),
        secrets: ['token'],
      },
      capabilities: JIRA_CAPABILITIES.map((id) => ({ id })),
      test: async (connection: OpenConnection) => {
        if (!connection.secrets.token)
          throw new Error('JIRA_TOKEN_MISSING: Enter the API token.');
        const { login } = await this.gatewayOf(connection).viewer();
        return { identity: { login } };
      },
      webhook: {
        verify: async (
          request: IncomingWebhook,
          connection: OpenConnection,
        ) => {
          const secret = connection.secrets.webhookSecret;
          const signature = request.headers['x-hub-signature'];
          if (!secret || !signature)
            throw new Error(
              'JIRA_SIGNATURE_MISSING: The delivery is not signed, or no webhook secret is saved.',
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
              'JIRA_SIGNATURE_REFUSED: The delivery is not signed with this connection’s secret.',
            );
          let payload: Payload;
          try {
            payload = JSON.parse(request.body) as Payload;
          } catch {
            throw new Error('JIRA_INVALID_BODY: The body is not JSON.');
          }
          await this.noteDelivery(connection.id);
          // Only an issue's events mean anything here, and only while switched on: everything else is answered and
          // dropped.
          if (
            !text(payload.webhookEvent).startsWith('jira:issue_') ||
            !hasCapability(connection, 'issues')
          )
            return { skip: true };
          // Deliveries are told apart by the digest of the signed body, not the unsigned
          // `X-Atlassian-Webhook-Identifier`, so one sent again under another identifier is still the one already kept.
          // Jira's own retries send the same body.
          return {
            externalId: `sha256:${createHash('sha256').update(request.body).digest('hex')}`,
          };
        },
        handle: async (
          event: StoredWebhookEvent,
          connection: OpenConnection,
        ) => {
          const change = receivedOf(JSON.parse(event.body) as Payload);
          if (change)
            await this.deps.issueTracking().received(connection.id, [change]);
        },
      },
    };
  }
}
