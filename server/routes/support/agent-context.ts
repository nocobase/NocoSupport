import { apiErrorResponse } from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import type { SupportAgentService } from '../../providers/support-agents/service.js';
import { SUGGESTION_STATUSES } from '../../support/agent-runs.js';
import { AGENT_SETTINGS, TICKETS_RESOURCE } from '../../support/resources.js';
import { PRIORITIES } from '../../support/values.js';
import { requireAction, type SupportEnv } from './shared.js';
import { ticketNotFound, ticketPolicy } from './ticket-access.js';
export const tags = ['Agents'];
/** A ticket's place in a group while it stands (`IN_GROUP` in `agent-runs.ts`). */
export const IN_GROUP = ['pending', 'accepted'] as const;
export const Id = z.string().min(1).max(36);

export const TagView = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
});
export const Citation = z.object({
  docId: z.string(),
  title: z.string(),
  version: z.number().int(),
  scope: z.string(),
  /** The page an external document was read from. */
  url: z.string().optional(),
});
/** A triage as the ticket's timeline tells it: what was proposed, why, and what became of each proposal. */
export const Triage = z.object({
  runId: z.string(),
  trigger: z.string().nullable().optional(),
  authorizedBy: z
    .object({ id: z.string(), name: z.string() })
    .nullable()
    .optional(),
  at: z.string().meta({ description: 'When it finished.' }),
  sourceEntryId: z.string().nullable(),
  applied: z.boolean().meta({
    description:
      'It set the tags and priority itself: the timeline holds those changes as the agent’s entries.',
  }),
  priority: z.enum(PRIORITIES).nullable().meta({
    description: 'The priority it judged, whether or not that was proposed.',
  }),
  reason: z.string(),
  suggestions: z
    .array(
      z.object({
        id: z.string(),
        action: z.enum(['addTag', 'setPriority']),
        value: z.string(),
        tag: TagView.nullable(),
        status: z.enum(SUGGESTION_STATUSES),
        decidedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
        decidedAt: z.string().nullable(),
      }),
    )
    .meta({
      description:
        'What it proposed; none when the ticket already had what it judged, or a person had turned it down.',
    }),
});

export const TicketParams = z.object({ ticketId: Id });
export const NotFound: ReturnType<typeof apiErrorResponse> = apiErrorResponse(
  404,
  'The ticket does not exist (`TICKET_NOT_FOUND`).',
);

/** `?again=true`: write the summary again though it is up to date. */
export const SummaryAgain = z.object({ again: z.enum(['true']).optional() });
/** The ticket a staff member may see, or not found: its existence is no more theirs to learn than its content. */
export const viewable = async (
  root: () => ReturnType<DatabaseManager['connection']>,
  c: Context<SupportEnv>,
  ticketId: string,
) => {
  const policy = await ticketPolicy(c.get('authz'), 'view');
  const row = policy
    ? await root()
        .repository('tickets')
        .withPolicy(policy)
        .findOne({ filter: { id: ticketId } })
    : null;
  if (!row) throw ticketNotFound(ticketId);
  return row;
};
export const viewTickets = requireAction(
  { resource: TICKETS_RESOURCE, action: 'view' },
  ['tickets'],
);
export const readAgents: MiddlewareHandler<SupportEnv> = async (c, next) => {
  await c.get('authz').require({
    resource: { type: 'settings', id: AGENT_SETTINGS },
    action: 'read',
  });
  return next();
};

export const handleTickets = requireAction(
  { resource: TICKETS_RESOURCE, action: 'handle' },
  ['tickets'],
);

export interface AgentContext {
  routes: Hono<SupportEnv>;
  database: DatabaseManager;
  root: () => ReturnType<DatabaseManager['connection']>;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  service: () => SupportAgentService;
}
