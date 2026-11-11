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
import type { ExternalIssue } from '../support-external/types.js';
import {
  DEMO_STUDIO_LOGIN,
  DEMO_STUDIO_PREFIX,
  DEMO_STUDIO_PROJECT,
  DEMO_STUDIO_SERVER,
  DEMO_STUDIO_TOKEN,
  DemoStudioGateway,
} from './demo-gateway.js';
import {
  isStudioProjectId,
  normalizeServer,
  parseStudioCredential,
  parseStudioRef,
  STUDIO_NOT_FOUND,
  STUDIO_UNAUTHORIZED,
  StudioApiError,
  StudioGateway,
  type StudioRef,
  studioLabelOf,
} from './gateway.js';

type Row = Record<string, unknown>;

export const STUDIO_SECRET_PURPOSE = 'support-studio-credentials';
export const STUDIO_APP_ID = 'studio';
export const STUDIO_PLATFORM = 'studio';

/**
 * Tasks that are NocoBase Studio issues (`ExternalTaskService`): a Studio server's gateway and its links. The
 * connection's credential is the server's address and an API key, sealed as one; the address is kept in the clear too,
 * to say where a link goes. An issue is kept by its id. Studio sends no webhooks: what changes there is read on the
 * schedule and as a task is opened.
 */
export class SupportStudioService extends ExternalTaskService<StudioRef> {
  constructor(
    database: DatabaseManager,
    secrets: SecretsService,
    runtime: () => LifecycleRuntime,
    logger: ExternalLogger,
  ) {
    super(database, secrets, runtime, logger, {
      platform: STUDIO_PLATFORM,
      appTable: 'supportStudioApps',
      appId: STUDIO_APP_ID,
      secretPurpose: STUDIO_SECRET_PURPOSE,
      notFoundCode: STUDIO_NOT_FOUND,
      demo: {
        token: DEMO_STUDIO_TOKEN,
        login: DEMO_STUDIO_LOGIN,
        container: DEMO_STUDIO_PROJECT,
      },
    });
  }

  /** `token`: the sealed credential, opened; `connection`, the transaction the demo's numbering reads through. */
  override gatewayFor(
    token: string,
    connection?: DatabaseConnection,
  ): StudioGateway | DemoStudioGateway {
    // The demo's connection plays Studio without reaching it.
    if (token === DEMO_STUDIO_TOKEN)
      return new DemoStudioGateway(() =>
        this.nextDemoNumber(connection ?? this.root()),
      );
    const credential = parseStudioCredential(token);
    if (!credential) throw new StudioApiError(STUDIO_UNAUTHORIZED, 0);
    return new StudioGateway(credential);
  }

  override parseRef(text: string): StudioRef | null {
    return parseStudioRef(text);
  }

  override validContainer(value: string): boolean {
    return isStudioProjectId(value);
  }

  override labelOf(url: string, key: string): string {
    return studioLabelOf(url, key);
  }

  override get supportsFiles(): boolean {
    return true;
  }

  /**
   * Studio takes files as the issue is made: each goes up first, the issue is opened with them attached, and the
   * description's links to our files point to their copies there, so an image still shows. A file that does not go up
   * is left out, its link reading as its name, rather than the issue not being opened.
   */
  protected override async newIssue(
    app: Row,
    container: string,
    input: { readonly title: string; readonly description: string | null },
    files: readonly FileContent[],
    connection?: DatabaseConnection,
  ): Promise<ExternalIssue> {
    const gateway = this.gatewayOf(app, connection) as
      StudioGateway | DemoStudioGateway;
    const uploaded = new Map<string, { id: string; url: string }>();
    for (const file of files)
      try {
        uploaded.set(
          file.id,
          await gateway.upload({
            filename: file.filename,
            contentType: file.mimeType,
            bytes: file.bytes,
          }),
        );
      } catch (error) {
        this.logger.warn(
          { err: error, file: file.id },
          'A file did not go up to NocoBase Studio for a new issue.',
        );
      }
    const description = input.description;
    const linked =
      description === null
        ? null
        : withoutAttachments(
            description.replace(
              /(!?)\[([^\]]*)\]\(attachment:\/\/([^)\s]+)\)/gu,
              (whole, bang: string, name: string, id: string) => {
                const url = uploaded.get(id)?.url;
                return url ? `${bang}[${name}](${url})` : whole;
              },
            ),
          );
    return gateway.createIssue(container, {
      title: input.title,
      body: linked,
      attachmentIds: [...uploaded.values()].map((file) => file.id),
    });
  }

  /** A link to another server than the connection's is refused, as an issue the key cannot see. */
  override async read(app: Row, ref: StudioRef): Promise<ExternalIssue> {
    if (
      ref.server &&
      normalizeServer(ref.server).toLowerCase() !==
        normalizeServer(str(app.server)).toLowerCase()
    )
      throw new StudioApiError(STUDIO_NOT_FOUND, 404);
    return super.read(app, { key: ref.key });
  }

  /** A stored issue is read again by its id. */
  protected override refOfRow(row: Row): StudioRef | null {
    const key = str(row.externalKey);
    return key ? { key } : null;
  }

  protected override demoConnectionValues(): Record<string, unknown> {
    return { server: DEMO_STUDIO_SERVER };
  }

  /** The number a new issue in the made-up project takes: after every one the demo's tasks follow. */
  private async nextDemoNumber(
    connection: DatabaseConnection,
  ): Promise<number> {
    const prefix = `${DEMO_STUDIO_PREFIX.toLowerCase()}-`;
    const rows = await connection.query
      .selectFrom('tasks')
      .select('externalKey')
      .where('externalPlatform', '=', STUDIO_PLATFORM)
      .where('externalKey', 'like', `${prefix}%`)
      .execute();
    const numbers = rows.map((row) =>
      Number(str(row.externalKey).slice(prefix.length) || 0),
    );
    return Math.max(1380, ...numbers) + 1;
  }
}
