import {
  isStudioServer,
  normalizeServer,
  STUDIO_UNREACHABLE,
  StudioApiError,
  type StudioCredential,
  type StudioService,
} from '@nocobase/app-plugin-nocobase-studio/server';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import type { SupportStudio } from '../../providers/support-studio.js';
import { STUDIO_SETTINGS } from '../../support/resources.js';
import { externalApiError } from './task-external.js';
import { requireSettings, SUPPORT_DOMAIN, type SupportEnv } from './shared.js';
import {
  requireSealing,
  saveTrackerConnection,
  trackerView,
} from './tracker-settings.js';

// NocoBase Studio in settings. The connection is support's row of `connections` (`@nocobase/app-plugin-nocobase-studio`):
// the server's address and the default owner are its settings, the API key its secret. Studio sends no webhooks, so
// there is no webhook to set up: what changes there is read on the schedule and as a task is opened.

const tags = ['NocoBase Studio tasks'];

const Server = z
  .string()
  .trim()
  .min(1)
  .max(255)
  // Where the API key is sent: an `https:` address of a public host, without a user, query or fragment.
  .refine(isStudioServer, {
    message: 'Write the server’s address, such as studio.example.com/main.',
  });

const AppInput = z.strictObject({
  server: Server.optional().meta({
    description:
      'The Studio server’s address, its application path included, such as `https://studio.example.com/main`. Required the first time; left out, the saved one stays.',
  }),
  key: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'An API key made in Studio (Settings › API keys). Required the first time; left out, the saved one stays.',
  }),
  defaultOwner: z.string().trim().min(1).max(64).nullable().optional().meta({
    description:
      'The Studio user who owns a new issue when the task’s owner has no Studio account with the same email; left out, the saved one stays.',
  }),
});

const AppView = z
  .strictObject({
    configured: z.boolean(),
    enabled: z.boolean(),
    server: z.string().nullable(),
    login: z.string().nullable(),
    defaultOwner: z.string().nullable(),
    lastSyncAt: z.string().nullable(),
    lastError: z.string().nullable(),
    demo: z.boolean().meta({
      description:
        'The demo dataset’s connection: it plays Studio with a made-up project and never reaches one.',
    }),
  })
  .meta({ ref: 'SupportStudioApp' });

const CredentialInput = z.strictObject({
  server: Server.optional(),
  key: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'A key not saved yet, with the server it goes with (the saved one where left out); left out, the saved credential.',
  }),
});

const MemberView = z
  .strictObject({
    id: z.string(),
    name: z.string(),
    email: z.string().nullable(),
  })
  .meta({ ref: 'SupportStudioMember' });

async function appView(studio: SupportStudio) {
  const {
    record,
    lastWebhookAt: _lastWebhookAt,
    ...view
  } = await trackerView(studio);
  const text = (value: unknown) =>
    typeof value === 'string' && value ? value : null;
  return {
    ...view,
    server: text(record?.settings.server),
    defaultOwner: text(record?.settings.defaultOwner),
  };
}

/** The saved credential's parts, for what a request leaves out; nothing when there is none. */
async function savedCredential(
  studio: SupportStudio,
): Promise<StudioCredential | null> {
  if (!(await studio.record())) return null;
  const open = await studio.open();
  if (!open) return null;
  const server = open.settings.server;
  return {
    server: typeof server === 'string' ? server : '',
    token: open.secrets.token ?? '',
  };
}

export interface StudioRouteDeps {
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  studio: () => SupportStudio;
  plugin: () => StudioService;
}

