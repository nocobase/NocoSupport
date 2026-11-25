import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  buildReport,
  REPORT_DIMENSIONS,
  REPORT_GRANULARITIES,
} from '../../support/report.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import { toDate } from '../../support/ticket-rows.js';
import { byIds, userNames } from '../../support/tickets.js';
import { str, type SupportEnv } from './shared.js';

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
    series: z.array(
      z.object({
        start: z.string(),
        created: z.number(),
        done: z.number(),
        firstResponse: z.number().nullable(),
        resolution: z.number().nullable(),
      }),
    ),
    hours: z.array(z.array(z.number())),
    breakdowns: z.record(
      z.enum(REPORT_DIMENSIONS),
      z.array(z.object({ key: z.string(), label: z.string(), ...Figures })),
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

/** A time zone the runtime knows, else none. */
const timeZoneOf = (value: string): string | null => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return value;
  } catch {
    return null;
  }
};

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
      resource: { type: 'settings', id: AGENT_SETTINGS },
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
      const rows = await root()
        .query.selectFrom('tickets')
        .select([
          'id',
          'number',
          'title',
          'status',
          'priority',
          'source',
          'companyId',
          'ownerId',
          'createdAt',
          'firstRespondedAt',
          'completedAt',
          'slaPolicy',
          'slaBreached',
          'slaDueAt',
        ])
        .where('mergedIntoId', 'is', null)
        .execute();
      const tagRows = await root()
        .query.selectFrom('ticketTags')
        .select(['ticketId', 'tagId'])
        .execute();
      const tagsOf = new Map<string, string[]>();
      for (const row of tagRows)
        tagsOf.set(str(row.ticketId), [
          ...(tagsOf.get(str(row.ticketId)) ?? []),
          str(row.tagId),
        ]);
      const report = buildReport({
        tickets: rows.map((row) => ({
          id: str(row.id),
          number: Number(row.number),
          title: str(row.title),
          status: str(row.status),
          priority: str(row.priority) || null,
          source: str(row.source) || null,
          companyId: str(row.companyId) || null,
          ownerId: str(row.ownerId) || null,
          createdAt: toDate(row.createdAt)!,
          firstRespondedAt: toDate(row.firstRespondedAt),
          completedAt: toDate(row.completedAt),
          slaPolicy: Boolean(row.slaPolicy),
          slaBreached: Boolean(row.slaBreached),
          slaDueAt: toDate(row.slaDueAt),
          tagIds: tagsOf.get(str(row.id)) ?? [],
        })),
        now: new Date(),
        days: Number(days),
        granularity,
        timeZone: timeZoneOf(timeZone) ?? 'UTC',
      });
      // Each company, tag and owner by its name; a channel and a priority are named by the page, in its language.
      const { breakdowns } = report;
      const [companies, tagNames, people] = await Promise.all([
        byIds(
          root(),
          'companies',
          ['id', 'name'],
          breakdowns.company.map((one) => one.key),
        ),
        byIds(
          root(),
          'tags',
          ['id', 'name'],
          breakdowns.tag.map((one) => one.key),
        ),
        userNames(
          root(),
          breakdowns.owner.map((one) => one.key),
        ),
      ]);
      const labelled = Object.fromEntries(
        REPORT_DIMENSIONS.map((dimension) => [
          dimension,
          breakdowns[dimension].map((one) => ({
            ...one,
            label:
              dimension === 'company'
                ? str(companies.get(one.key)?.name)
                : dimension === 'tag'
                  ? str(tagNames.get(one.key)?.name)
                  : dimension === 'owner'
                    ? str(people.get(one.key)?.name)
                    : one.key,
          })),
        ]),
      );
      return c.json({ data: { ...report, breakdowns: labelled } });
    },
  );

  return routes;
}
