// What the settings of every issue tracker share (GitHub, Linear, Jira, NocoBase Studio): support's connection is a row
// of `connections`, owned by the platform's plugin, so it shows on System settings › Connections › All connections too;
// where new issues go and when the platform last called in are support's own.

import {
  isConnectionsError,
  type ConnectionRecord,
} from '@nocobase/app-plugin-connections/server';
import type { Application } from '@nocobase/app-server/application';
import { connectionsToken } from '@nocobase/app-plugin-connections/server';
import {
  ApiError,
  type AppRootRouteContribution,
  defineRootRoutes,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';

import type { SupportTracker } from '../../providers/support-external/tracker.js';
import { SUPPORT_DOMAIN } from './shared.js';

/** The code a connection's last error starts with (`GITHUB_RATE_LIMITED`…), for the page to say. */
export function errorCodeOf(message: string | null): string | null {
  if (!message) return null;
  return (/\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/u.exec(message)?.[0] ?? message).slice(
    0,
    64,
  );
}

/** What every tracker's settings page shows. */
export interface TrackerView {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly login: string | null;
  readonly lastWebhookAt: string | null;
  /** When the connection last read its issues, or was checked. */
  readonly lastSyncAt: string | null;
  readonly lastError: string | null;
  readonly demo: boolean;
}

export async function trackerView(
  tracker: SupportTracker,
): Promise<TrackerView & { readonly record: ConnectionRecord | undefined }> {
  const record = await tracker.record();
  const login = record?.identity?.login;
  return {
    record,
    configured: Boolean(record),
    enabled: Boolean(record?.enabled),
    login: typeof login === 'string' && login ? login : null,
    lastWebhookAt: record ? await tracker.lastWebhookAt() : null,
    lastSyncAt: record?.checkedAt?.toISOString() ?? null,
    lastError: record?.state === 'error' ? errorCodeOf(record.lastError) : null,
    demo: Boolean(record) && (await tracker.isDemo()),
  };
}

/** Refused when the application has no master keys to keep a credential with. */
export function requireSealing(tracker: SupportTracker, what: string): void {
  if (!tracker.canSeal)
    throw new ApiError({
      status: 'FAILED_PRECONDITION',
      reason: `${tracker.platform.toUpperCase()}_SECRETS_NOT_CONFIGURED`,
      domain: SUPPORT_DOMAIN,
      message: `The application has no master keys to keep the ${what} with.`,
    });
}

/**
 * Saves support's connection on the platform: the one there is, or a new one under support's id; then checks it, so
 * that its identity is the account the credentials are. Saving turns it on.
 */
export async function saveTrackerConnection(
  tracker: SupportTracker,
  input: {
    readonly settings: Readonly<Record<string, unknown>>;
    readonly secrets: Readonly<Record<string, string>>;
    readonly enabled?: boolean;
  },
): Promise<void> {
  const connections = tracker.connectionsService();
  const id = tracker.connectionId;
  const enabled = input.enabled ?? true;
  if (await tracker.record())
    await connections.update(id, {
      enabled,
      settings: input.settings,
      secrets: input.secrets,
    });
  else
    await connections.create({
      id,
      platform: tracker.platform,
      name: tracker.title,
      enabled,
      settings: input.settings,
      secrets: input.secrets,
    });
  await connections.test(id);
}

/**
 * The address a platform was given before its connection was its own, kept so every webhook already configured keeps
 * working: it hands the request to support's connection as `POST /api/connections/{id}/webhook` would. Public because
 * the platform has no session; the platform's plugin checks the signature.
 */
export function trackerWebhookRoutes(
  path: string,
  tracker: (app: Application) => SupportTracker,
): AppRootRouteContribution<Application> {
  return defineRootRoutes((app) => {
    const router = new Hono();
    router.post(
      path,
      // What is stored is an issue or a comment, far smaller: as the connection's own address takes.
      bodyLimit({
        maxSize: 1024 * 1024,
        onError: (c) => c.text('Payload Too Large', 413),
      }),
      async (c) => {
        const body = await c.req.text();
        try {
          await app.container
            .resolve(connectionsToken)
            .receive(tracker(app).connectionId, {
              headers: c.req.header(),
              body,
              url: c.req.url,
            });
          return c.text('OK', 200);
        } catch (error) {
          // Refused, or no connection that is on: neither is the platform's to retry.
          if (
            isConnectionsError(error, 'WEBHOOK_REFUSED') ||
            isConnectionsError(error, 'CONNECTION_NOT_FOUND')
          )
            return c.text('Unauthorized', 401);
          throw error;
        }
      },
    );
    return router;
  });
}
