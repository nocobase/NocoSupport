import {
  apiErrorResponses,
  apiValidator,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { agentRunResult } from '../../providers/support-agents/service.js';
import {
  AGENT_CAPABILITIES,
  AGENT_RUN_STATUSES,
} from '../../support/agent-runs.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import { byIds, userNames } from '../../support/tickets.js';
import { toDate } from '../../support/ticket-rows.js';
import { PRIORITIES } from '../../support/values.js';
import { Page, PageSize, str, type SupportEnv } from './shared.js';

const AgentRun = z
  .object({
    id: z.string(),
    capability: z.enum(AGENT_CAPABILITIES),
    status: z.enum(AGENT_RUN_STATUSES),
    ticket: z
      .object({ id: z.string(), number: z.number(), title: z.string() })
      .nullable(),
    authorizedBy: z
      .object({ id: z.string(), name: z.string() })
      .nullable()
      .meta({ description: 'Who turned the agents on, on whose word it ran.' }),
    model: z.string().nullable(),
    attempts: z.number().int(),
    failureCode: z.string().nullable().meta({
      description:
        'Why it failed or was skipped; while queued, why the last attempt failed. A code, never a provider’s words.',
    }),
    result: z
      .object({
        tags: z.array(
          z.object({ id: z.string(), name: z.string(), color: z.string() }),
        ),
        priority: z.enum(PRIORITIES),
        reason: z.string(),
      })
      .nullable(),
    createdAt: z.iso.datetime(),
    finishedAt: z.iso.datetime().nullable(),
  })
  .meta({ ref: 'SupportAgentRun' });

/** What the agents have been doing: every run, newest first. */
export function agentRunRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();

  routes.get(
    '/supportAgentRuns',
    authenticate,
    authorization,
    async (c, next) => {
      await c.get('authz').require({
        resource: { type: 'settings', id: AGENT_SETTINGS },
        action: 'read',
      });
      return next();
    },
    describeRoute({
      tags: ['Agent runs'],
      summary: 'List what the agents did',
      operationId: 'listSupportAgentRuns',
      description: `Newest first. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': listResponse(AgentRun),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({
        page: Page,
        pageSize: PageSize,
        status: z.enum(AGENT_RUN_STATUSES).optional(),
      }),
    ),
    async (c) => {
      const { page, pageSize, status } = c.req.valid('query');
      const repository = root().repository('supportAgentRuns');
      // Left out rather than empty, which a repository refuses.
      const where = status ? { filter: { status } } : {};
      const total = await repository.count(where);
      const rows = await repository.findMany({
        ...where,
        sort: (s) => [s.field('createdAt').desc(), s.field('id').desc()],
        limit: pageSize,
        offset: (page - 1) * pageSize,
      });
      const results = new Map(
        rows.map((row) => [str(row.id), agentRunResult(row.result)]),
      );
      const [tickets, people, tags] = await Promise.all([
        byIds(
          root(),
          'tickets',
          ['id', 'number', 'title'],
          rows.map((row) => str(row.ticketId)),
        ),
        userNames(
          root(),
          rows.map((row) => str(row.authorizedById)).filter(Boolean),
        ),
        byIds(
          root(),
          'tags',
          ['id', 'name', 'color'],
          [...results.values()].flatMap(
            (result) => (result?.tagIds as string[] | undefined) ?? [],
          ),
        ),
      ]);
      const resultOf = (id: string) => {
        const result = results.get(id);
        if (!result) return null;
        return {
          tags: ((result.tagIds as string[] | undefined) ?? []).flatMap(
            (tagId) => {
              // A tag deleted since is no longer anything to show.
              const tag = tags.get(tagId);
              return tag
                ? [
                    {
                      id: tagId,
                      name: str(tag.name),
                      color: str(tag.color),
                    },
                  ]
                : [];
            },
          ),
          priority: result.priority as (typeof PRIORITIES)[number],
          reason: str(result.reason),
        };
      };
      return c.json({
        data: rows.map((row) => {
          const id = str(row.id);
          const ticket = tickets.get(str(row.ticketId));
          return {
            id,
            capability: row.capability as (typeof AGENT_CAPABILITIES)[number],
            status: row.status as (typeof AGENT_RUN_STATUSES)[number],
            ticket: ticket
              ? {
                  id: str(ticket.id),
                  number: Number(ticket.number),
                  title: str(ticket.title),
                }
              : null,
            authorizedBy: people.get(str(row.authorizedById)) ?? null,
            model: str(row.model) || null,
            attempts: Number(row.attempts),
            failureCode: str(row.failureCode) || null,
            result: resultOf(id),
            createdAt: toDate(row.createdAt)!.toISOString(),
            finishedAt: toDate(row.finishedAt)?.toISOString() ?? null,
          };
        }),
        meta: { total, page, pageSize },
      });
    },
  );

  return routes;
}
