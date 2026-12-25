import {
  ApiError,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import { type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  type GapAdvice,
  GapAdviceSchema,
} from '../../providers/support-agents/gap-advice.js';
import { GapAdviceFailed } from '../../providers/support-agents/service.js';
import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import { byIds, userNames } from '../../support/records.js';
import { parseJson, toDate } from '../../support/ticket-rows.js';
import { type AgentContext, Id, tags } from './agent-context.js';
import {
  CountOnly,
  Page,
  PageSize,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
  userIdOf,
} from './shared.js';
import { denied, ticketPolicy } from './ticket-access.js';
export function registerKnowledge({
  routes,
  root,
  authenticate,
  authorization,
  service,
}: AgentContext) {
  const KnowledgeGap = z
    .object({
      id: z.string(),
      question: z.string(),
      status: z.enum(['open', 'resolved']),
      ticket: z
        .object({ id: z.string(), number: z.number(), title: z.string() })
        .nullable(),
      ticketHidden: z.boolean().meta({
        description:
          'Whether it came from a ticket the caller may not view: `ticket` and `advice`, which is written from the ticket, are then null, and no advice can be asked for.',
      }),
      createdAt: z.iso.datetime(),
      advice: GapAdviceSchema.nullable(),
      advisedAt: z.iso.datetime().nullable(),
      resolvedAt: z.iso.datetime().nullable(),
      resolvedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
    })
    .meta({ ref: 'SupportKnowledgeGap' });
  // A gap as the list and its drawer show it, with the advice kept on it when someone has asked for one.
  const gapOf = (
    row: Record<string, unknown>,
    ticket: Record<string, unknown> | undefined,
    people: ReadonlyMap<string, { id: string; name: string }>,
    visible: ReadonlySet<string>,
  ) => {
    const ticketHidden = ticket !== undefined && !visible.has(str(ticket.id));
    return {
      id: str(row.id),
      question: str(row.question),
      status: str(row.status) === 'resolved' ? 'resolved' : 'open',
      ticket:
        ticket && !ticketHidden
          ? {
              id: str(ticket.id),
              number: Number(ticket.number),
              title: str(ticket.title),
            }
          : null,
      ticketHidden,
      createdAt: toDate(row.createdAt)!.toISOString(),
      advice: ticketHidden ? null : (parseJson<GapAdvice>(row.advice) ?? null),
      advisedAt: ticketHidden
        ? null
        : (toDate(row.advisedAt)?.toISOString() ?? null),
      resolvedAt: toDate(row.resolvedAt)?.toISOString() ?? null,
      resolvedBy: row.resolvedById
        ? (people.get(str(row.resolvedById)) ?? null)
        : null,
    };
  };
  /** Which of these tickets the caller may view (`support.tickets` `view`): the knowledge base's grants say nothing of it. */
  const visibleTickets = async (
    authz: AuthorizationContext,
    ids: readonly string[],
  ): Promise<ReadonlySet<string>> => {
    const policy = ids.length ? await ticketPolicy(authz, 'view') : undefined;
    if (!policy) return new Set();
    const rows = await root()
      .repository('tickets')
      .withPolicy(policy)
      .findMany({ filter: (f) => f.string('id').in([...ids]) });
    return new Set(rows.map((row) => str(row.id)));
  };
  const knowledgeCan =
    (level: 'read' | 'edit'): MiddlewareHandler<SupportEnv> =>
    async (c, next) => {
      await c.get('authz').require({
        resource: { type: 'kb', id: 'kb.knowledge' },
        action: `${level}.all`,
      });
      return next();
    };

  routes.get(
    '/supportKnowledgeGaps',
    authenticate,
    authorization,
    knowledgeCan('read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List what the knowledge base could not answer',
      operationId: 'listSupportKnowledgeGaps',
      description:
        'The open ones newest first, or with `status=resolved` the resolved ones, latest resolved first, each saying who resolved it and when. `meta.counts` gives how many there are of each. Requires `kb.knowledge` `read.all`.',
      responses: {
        '200': listResponse(
          KnowledgeGap,
          z.object({
            total: z.number().int(),
            page: z.number().int(),
            pageSize: z.number().int(),
            counts: z.object({
              open: z.number().int(),
              resolved: z.number().int(),
            }),
          }),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({
        page: Page,
        pageSize: PageSize,
        countOnly: CountOnly,
        status: z.enum(['open', 'resolved']).default('open'),
      }),
    ),
    async (c) => {
      const { page, pageSize, countOnly, status } = c.req.valid('query');
      const repository = root().repository('supportKnowledgeGaps');
      const filter = { status };
      const [open, resolved] = await Promise.all([
        repository.count({ filter: { status: 'open' } }),
        repository.count({ filter: { status: 'resolved' } }),
      ]);
      const total = status === 'resolved' ? resolved : open;
      if (countOnly === 'true')
        return c.json({
          data: [],
          meta: { total, page, pageSize, counts: { open, resolved } },
        });
      const rows = await repository.findMany({
        filter,
        sort: (s) =>
          status === 'resolved'
            ? [s.field('resolvedAt').desc(), s.field('id').desc()]
            : [s.field('createdAt').desc(), s.field('id').desc()],
        limit: pageSize,
        offset: (page - 1) * pageSize,
      });
      const [tickets, people] = await Promise.all([
        byIds(
          root(),
          'tickets',
          ['id', 'number', 'title'],
          rows.map((row) => str(row.ticketId)),
        ),
        userNames(
          root(),
          rows.map((row) => str(row.resolvedById)).filter(Boolean),
        ),
      ]);
      const visible = await visibleTickets(c.get('authz'), [...tickets.keys()]);
      return c.json({
        data: rows.map((row) =>
          gapOf(row, tickets.get(str(row.ticketId)), people, visible),
        ),
        meta: { total, page, pageSize, counts: { open, resolved } },
      });
    },
  );

  const readGap = async (gapId: string, authz: AuthorizationContext) => {
    const row = await root()
      .repository('supportKnowledgeGaps')
      .findOne({ filter: { id: gapId } });
    if (!row)
      throw new ApiError({
        status: 'NOT_FOUND',
        reason: 'KNOWLEDGE_GAP_NOT_FOUND',
        domain: SUPPORT_DOMAIN,
        message: 'There is no such knowledge gap.',
      });
    const [tickets, people] = await Promise.all([
      byIds(root(), 'tickets', ['id', 'number', 'title'], [str(row.ticketId)]),
      userNames(root(), [row.resolvedById]),
    ]);
    const visible = await visibleTickets(authz, [...tickets.keys()]);
    return gapOf(row, tickets.get(str(row.ticketId)), people, visible);
  };

  routes.get(
    '/supportKnowledgeGaps/:gapId',
    authenticate,
    authorization,
    knowledgeCan('read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Read a knowledge gap',
      operationId: 'getSupportKnowledgeGap',
      description:
        'With the advice on filling it, when someone has asked for one. Requires `kb.knowledge` `read.all`.',
      responses: {
        '200': dataResponse(KnowledgeGap),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', z.object({ gapId: Id })),
    async (c) =>
      c.json({
        data: await readGap(c.req.valid('param').gapId, c.get('authz')),
      }),
  );

  routes.post(
    '/supportKnowledgeGaps/:gapId/advice',
    authenticate,
    authorization,
    knowledgeCan('edit'),
    describeRoute({
      tags,
      summary: 'Ask where a knowledge gap belongs and what to write',
      operationId: 'adviseSupportKnowledgeGap',
      description:
        'Searches the knowledge base as the caller, asks the model once to choose an article, an external page or a new article, and keeps the advice on the gap, replacing any earlier one. Text to paste is given only when the ticket establishes the answer. Requires `kb.knowledge` `edit.all` and `support.tickets` `view` of the ticket it came from (`TICKET_VIEW_DENIED`); the agents must be on with a model chosen and gap advice switched on (`FAILED_PRECONDITION`, `AGENT_OFF`, `AGENT_MODEL_REQUIRED` or `AGENT_GAP_ADVICE_OFF`). A gap already filled is `FAILED_PRECONDITION` `KNOWLEDGE_GAP_RESOLVED`.',
      responses: {
        '200': dataResponse(KnowledgeGap),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', z.object({ gapId: Id })),
    async (c) => {
      const { gapId } = c.req.valid('param');
      const gap = await readGap(gapId, c.get('authz'));
      if (gap.ticketHidden)
        throw denied(
          'TICKET_VIEW_DENIED',
          'The advice is written from a ticket you may not view.',
        );
      if (gap.status !== 'open')
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'KNOWLEDGE_GAP_RESOLVED',
          domain: SUPPORT_DOMAIN,
          message: 'This knowledge gap is already filled.',
        });
      try {
        await service().adviseGap({ gapId, authorizedById: userIdOf(c) });
      } catch (error) {
        if (!(error instanceof GapAdviceFailed)) throw error;
        if (error.code === 'switchedOff')
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason: 'AGENT_GAP_ADVICE_OFF',
            domain: SUPPORT_DOMAIN,
            message: 'Knowledge gap advice is turned off.',
          });
        if (error.code === 'agentDisabled' || error.code === 'config')
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason:
              error.code === 'config' ? 'AGENT_MODEL_REQUIRED' : 'AGENT_OFF',
            domain: SUPPORT_DOMAIN,
            message: 'The agents are not available.',
          });
        throw new ApiError({
          status: 'UNAVAILABLE',
          reason: 'GAP_ADVICE_FAILED',
          domain: SUPPORT_DOMAIN,
          message: 'No advice could be had; asking again may do.',
        });
      }
      return c.json({ data: await readGap(gapId, c.get('authz')) });
    },
  );

  routes.post(
    '/supportKnowledgeGaps/:gapId/resolve',
    authenticate,
    authorization,
    knowledgeCan('edit'),
    describeRoute({
      tags,
      summary: 'Mark a knowledge gap filled',
      operationId: 'resolveSupportKnowledgeGap',
      description: 'Requires `kb.knowledge` `edit.all`.',
      responses: {
        '200': dataResponse(z.object({ resolved: z.boolean() })),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', z.object({ gapId: Id })),
    async (c) => {
      const { updatedCount } = await root()
        .query.updateTable('supportKnowledgeGaps')
        .set({
          status: 'resolved',
          resolvedById: userIdOf(c),
          resolvedAt: new Date(),
        })
        .where('id', '=', c.req.valid('param').gapId)
        .where('status', '=', 'open')
        .execute();
      return c.json({ data: { resolved: updatedCount === 1 } });
    },
  );

  routes.post(
    '/supportKnowledgeGaps/:gapId/reopen',
    authenticate,
    authorization,
    knowledgeCan('edit'),
    describeRoute({
      tags,
      summary: 'Put a resolved knowledge gap back among the open ones',
      operationId: 'reopenSupportKnowledgeGap',
      description:
        'For a gap marked filled by mistake, or whose answer turned out not to be enough. It is open again with its advice, and no longer says who resolved it. Answers whether it was resolved and now is not. Requires `kb.knowledge` `edit.all`.',
      responses: {
        '200': dataResponse(z.object({ reopened: z.boolean() })),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', z.object({ gapId: Id })),
    async (c) => {
      const { updatedCount } = await root()
        .query.updateTable('supportKnowledgeGaps')
        .set({ status: 'open', resolvedById: null, resolvedAt: null })
        .where('id', '=', c.req.valid('param').gapId)
        .where('status', '=', 'resolved')
        .execute();
      return c.json({ data: { reopened: updatedCount === 1 } });
    },
  );
}
