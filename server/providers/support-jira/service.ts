import { createHmac, timingSafeEqual } from 'node:crypto';

import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import type { FileContent } from '../../support/files.js';
import {
  ExternalTaskService,
  type ExternalLogger,
  type NewIssueInput,
  str,
  withoutAttachments,
} from '../support-external/service.js';
import {
  ExternalApiError,
  type ExternalIssue,
} from '../support-external/types.js';
import {
  DEMO_JIRA_LOGIN,
  DEMO_JIRA_PROJECT,
  DEMO_JIRA_SITE,
  DEMO_JIRA_TOKEN,
  DemoJiraGateway,
} from './demo-gateway.js';
import {
  isJiraProjectKey,
  JIRA_NOT_FOUND,
  JIRA_UNAUTHORIZED,
  JiraApiError,
  JiraGateway,
  type JiraRef,
  jiraLabelOf,
  normalizeSite,
  parseJiraCredential,
  parseJiraRef,
} from './gateway.js';

type Row = Record<string, unknown>;

export const JIRA_SECRET_PURPOSE = 'support-jira-credentials';
export const JIRA_APP_ID = 'jira';
export const JIRA_PLATFORM = 'jira';

/**
 * Tasks that are Jira issues (`ExternalTaskService`): Jira Cloud's gateway, its links and its webhook, signed with a
 * secret this connection made. The connection's credential is its site, an account's email and an API token, sealed as
 * one; the site is kept in the clear too, to say where a link goes. An issue is kept by its id, which stays when it moves
 * to another project and takes another key.
 */
export class SupportJiraService extends ExternalTaskService<JiraRef> {
  constructor(
    database: DatabaseManager,
    secrets: SecretsService,
    runtime: () => LifecycleRuntime,
    logger: ExternalLogger,
  ) {
    super(database, secrets, runtime, logger, {
      platform: JIRA_PLATFORM,
      appTable: 'supportJiraApps',
      appId: JIRA_APP_ID,
      secretPurpose: JIRA_SECRET_PURPOSE,
      notFoundCode: JIRA_NOT_FOUND,
      demo: {
        token: DEMO_JIRA_TOKEN,
        login: DEMO_JIRA_LOGIN,
        container: DEMO_JIRA_PROJECT,
      },
    });
  }

  /** `token`: the sealed credential, opened; `connection`, the transaction the demo's numbering reads through. */
  override gatewayFor(
    token: string,
    connection?: DatabaseConnection,
  ): JiraGateway | DemoJiraGateway {
    // The demo's connection plays Jira without reaching it.
    if (token === DEMO_JIRA_TOKEN)
      return new DemoJiraGateway(() =>
        this.nextDemoNumber(connection ?? this.root()),
      );
    const credential = parseJiraCredential(token);
    if (!credential) throw new JiraApiError(JIRA_UNAUTHORIZED, 0);
    return new JiraGateway(credential);
  }

  override parseRef(text: string): JiraRef | null {
    return parseJiraRef(text);
  }

  override validContainer(value: string): boolean {
    return isJiraProjectKey(value);
  }

  override labelOf(url: string, key: string): string {
    return jiraLabelOf(url, key);
  }

  override get supportsFiles(): boolean {
    return true;
  }

