import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { supportReport, topIssues } from '../../providers/support-report.js';

import {
  REPORT_DIMENSIONS,
  REPORT_GRANULARITIES,
} from '../../support/report.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import { type SupportEnv } from './shared.js';

const tags = ['Support'];

const Figures = {
  tickets: z.number(),
  firstResponse: z.number().nullable().meta({
    description:
      'Median minutes from coming in to the first reply; null with none.',
  }),
  resolution: z.number().nullable().meta({
    description:
      'Median minutes from coming in to being finished; null with none.',
  }),
  slaMet: z.number(),
  slaBreached: z.number(),
};

const Report = z
  .object({
    from: z.string(),
    to: z.string(),
    open: z.number(),
    overall: z.object(Figures),
    done: z.number(),
    reopened: z.number(),
    series: z.array(
      z.object({
        start: z.string(),
        created: z.number(),
        done: z.number(),
        reopened: z.number(),
        firstResponse: z.number().nullable(),
        resolution: z.number().nullable(),
      }),
    ),
    hours: z.array(z.array(z.number())),
    breakdowns: z.record(
      z.enum(REPORT_DIMENSIONS),
      z.array(
        z.object({
          key: z.string(),
          label: z.string(),
          /** A company's short name and logo, as a ticket's row shows it. */
          shortName: z.string().nullable().optional(),
          logo: z
            .object({
              fileId: z.string(),
              mimeType: z.string(),
              contentUrl: z.string(),
              updatedAt: z.string(),
            })
            .nullable()
            .optional(),
          ...Figures,
        }),
      ),
    ),
    breached: z.array(
      z.object({
        id: z.string(),
        number: z.number(),
        title: z.string(),
        dueAt: z.string().nullable(),
      }),
    ),
  })
  .meta({ ref: 'SupportReport' });

const TopIssue = z
  .object({
    kind: z.enum(['task', 'group']),
    id: z.string(),
    title: z.string(),
    /** A task's number and status; a group has neither. */
    number: z.number().nullable(),
    status: z.string().nullable(),
    external: z
      .object({
        platform: z.string(),
        key: z.string().nullable(),
        url: z.string().nullable(),
      })
      .nullable(),
    recent: z
      .number()
      .meta({ description: 'Its tickets that came in over the period.' }),
    open: z.number().meta({ description: 'Its tickets not finished now.' }),
    tickets: z.number().meta({ description: 'All its tickets.' }),
    companies: z.number(),
    sample: z.array(
      z.object({ id: z.string(), number: z.number(), title: z.string() }),
    ),
  })
  .meta({ ref: 'SupportTopIssue' });

/**
 * `GET /supportReport`: the support report over the last 7, 30 or 90 days, by day or by week, in the reader's time
 * zone (`server/support/report.ts`). Read like the weekly insights, with the Agent settings' `read`, until the
 * Insights page has a grant of its own.
 */
export function reportRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();
  const readReport: MiddlewareHandler<SupportEnv> = async (c, next) => {
    await c.get('authz').require({
      resource: { type: 'resource', id: AGENT_SETTINGS },
      action: 'read',
    });
    return next();
  };

  routes.get(
    '/supportReport',
    authenticate,
    authorization,
    readReport,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'Read the support report',
      operationId: 'readSupportReport',
      description: `How many tickets came in and were finished over the period, their median first-reply and resolution times, how many kept to their SLA, when in the week they came in, the same by company, tag, channel, priority and owner, and the unfinished tickets past their SLA. Merged tickets are left out. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: { '200': dataResponse(Report), ...apiErrorResponses },
    }),
    apiValidator(
      'query',
      z.object({
        days: z.enum(['7', '30', '90']).default('30'),
        granularity: z.enum(REPORT_GRANULARITIES).default('day'),
        timeZone: z.string().max(64).default('UTC').meta({
          description:
            "The reader's IANA time zone, which days and hours are counted in.",
        }),
      }),
    ),
    async (c) => {
      const { days, granularity, timeZone } = c.req.valid('query');
      return c.json({
        data: await supportReport(root, Number(days), granularity, timeZone),
      });
    },
  );

  routes.get(
    '/supportTopIssues',
    authenticate,
    authorization,
    readReport,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List the problems most tickets report',
      operationId: 'listSupportTopIssues',
      description: `The problems behind the tickets that came in over the last 7, 30 or 90 days, most of them first: each task the tickets are linked to, with its external issue where it follows one, and each group of tickets found to report one problem. With how many of its tickets came in over the period, are not finished, and in all, and from how many companies. Merged tickets are left out. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(z.array(TopIssue)),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({ days: z.enum(['7', '30', '90']).default('30') }),
    ),
    async (c) => {
      const since = Date.now() - Number(c.req.valid('query').days) * 86_400_000;
      return c.json({ data: await topIssues(root(), new Date(since)) });
    },
  );

  return routes;
}
