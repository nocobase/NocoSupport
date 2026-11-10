import { createHmac, timingSafeEqual } from 'node:crypto';

import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import type { FileContent } from '../../support/files.js';
import {
  ExternalTaskService,
  type ExternalLogger,
  str,
  withoutAttachments,
} from '../support-external/service.js';
import { ExternalApiError } from '../support-external/types.js';
import {
  DEMO_LINEAR_LOGIN,
  DEMO_LINEAR_TEAM,
  DEMO_LINEAR_TOKEN,
  DemoLinearGateway,
} from './demo-gateway.js';
import {
  isLinearTeamKey,
  LINEAR_NOT_FOUND,
  LinearGateway,
  type LinearRef,
  linearLabelOf,
  parseLinearRef,
} from './gateway.js';

type Row = Record<string, unknown>;

export const LINEAR_SECRET_PURPOSE = 'support-linear-credentials';
export const LINEAR_APP_ID = 'linear';
export const LINEAR_PLATFORM = 'linear';

/** How far a delivery's own time may be from now; Linear advises a minute, this allows for clocks apart. */
const WEBHOOK_SKEW_MS = 5 * 60_000;

export interface LinearOptions {
  readonly apiUrl?: string;
  readonly webUrl?: string;
}

/**
 * Tasks that are Linear issues (`ExternalTaskService`): Linear's gateway, its links and its webhook, signed with the
 * secret Linear made for it, which is pasted into settings. An issue is kept by its id, which stays when it moves to
 * another team and takes another identifier.
 */
export class SupportLinearService extends ExternalTaskService<LinearRef> {
  constructor(
    database: DatabaseManager,
    secrets: SecretsService,
    runtime: () => LifecycleRuntime,
    private readonly options: LinearOptions,
    logger: ExternalLogger,
  ) {
    super(database, secrets, runtime, logger, {
      platform: LINEAR_PLATFORM,
      appTable: 'supportLinearApps',
      appId: LINEAR_APP_ID,
      secretPurpose: LINEAR_SECRET_PURPOSE,
      notFoundCode: LINEAR_NOT_FOUND,
      demo: {
        token: DEMO_LINEAR_TOKEN,
        login: DEMO_LINEAR_LOGIN,
        container: DEMO_LINEAR_TEAM,
      },
    });
  }

  /** `connection`: the transaction the caller is in, which the demo's numbering reads through. */
  override gatewayFor(
    token: string,
    connection?: DatabaseConnection,
  ): LinearGateway | DemoLinearGateway {
    // The demo's connection plays Linear without reaching it.
    if (token === DEMO_LINEAR_TOKEN)
      return new DemoLinearGateway(() =>
        this.nextDemoNumber(connection ?? this.root()),
      );
    return new LinearGateway(token, this.options.apiUrl);
  }

  override parseRef(text: string): LinearRef | null {
    return parseLinearRef(text, this.options.webUrl);
  }

  override validContainer(value: string): boolean {
    return isLinearTeamKey(value);
  }

  override get supportsFiles(): boolean {
    return true;
  }

  /**
   * Each of our files the description links goes up to Linear and is linked from there: an image still shows, any other
   * file reads as its link. A link to a file not among `files` keeps its name alone, as on any platform.
   */
  protected override async issueBody(
    app: Row,
    markdown: string | null,
    files: readonly FileContent[],
    connection?: DatabaseConnection,
  ): Promise<string | null> {
    if (markdown === null || files.length === 0)
      return withoutAttachments(markdown);
    const gateway = this.gatewayOf(app, connection) as
      LinearGateway | DemoLinearGateway;
    const uploaded = new Map<string, string>();
    for (const file of files)
      if (markdown.includes(`attachment://${file.id}`))
        uploaded.set(
          file.id,
          await gateway.uploadFile({
            filename: file.filename,
            contentType: file.mimeType,
            bytes: file.bytes,
          }),
        );
    const linked = markdown.replace(
      /(!?)\[([^\]]*)\]\(attachment:\/\/([^)\s]+)\)/gu,
      (whole, bang: string, name: string, id: string) => {
        const url = uploaded.get(id);
        return url ? `${bang}[${name}](${url})` : whole;
      },
    );
    return withoutAttachments(linked);
  }

  override labelOf(url: string, key: string): string {
    return linearLabelOf(url, key);
  }

  /** A stored issue is read again by its id. */
  protected override refOfRow(row: Row): LinearRef | null {
    const key = str(row.externalKey);
    return key ? { id: key } : null;
  }

  /** The number a new issue in the made-up team takes: after every one the demo's tasks follow. */
  private async nextDemoNumber(
    connection: DatabaseConnection,
  ): Promise<number> {
    const prefix = `${DEMO_LINEAR_TEAM.toLowerCase()}-`;
    const rows = await connection.query
      .selectFrom('tasks')
      .select('externalKey')
      .where('externalPlatform', '=', LINEAR_PLATFORM)
      .where('externalKey', 'like', `${prefix}%`)
      .execute();
    const numbers = rows.map((row) =>
      Number(str(row.externalKey).slice(prefix.length) || 0),
    );
    return Math.max(140, ...numbers) + 1;
  }

  // The webhook.

  /**
   * False for what did not come from Linear: a signature that does not match the secret Linear made for the webhook, or
   * a delivery too far from now. An issue's event is read again from Linear rather than taken from the delivery, whose
   * shape only partly says what a task needs.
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
    // Until Linear's secret is pasted there is nothing to check a delivery against.
    if (!secret) return false;
    const expected = Buffer.from(
      createHmac('sha256', secret).update(body).digest('hex'),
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
    const sentAt = Number(payload.webhookTimestamp);
    if (
      Number.isFinite(sentAt) &&
      Math.abs(Date.now() - sentAt) > WEBHOOK_SKEW_MS
    )
      return false;
    await this.noteApp({ lastWebhookAt: new Date() });
    if (payload.type !== 'Issue') return true;
    const id = str((payload.data as Row | undefined)?.id);
    if (!id) return true;
    const row = await this.taskFollowing(id.toLowerCase());
    if (!row) return true;
    if (payload.action === 'remove') {
      await this.fail(row, LINEAR_NOT_FOUND);
      return true;
    }
    try {
      await this.apply(str(row.id), await this.gatewayOf(app).issue({ id }));
    } catch (error) {
      if (error instanceof ExternalApiError && error.code === LINEAR_NOT_FOUND)
        await this.fail(row, LINEAR_NOT_FOUND);
      // Anything else: the schedule reads it again in a few minutes.
    }
    return true;
  }
}