  /**
   * Jira takes files only on an issue that exists: it is opened with the description's links to our files as their
   * names, then each file goes to its Attachments, and the description is written again with those links pointing there.
   * An image reads as its link, since a description shows only images Jira's own editor placed. A file that does not
   * go up is left out rather than undo the issue, which is already in Jira.
   */
  protected override async newIssue(
    app: Row,
    container: string,
    input: NewIssueInput,
    files: readonly FileContent[],
    connection?: DatabaseConnection,
  ): Promise<ExternalIssue> {
    const gateway = this.gatewayOf(app, connection) as
      JiraGateway | DemoJiraGateway;
    const issue = await gateway.createIssue(container, {
      title: input.title,
      body: withoutAttachments(input.description),
      ...(input.assignee ? { assignee: input.assignee } : {}),
    });
    if (files.length === 0) return issue;
    const attached = new Map<string, string>();
    for (const file of files)
      try {
        attached.set(
          file.id,
          await gateway.attach(issue.label, {
            filename: file.filename,
            contentType: file.mimeType,
            bytes: file.bytes,
          }),
        );
      } catch (error) {
        this.logger.warn(
          { err: error, issue: issue.label, file: file.id },
          'A file did not go to the new Jira issue.',
        );
      }
    const description = input.description;
    if (!description || !/\]\(attachment:\/\//u.test(description)) return issue;
    const linked = withoutAttachments(
      description.replace(
        /!?\[([^\]]*)\]\(attachment:\/\/([^)\s]+)\)/gu,
        (whole, name: string, id: string) => {
          const url = attached.get(id);
          return url ? `[${name}](${url})` : whole;
        },
      ),
    );
    try {
      await gateway.describe(issue.label, linked);
    } catch (error) {
      this.logger.warn(
        { err: error, issue: issue.label },
        'The new Jira issue kept its description without links to its files.',
      );
      return issue;
    }
    return { ...issue, body: linked };
  }

  /** A link to another site than the connection's is refused, as an issue the account cannot see. */
  override async read(app: Row, ref: JiraRef): Promise<ExternalIssue> {
    if (
      ref.site &&
      normalizeSite(ref.site).toLowerCase() !==
        normalizeSite(str(app.site)).toLowerCase()
    )
      throw new JiraApiError(JIRA_NOT_FOUND, 404);
    return super.read(app, { key: ref.key });
  }

  /** A stored issue is read again by its id. */
  protected override refOfRow(row: Row): JiraRef | null {
    const key = str(row.externalKey);
    return key ? { key } : null;
  }

  protected override demoConnectionValues(): Record<string, unknown> {
    return { site: DEMO_JIRA_SITE };
  }

  /** The number a new issue in the made-up project takes: after every one the demo's tasks follow. */
  private async nextDemoNumber(
    connection: DatabaseConnection,
  ): Promise<number> {
    const prefix = `${DEMO_JIRA_PROJECT.toLowerCase()}-`;
    const rows = await connection.query
      .selectFrom('tasks')
      .select('externalKey')
      .where('externalPlatform', '=', JIRA_PLATFORM)
      .where('externalKey', 'like', `${prefix}%`)
      .execute();
    const numbers = rows.map((row) =>
      Number(str(row.externalKey).slice(prefix.length) || 0),
    );
    return Math.max(310, ...numbers) + 1;
  }

  // The webhook.

  /**
   * False for what did not come from Jira: a signature (`X-Hub-Signature`, `sha256=` and the HMAC of the body) that
   * does not match the secret this connection made. An issue's event is read again from Jira rather than taken from the
   * delivery.
   */
  async accept(
    body: Uint8Array,
    signature: string | undefined,
  ): Promise<boolean> {
    const app = await this.enabledApp();
    if (!app || !signature || this.isDemoApp(app)) return false;
    let secret: string;
    try {
      secret = this.open(str(app.webhookSecret));
    } catch {
      return false;
    }
    const expected = Buffer.from(
      `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`,
    );
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given))
      return false;
    let payload: Row;
    try {
      payload = JSON.parse(Buffer.from(body).toString('utf8')) as Row;
    } catch {
      return false;
    }
    await this.noteApp({ lastWebhookAt: new Date() });
    const event = str(payload.webhookEvent);
    if (!event.startsWith('jira:issue_')) return true;
    const id = str((payload.issue as Row | undefined)?.id);
    if (!id) return true;
    const row = await this.taskFollowing(id);
    if (!row) return true;
    if (event === 'jira:issue_deleted') {
      await this.fail(row, JIRA_NOT_FOUND);
      return true;
    }
    try {
      await this.apply(
        str(row.id),
        await this.gatewayOf(app).issue({ key: id }),
      );
    } catch (error) {
      if (error instanceof ExternalApiError && error.code === JIRA_NOT_FOUND)
        await this.fail(row, JIRA_NOT_FOUND);
      // Anything else: the schedule reads it again in a few minutes.
    }
    return true;
  }
}
