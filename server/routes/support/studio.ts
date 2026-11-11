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

import { ExternalApiError } from '../../providers/support-external/types.js';
import {
  isStudioProjectId,
  normalizeServer,
  parseStudioCredential,
  STUDIO_UNREACHABLE,
  studioCredentialText,
} from '../../providers/support-studio/gateway.js';
import {
  STUDIO_APP_ID,
  type SupportStudioService,
} from '../../providers/support-studio/service.js';
import { STUDIO_SETTINGS } from '../../support/resources.js';
import { externalApiError } from './task-external.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// NocoBase Studio in settings. The server's address and an API key go in here, sealed as one credential. Studio sends
// no webhooks, so there is no webhook to set up: what changes there is read on the schedule and as a task is opened.

type Row = Record<string, unknown>;

const tags = ['NocoBase Studio tasks'];

const Server = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine(
    (value) => {
      try {
        return Boolean(new URL(normalizeServer(value)).hostname);
      } catch {
        return false;
      }
    },
    { message: 'Write the server’s address, such as studio.example.com/main.' },
  );

const Project = z.string().trim().max(64).refine(isStudioProjectId, {
  message: 'Pick a project.',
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
  defaultRepo: Project.nullable().meta({
    description:
      'The id of the project a new issue goes to unless the person says otherwise.',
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
    defaultRepo: z.string().nullable(),
    defaultOwner: z.string().nullable(),
    lastSyncAt: z.string().nullable(),
    lastError: z.string().nullable(),
    demo: z.boolean().meta({
      description:
        'The demo dataset’s connection: it plays Studio with a made-up project and never reaches one.',
    }),
  })
  .meta({ ref: 'SupportStudioApp' });

const RepositoriesInput = z.strictObject({
  server: Server.optional(),
  key: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'A key not saved yet, with the server it goes with (the saved one where left out); left out, the saved credential.',
  }),
});

const ProjectView = z
  .strictObject({
    fullName: z.string().meta({ description: 'The project’s id.' }),
    name: z.string().optional(),
    private: z.boolean(),
  })
  .meta({ ref: 'SupportStudioProject' });

const MemberView = z
  .strictObject({
    id: z.string(),
    name: z.string(),
    email: z.string().nullable(),
  })
  .meta({ ref: 'SupportStudioMember' });

const isoOf = (value: unknown): string | null =>
  value ? new Date(value as string).toISOString() : null;

function appView(service: SupportStudioService, app: Row | undefined) {
  return {
    configured: Boolean(app),
    enabled: Boolean(app?.enabled),
    server: app?.server ? str(app.server) : null,
    login: app?.login ? str(app.login) : null,
    defaultRepo: app?.defaultRepo ? str(app.defaultRepo) : null,
    defaultOwner: app?.defaultOwner ? str(app.defaultOwner) : null,
    lastSyncAt: isoOf(app?.lastSyncAt),
    lastError: app?.lastError ? str(app.lastError) : null,
    demo: Boolean(app) && service.isDemoApp(app!),
  };
}

/** The saved credential's parts, for what a request leaves out; nothing for the demo's or none. */
function savedCredential(service: SupportStudioService, app: Row | undefined) {
  if (!app) return null;
  try {
    return parseStudioCredential(service.open(str(app.token)));
  } catch {
    return null;
  }
}

export interface StudioRouteDeps {
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  studio: () => SupportStudioService;
}