export function studioRoutes(deps: StudioRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, studio, plugin } = deps;
  const routes = new Hono<SupportEnv>();
  const gateway = (credential: StudioCredential) =>
    plugin().gatewayFor({ connectionId: studio().connectionId, credential });

  /** A key typed with its server (the saved one where left out), or the saved credential. */
  const credentialOf = async (input: {
    readonly server?: string | undefined;
    readonly key?: string | undefined;
  }): Promise<StudioCredential | null> => {
    const saved = await savedCredential(studio());
    if (!input.key) return saved;
    const server = input.server ?? saved?.server;
    return server
      ? { server: normalizeServer(server), token: input.key }
      : null;
  };

  routes.get(
    '/supportStudio',
    authenticate,
    authorization,
    requireSettings(STUDIO_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read the NocoBase Studio connection',
      operationId: 'getSupportStudio',
      description:
        'The API key is never answered. Requires `support.studio` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: await appView(studio()) }),
  );

  routes.put(
    '/supportStudio',
    authenticate,
    authorization,
    requireSettings(STUDIO_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Connect NocoBase Studio',
      operationId: 'setSupportStudio',
      description:
        'Checks the key with the Studio server before saving it. Requires `support.studio` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Studio refused the key (`STUDIO_CREDENTIALS_REFUSED`), the application has no master keys (`STUDIO_SECRETS_NOT_CONFIGURED`), or the server could not be reached (`STUDIO_UNREACHABLE`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = studio();
      requireSealing(service, 'key');
      const existing = await savedCredential(service);
      const demo = Boolean(existing) && (await service.isDemo());
      // What is left out is the saved credential's, unless that is the demo's, which has none to give.
      const saved = demo ? null : existing;
      const server = input.server ?? saved?.server;
      // The saved key was given for the saved server: another server needs the key typed again.
      const sameServer =
        !!saved &&
        !!server &&
        normalizeServer(server) === normalizeServer(saved.server);
      const key = input.key ?? (sameServer ? saved?.token : undefined);
      const keepDemo = demo && !input.key;
      if (!keepDemo && (!server || !key))
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the server’s address and an API key.',
          fieldViolations: [
            ...(server
              ? []
              : [
                  {
                    field: 'server',
                    description: 'Enter the server’s address.',
                  },
                ]),
            ...(key
              ? []
              : [{ field: 'key', description: 'Enter an API key.' }]),
          ],
        });
      const credential: StudioCredential = keepDemo
        ? existing!
        : { server: normalizeServer(server!), token: key! };
      try {
        await gateway(credential).viewer();
      } catch (error) {
        if (
          error instanceof StudioApiError &&
          error.code !== STUDIO_UNREACHABLE
        )
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'STUDIO_CREDENTIALS_REFUSED',
            domain: SUPPORT_DOMAIN,
            message: 'The Studio server refused this API key.',
            metadata: { code: error.code, field: 'key' },
          });
        throw externalApiError(error);
      }
      // The default owner has to be one of Studio's people; left out, the saved one stays.
      const record = await service.record();
      const savedOwner = record?.settings.defaultOwner;
      let defaultOwner: string | null =
        input.defaultOwner === undefined
          ? typeof savedOwner === 'string' && savedOwner
            ? savedOwner
            : null
          : input.defaultOwner;
      if (input.defaultOwner) {
        try {
          const people = await plugin().membersFor(credential);
          if (!people.some((person) => person.id === input.defaultOwner))
            throw new ApiError({
              status: 'INVALID_ARGUMENT',
              reason: 'STUDIO_OWNER_NOT_FOUND',
              domain: SUPPORT_DOMAIN,
              message: 'Studio has no such person.',
              fieldViolations: [
                {
                  field: 'defaultOwner',
                  description: 'Studio has no such person.',
                },
              ],
            });
        } catch (error) {
          if (error instanceof ApiError) throw error;
          throw externalApiError(error);
        }
      } else if (input.defaultOwner === null) defaultOwner = null;
      await saveTrackerConnection(service, {
        settings: { server: credential.server, defaultOwner },
        secrets: { token: credential.token },
      });
      return c.json({ data: await appView(service) });
    },
  );

  // A POST so that a key not saved yet goes in the body, never in a URL.
  routes.post(
    '/supportStudio/members',
    authenticate,
    authorization,
    requireSettings(STUDIO_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'List the people a new issue can be owned by',
      operationId: 'listSupportStudioMembers',
      description:
        'Studio’s active people, to pick the default owner from: with the key typed, before it is saved, or the saved one. Empty when there is neither, or Studio refuses it. Requires `support.studio` `update`.',
      responses: {
        '200': dataResponse(MemberView.array(), 'The people, by name.'),
        ...apiErrorResponses,
      },
    }),
    apiValidator('json', CredentialInput),
    async (c) => {
      const credential = await credentialOf(c.req.valid('json'));
      if (!credential) return c.json({ data: [] });
      try {
        const people = await plugin().membersFor(credential);
        return c.json({
          data: [...people].sort((a, b) => a.name.localeCompare(b.name)),
        });
      } catch (error) {
        if (error instanceof StudioApiError) return c.json({ data: [] });
        throw error;
      }
    },
  );

  routes.delete(
    '/supportStudio',
    authenticate,
    authorization,
    requireSettings(STUDIO_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Disconnect NocoBase Studio',
      operationId: 'deleteSupportStudio',
      description:
        'Deletes the saved credential and the account it is. Tasks following an issue keep what they last read. Requires `support.studio` `update`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const service = studio();
      await service.disconnect();
      return c.json({ data: await appView(service) });
    },
  );

  return routes;
}
