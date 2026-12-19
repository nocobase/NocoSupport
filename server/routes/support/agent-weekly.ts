import {
  apiErrorResponses,
  apiValidator,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import { z } from 'zod';

import { companyLogos } from '../../support/files.js';
import { byIds } from '../../support/records.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import { parseJson, toDate } from '../../support/ticket-rows.js';
import { type AgentContext, readAgents, tags } from './agent-context.js';
import { Page, PageSize, str } from './shared.js';
export function registerWeekly({
  routes,
  root,
  authenticate,
  authorization,
}: AgentContext) {
  const WeekInsight = z
    .object({
      id: z.string(),
      periodStart: z.iso.datetime(),
      periodEnd: z.iso.datetime(),
      tickets: z.number().int(),
      previousTickets: z.number().int().meta({
        description: 'How many came in the week before, to compare with.',
      }),
      themes: z.array(
        z.object({
          theme: z.string(),
          note: z.string(),
          tickets: z
            .array(
              z.object({
                id: z.string(),
                number: z.number(),
                title: z.string(),
              }),
            )
            .meta({ description: 'Those that still exist.' }),
        }),
      ),
      spikes: z.array(
        z.object({
          company: z
            .object({
              id: z.string(),
              name: z.string(),
              shortName: z.string().nullable(),
              logo: z
                .object({
                  fileId: z.string(),
                  mimeType: z.string(),
                  contentUrl: z.string(),
                  updatedAt: z.string(),
                })
                .nullable(),
            })
            .nullable(),
          tickets: z.number().int(),
          usual: z.number().meta({
            description: 'The company’s average week over the four before.',
          }),
        }),
      ),
      createdAt: z.iso.datetime(),
    })
    .meta({ ref: 'SupportWeekInsight' });

  routes.get(
    '/supportInsights',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List the weekly summaries of tickets',
      operationId: 'listSupportInsights',
      description: `Newest first: each week's count against the week before, the themes its tickets ran to, and the companies whose tickets jumped, whose owners were told. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': listResponse(WeekInsight),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', z.object({ page: Page, pageSize: PageSize })),
    async (c) => {
      const { page, pageSize } = c.req.valid('query');
      const [{ total }] = await root()
        .query.selectFrom('supportInsights')
        .select((eb) => [eb.fn.countAll<number>().as('total')])
        .execute();
      const rows = await root()
        .query.selectFrom('supportInsights')
        .selectAll()
        .orderBy('periodEnd', 'desc')
        .orderBy('id', 'desc')
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .execute();
      const parsed = rows.map((row) => ({
        row,
        themes:
          parseJson<{ theme: string; note: string; ticketIds: string[] }[]>(
            row.themes,
          ) ?? [],
        spikes:
          parseJson<{ companyId: string; tickets: number; usual: number }[]>(
            row.spikes,
          ) ?? [],
      }));
      const [tickets, companies] = await Promise.all([
        byIds(
          root(),
          'tickets',
          ['id', 'number', 'title'],
          parsed.flatMap((item) =>
            item.themes.flatMap((theme) => theme.ticketIds),
          ),
        ),
        byIds(
          root(),
          'companies',
          ['id', 'name', 'shortName', 'logoFileId'],
          parsed.flatMap((item) => item.spikes.map((spike) => spike.companyId)),
        ),
      ]);
      // Each company by its mark and its short name, as a ticket's row shows it.
      const logos = await companyLogos(root(), [...companies.values()]);
      return c.json({
        data: parsed.map(({ row, themes, spikes }) => ({
          id: str(row.id),
          periodStart: toDate(row.periodStart)!.toISOString(),
          periodEnd: toDate(row.periodEnd)!.toISOString(),
          tickets: Number(row.tickets),
          previousTickets: Number(row.previousTickets),
          themes: themes.map((theme) => ({
            theme: theme.theme,
            note: theme.note,
            tickets: theme.ticketIds.flatMap((id) => {
              const ticket = tickets.get(id);
              return ticket
                ? [
                    {
                      id: str(ticket.id),
                      number: Number(ticket.number),
                      title: str(ticket.title),
                    },
                  ]
                : [];
            }),
          })),
          spikes: spikes.map((spike) => {
            const company = companies.get(spike.companyId);
            return {
              company: company
                ? {
                    id: str(company.id),
                    name: str(company.name),
                    shortName: str(company.shortName) || null,
                    logo: logos.get(str(company.id)) ?? null,
                  }
                : null,
              tickets: spike.tickets,
              usual: spike.usual,
            };
          }),
          createdAt: toDate(row.createdAt)!.toISOString(),
        })),
        meta: { total: Number(total), page, pageSize },
      });
    },
  );
}