export function studioRoutes(deps: StudioRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, studio } = deps;
  const routes = new Hono<SupportEnv>();

  routes.get(
    '/supportStudio',
    authenticate,
    authorization,
    requireSettings(STUDIO_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the NocoBase Studio connection',
      operationId: 'getSupportStudio',
      description:
        'The API key is never answered. Requires `support.studio` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const service = studio();
      return c.json({ data: appView(service, await service.app()) });
    },
  );

  const projectRefusal = (message: string): ApiError =>
    new ApiError({
      status: 'INVALID_ARGUMENT',
      reason: 'STUDIO_PROJECT_NOT_FOUND',
      domain: SUPPORT_DOMAIN,
      message,
      fieldViolations: [{ field: 'defaultRepo', description: message }],
    });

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
        'Checks the key and the default project with the Studio server before saving them. Requires `support.studio` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Studio refused the key (`STUDIO_CREDENTIALS_REFUSED`), has no such project the key can see (`STUDIO_PROJECT_NOT_FOUND`), the application has no master keys (`STUDIO_SECRETS_NOT_CONFIGURED`), or the server could not be reached (`STUDIO_UNREACHABLE`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = studio();
      if (!service.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'STUDIO_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message: 'The application has no master keys to keep the key with.',
        });
      const existing = await service.app();
      const demo = Boolean(existing) && service.isDemoApp(existing!);
      // What is left out is the saved credential's, unless that is the demo's, which has none to give.
      const saved = demo ? null : savedCredential(service, existing);
      const server = input.server ?? saved?.server;
      const key = input.key ?? saved?.key;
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
      const credential = keepDemo
        ? service.open(str(existing!.token))
        : studioCredentialText({ server: server!, key: key! });
      let login: string;
      try {
        ({ login } = await service.gatewayFor(credential).viewer());
      } catch (error) {
        if (
          error instanceof ExternalApiError &&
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
      // The default project has to be one the key can see.
      let defaultRepo = input.defaultRepo ?? null;
      if (defaultRepo) {
        try {
          defaultRepo = (
            await service.gatewayFor(credential).repository(defaultRepo)
          ).fullName;
        } catch (error) {
          if (
            error instanceof ExternalApiError &&
            error.code !== STUDIO_UNREACHABLE
          )
            throw projectRefusal(
              'Studio has no such project that this key can see.',
            );
          throw externalApiError(error);
        }
      }
      // The default owner has to be one of Studio's people; left out, the saved one stays.
      let defaultOwner: string | null =
        input.defaultOwner === undefined
          ? existing?.defaultOwner
            ? str(existing.defaultOwner)
            : null
          : input.defaultOwner;
      if (input.defaultOwner) {
        try {
          const people = await service.membersFor(credential);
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
      const now = new Date();
      const values = {
        token: service.seal(credential),
        server: keepDemo ? str(existing!.server) : normalizeServer(server!),
        login,
        defaultRepo,
        defaultOwner,
        enabled: true,
        lastError: null,
        updatedAt: now,
      };
      await service.save(
        existing ? values : { ...values, id: STUDIO_APP_ID, createdAt: now },
        Boolean(existing),
      );
      return c.json({ data: appView(service, await service.app()) });
    },
  );

  // A POST so that a key not saved yet goes in the body, never in a URL.
  routes.post(
    '/supportStudio/repositories',
    authenticate,
    authorization,
    requireSettings(STUDIO_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'List the projects a key can see',
      operationId: 'listSupportStudioProjects',
      description:
        'To pick the default project from while the connection is set up: with the key typed, before it is saved, or the saved one. Empty when there is neither, or Studio refuses it. Requires `support.studio` `update`.',
      responses: {
        '200': dataResponse(ProjectView.array(), 'The projects, by name.'),
        ...apiErrorResponses,
      },
    }),
    apiValidator('json', RepositoriesInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = studio();
      const existing = await service.app();
      try {
        let credential: string | null = null;
        if (input.key) {
          const server =
            input.server ?? savedCredential(service, existing)?.server;
          if (server)
            credential = studioCredentialText({ server, key: input.key });
        } else if (existing) credential = service.open(str(existing.token));
        if (!credential) return c.json({ data: [] });
        return c.json({ data: await service.repositoriesFor(credential) });
      } catch (error) {
        // A key Studio refuses is told on saving; here it only offers nothing.
        if (error instanceof ExternalApiError) return c.json({ data: [] });
        throw error;
      }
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
    apiValidator('json', RepositoriesInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = studio();
      const existing = await service.app();
      try {
        let credential: string | null = null;
        if (input.key) {
          const server =
            input.server ?? savedCredential(service, existing)?.server;
          if (server)
            credential = studioCredentialText({ server, key: input.key });
        } else if (existing) credential = service.open(str(existing.token));
        if (!credential) return c.json({ data: [] });
        const people = await service.membersFor(credential);
        return c.json({
          data: [...people].sort((a, b) => a.name.localeCompare(b.name)),
        });
      } catch (error) {
        if (error instanceof ExternalApiError) return c.json({ data: [] });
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
      return c.json({ data: appView(service, undefined) });
    },
  );

  return routes;
}
