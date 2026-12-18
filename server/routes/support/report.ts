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
  reportSince,
} from '../../support/report.js';
import { IN_GROUP } from '../../support/agent-runs.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import { parseJson, toDate } from '../../support/ticket-rows.js';
import { companyLogos } from '../../support/files.js';
import { taskExternals, type TaskExternalView } from '../../support/tasks.js';
import { byIds, userNames } from '../../support/tickets.js';
import { str, type SupportEnv } from './shared.js';

/** The issue a task follows, as the insights name it. */
const externalOf = (external: TaskExternalView | undefined) =>
  external
    ? { platform: external.platform, key: external.key, url: external.url }
    : null;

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

/** At most this many issues are listed, and this many of each one's tickets named. */
const MOST_ISSUES = 20;
const MOST_SAMPLE = 5;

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
      const now = new Date();
      // Only what the period can count: tickets still open, whenever they came in, and those that came in or were
      // finished since its earliest possible start; reopenings and tags likewise.
      const since = reportSince(now, Number(days));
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
          'serviceId',
          'ownerId',
          'createdAt',
          'firstRespondedAt',
          'completedAt',
          'slaPolicy',
          'slaBreached',
          'slaDueAt',
          'pausedMinutes',
        ])
        .where('mergedIntoId', 'is', null)
        .where((eb) =>
          eb.or([
            eb('status', '!=', 'done'),
            eb('createdAt', '>=', since),
            eb('completedAt', '>=', since),
          ]),
        )
        .execute();
      // A finished ticket opened again: its status changed from finished, by the customer writing or a colleague. The
      // changes are read here, not matched with LIKE: PostgreSQL refuses LIKE on a JSON column, and writes its text
      // with spaces SQLite's has not.
      const reopens = (
        await root()
          .query.selectFrom('ticketEntries')
          .innerJoin('tickets', 'tickets.id', 'ticketEntries.ticketId')
          .select([
            'ticketEntries.at as at',
            'ticketEntries.changes as changes',
          ])
          .where('ticketEntries.action', '=', 'statusChanged')
          .where('ticketEntries.at', '>=', since)
          .where('tickets.mergedIntoId', 'is', null)
          .execute()
      ).flatMap((entry) =>
        parseJson<readonly { field?: unknown; from?: unknown }[]>(
          entry.changes,
        )?.some((change) => change.field === 'status' && change.from === 'done')
          ? [toDate(entry.at)!]
          : [],
      );
      // Tags are counted for the tickets that came in over the period alone.
      const tagRows = await root()
        .query.selectFrom('ticketTags')
        .innerJoin('tickets', 'tickets.id', 'ticketTags.ticketId')
        .select([
          'ticketTags.ticketId as ticketId',
          'ticketTags.tagId as tagId',
        ])
        .where('tickets.mergedIntoId', 'is', null)
        .where('tickets.createdAt', '>=', since)
        .execute();
      const tagsOf = new Map<string, string[]>();
      for (const row of tagRows) {
        const ticketTags = tagsOf.get(str(row.ticketId));
        if (ticketTags) ticketTags.push(str(row.tagId));
        else tagsOf.set(str(row.ticketId), [str(row.tagId)]);
      }
      const report = buildReport({
        tickets: rows.map((row) => ({
          id: str(row.id),
          number: Number(row.number),
          title: str(row.title),
          status: str(row.status),
          priority: str(row.priority) || null,
          source: str(row.source) || null,
          companyId: str(row.companyId) || null,
          serviceId: str(row.serviceId) || null,
          ownerId: str(row.ownerId) || null,
          createdAt: toDate(row.createdAt)!,
          firstRespondedAt: toDate(row.firstRespondedAt),
          completedAt: toDate(row.completedAt),
          slaPolicy: Boolean(row.slaPolicy),
          slaBreached: Boolean(row.slaBreached),
          slaDueAt: toDate(row.slaDueAt),
          pausedMinutes: Number(row.pausedMinutes ?? 0),
          tagIds: tagsOf.get(str(row.id)) ?? [],
        })),
        now,
        days: Number(days),
        granularity,
        timeZone: timeZoneOf(timeZone) ?? 'UTC',
        reopens,
      });
      // Each company, tag and owner by its name; a channel and a priority are named by the page, in its language.
      const { breakdowns } = report;
      const [companies, services, tagNames, people] = await Promise.all([
        byIds(
          root(),
          'companies',
          ['id', 'name', 'shortName', 'logoFileId'],
          breakdowns.company.map((one) => one.key),
        ),
        byIds(
          root(),
          'services',
          ['id', 'name'],
          breakdowns.service.map((one) => one.key),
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
      const logos = await companyLogos(root(), [...companies.values()]);
      const labelled = Object.fromEntries(
        REPORT_DIMENSIONS.map((dimension) => [
          dimension,
          breakdowns[dimension].map((one) => ({
            ...one,
            label:
              dimension === 'company'
                ? str(companies.get(one.key)?.name)
                : dimension === 'service'
                  ? str(services.get(one.key)?.name)
                  : dimension === 'tag'
                    ? str(tagNames.get(one.key)?.name)
                    : dimension === 'owner'
                      ? str(people.get(one.key)?.name)
                      : one.key,
            ...(dimension === 'company' && companies.has(one.key)
              ? {
                  shortName: str(companies.get(one.key)?.shortName) || null,
                  logo: logos.get(one.key) ?? null,
                }
              : {}),
          })),
        ]),
      );
      return c.json({ data: { ...report, breakdowns: labelled } });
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
      const tickets = new Map(
        (
          await root()
            .query.selectFrom('tickets')
            .select([
              'id',
              'number',
              'title',
              'status',
              'companyId',
              'createdAt',
            ])
            .where('mergedIntoId', 'is', null)
            .execute()
        ).map((row) => [str(row.id), row]),
      );
      const [links, tasks, groups, places] = await Promise.all([
        root()
          .query.selectFrom('ticketTaskLinks')
          .select(['ticketId', 'taskId'])
          .execute(),
        root()
          .query.selectFrom('tasks')
          .select(['id', 'number', 'title', 'status', 'source'])
          .execute(),
        root()
          .query.selectFrom('supportAgentGroups')
          .select(['id', 'theme'])
          .execute(),
        root()
          .query.selectFrom('supportAgentSuggestions')
          .select(['value', 'ticketId'])
          .where('action', '=', 'linkTask')
          .where('status', 'in', [...IN_GROUP])
          .execute(),
      ]);
      const ticketsOf = (pairs: { owner: string; ticket: string }[]) => {
        const by = new Map<string, Set<string>>();
        for (const { owner, ticket } of pairs)
          if (tickets.has(ticket))
            by.set(owner, (by.get(owner) ?? new Set()).add(ticket));
        return by;
      };
      const ofTask = ticketsOf(
        links.map((row) => ({
          owner: str(row.taskId),
          ticket: str(row.ticketId),
        })),
      );
      const ofGroup = ticketsOf(
        places.map((row) => ({
          owner: str(row.value),
          ticket: str(row.ticketId),
        })),
      );
      // How an issue's tickets stand: the newest named first.
      const figures = (ids: Set<string> | undefined) => {
        const rows = [...(ids ?? [])]
          .map((id) => tickets.get(id)!)
          .sort(
            (a, b) =>
              (toDate(b.createdAt)?.getTime() ?? 0) -
              (toDate(a.createdAt)?.getTime() ?? 0),
          );
        return {
          recent: rows.filter(
            (row) => (toDate(row.createdAt)?.getTime() ?? 0) >= since,
          ).length,
          open: rows.filter((row) => row.status !== 'done').length,
          tickets: rows.length,
          companies: new Set(
            rows.map((row) => str(row.companyId)).filter(Boolean),
          ).size,
          sample: rows.slice(0, MOST_SAMPLE).map((row) => ({
            id: str(row.id),
            number: Number(row.number),
            title: str(row.title),
          })),
        };
      };
      const externals = await taskExternals(
        root(),
        tasks
          .filter((task) => task.source === 'external')
          .map((task) => str(task.id)),
      );
      const issues = [
        ...tasks.map((task) => ({
          kind: 'task' as const,
          id: str(task.id),
          title: str(task.title),
          number: Number(task.number),
          status: str(task.status) || null,
          external: externalOf(externals.get(str(task.id))),
          ...figures(ofTask.get(str(task.id))),
        })),
        ...groups.map((group) => ({
          kind: 'group' as const,
          id: str(group.id),
          title: str(group.theme),
          number: null,
          status: null,
          external: null,
          ...figures(ofGroup.get(str(group.id))),
        })),
      ]
        // A problem the period's tickets report; one ticket alone is no pattern.
        .filter((issue) => issue.recent > 0 && issue.tickets > 1)
        .sort(
          (a, b) =>
            b.recent - a.recent || b.open - a.open || b.tickets - a.tickets,
        )
        .slice(0, MOST_ISSUES);
      return c.json({ data: issues });
    },
  );

  return routes;
}
