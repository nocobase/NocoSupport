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

import { DEMO_LANGUAGES } from '../../support/demo/content/index.js';
import { DemoRefused, type SupportDemo } from '../../support/demo/service.js';
import { DEMO_DATA_SETTINGS } from '../../support/resources.js';
import { IdempotencyHeader } from './ticket-schemas.js';
import {
  requireSettings,
  SUPPORT_DOMAIN,
  userIdOf,
  type SupportEnv,
} from './shared.js';

const Count = z.number().int();

const DemoStatusSchema = z
  .object({
    status: z.enum(['none', 'importing', 'present', 'removing', 'failed']),
    languages: z.enum(DEMO_LANGUAGES).array(),
    language: z.enum(DEMO_LANGUAGES).nullable(),
    action: z.enum(['import', 'clear']).nullable(),
    progress: z.number().int().min(0).max(100),
    error: z.string().nullable(),
    startedAt: z.string().nullable(),
    importedAt: z.string().nullable(),
    counts: z.object({
      services: Count,
      tags: Count,
      companies: Count,
      contacts: Count,
      companyServices: Count,
      tickets: Count,
      tasks: Count,
      approvals: Count,
      accounts: Count,
    }),
    accounts: z
      .object({
        userId: z.string(),
        username: z.string().nullable(),
        email: z.string(),
        name: z.string(),
        role: z.enum(['supervisor', 'agent', 'customer']),
        password: z.string().nullable().meta({
          description:
            "The account's address before the `@` followed by `123`; only for a caller holding the settings item's `update`.",
        }),
      })
      .array(),
  })
  .meta({ id: 'DemoDataStatus' });

const ImportInput = z.strictObject({
  language: z.enum(DEMO_LANGUAGES).default(DEMO_LANGUAGES[0]),
});
const ClearInput = z.strictObject({});

function refusal(error: unknown): unknown {
  if (!(error instanceof DemoRefused)) return error;
  return new ApiError({
    status: error.reason === 'DEMO_BUSY' ? 'ABORTED' : 'FAILED_PRECONDITION',
    reason: error.reason,
    domain: SUPPORT_DOMAIN,
    message: error.message,
  });
}

/**
 * Settings → Demo data: the dataset's state, importing it and removing it. Behind the settings item
 * `support.demoData`: `read` to see it, `update` to import or remove it (and to see the demo accounts' passwords).
 */
export function demoDataRoutes(
  demo: () => SupportDemo,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const tags = ['Demo data'];
  const canUpdate = async (c: Parameters<typeof userIdOf>[0]) =>
    (
      await c.get('authz').authorize({
        resource: { type: 'settings', id: DEMO_DATA_SETTINGS },
        action: 'update',
      })
    ).effect !== 'deny';

  routes.get(
    '/demoData',
    authenticate,
    authorization,
    requireSettings(DEMO_DATA_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the demo data status',
      operationId: 'getDemoData',
      description: `Requires the \`${DEMO_DATA_SETTINGS}\` settings item's \`read\`. Whether the demo dataset is there, being imported or removed, or failed (with why), with how many of its records remain and its demo accounts.`,
      responses: {
        '200': dataResponse(DemoStatusSchema, 'The demo data status.'),
        ...apiErrorResponses,
      },
    }),
    async (c) => c.json({ data: await demo().status(await canUpdate(c)) }),
  );

  routes.post(
    '/demoData/import',
    authenticate,
    authorization,
    requireSettings(DEMO_DATA_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Import the demo data',
      operationId: 'importDemoData',
      description: `Requires the \`${DEMO_DATA_SETTINGS}\` settings item's \`update\`. Starts importing the demo dataset in \`language\` and answers at once with the status \`importing\`; read the status until it is \`present\` or \`failed\`. Refused while a dataset is there, failed or being worked on: remove it first. The same \`Idempotency-Key\` starts nothing again.`,
      responses: {
        '202': dataResponse(DemoStatusSchema, 'The import has started.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The demo data is there already, or what a failed run left is (`DEMO_PRESENT`).',
        ),
        '409': apiErrorResponse(
          409,
          'The demo data is being imported or removed (`DEMO_BUSY`).',
        ),
      },
    }),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', ImportInput),
    async (c) => {
      const { language } = c.req.valid('json');
      try {
        await demo().startImport({
          key: c.req.valid('header')['idempotency-key'],
          actorId: userIdOf(c),
          language,
        });
      } catch (error) {
        throw refusal(error);
      }
      return c.json({ data: await demo().status(true) }, 202);
    },
  );

  routes.post(
    '/demoData/clear',
    authenticate,
    authorization,
    requireSettings(DEMO_DATA_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Remove the demo data',
      operationId: 'clearDemoData',
      description: `Requires the \`${DEMO_DATA_SETTINGS}\` settings item's \`update\`. Starts removing exactly the records the import created, with what hangs off them, and disables the demo accounts; answers at once with the status \`removing\`. Also removes what a failed import left. The same \`Idempotency-Key\` starts nothing again.`,
      responses: {
        '202': dataResponse(DemoStatusSchema, 'The removal has started.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(400, 'There is no demo data (`DEMO_ABSENT`).'),
        '409': apiErrorResponse(
          409,
          'The demo data is being imported or removed (`DEMO_BUSY`).',
        ),
      },
    }),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', ClearInput),
    async (c) => {
      try {
        await demo().startClear({
          key: c.req.valid('header')['idempotency-key'],
          actorId: userIdOf(c),
        });
      } catch (error) {
        throw refusal(error);
      }
      return c.json({ data: await demo().status(true) }, 202);
    },
  );

  return routes;
}
