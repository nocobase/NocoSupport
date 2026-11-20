import type { OnlineAgentService } from '@nocobase/app-plugin-agents/server/online-agent';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

import {
  ASSISTANT_SCOPE,
  ASSISTANT_SKILLS,
  ASSISTANT_SOURCE,
} from '../../providers/support-agents/assistant.js';
import {
  AssistantDraft,
  draftOf,
} from '../../providers/support-agents/assistant-drafts.js';
import { parseJson } from '../../support/ticket-rows.js';
import { answerText } from '../../support/assistant-answer.js';
import { TICKETS_RESOURCE } from '../../support/resources.js';
import { readSetting } from '../../support/settings.js';
import {
  requireAction,
  str,
  SUPPORT_DOMAIN,
  userIdOf,
  type SupportEnv,
} from './shared.js';
import { ticketNotFound, viewableTicket } from './ticket-access.js';

// A colleague's conversation with the assistant on a ticket. Each person has their own, which only they can read. What is
// said here stays here until the assistant is asked to write a note or a tag, under that person's own permissions.

const tags = ['Agents'];
const Params = z.object({ ticketId: z.string().min(1).max(36) });
const NotFound = apiErrorResponse(
  404,
  'The ticket does not exist (`TICKET_NOT_FOUND`).',
);

const View = z
  .object({
    enabled: z.boolean().meta({ description: 'Whether the agents are on.' }),
    running: z.boolean(),
    messages: z.array(
      z.object({
        id: z.string(),
        executionId: z.string().nullable(),
        role: z.enum(['user', 'assistant']),
        text: z.string(),
        tools: z.array(z.object({ name: z.string(), done: z.boolean() })),
        failed: z.boolean().meta({
          description:
            'It stopped before finishing, so this answer is cut short.',
        }),
        drafts: z.array(AssistantDraft).meta({
          description:
            'Tasks or issues it drafted in a finished answer, to open in the New task dialog. Nothing is created until that dialog is submitted.',
        }),
      }),
    ),
  })
  .meta({ ref: 'SupportTicketAssistant' });

interface HistoryPart {
  readonly type: string;
  readonly text?: string;
  readonly state?: string;
  readonly toolName?: string;
  readonly output?: unknown;
  readonly data?: { readonly type?: string };
}
interface HistoryMessage {
  readonly id: string;
  readonly role: string;
  readonly parts: readonly HistoryPart[];
  readonly metadata?: { readonly executionId?: string };
}

/**
 * What the page shows of a conversation: the words, and which tools were used, never what they read; and the drafts it
 * made, from the draft tool's checked result alone, once the answer holding them has finished without failing.
 */
function messagesOf(history: readonly HistoryMessage[], running: boolean) {
  const last = history.at(-1)?.id;
  return history.flatMap((message) => {
    if (message.role !== 'user' && message.role !== 'assistant') return [];
    // A question is all its words; an answer is its last block of text, without what the model said as it worked.
    const text =
      message.role === 'assistant'
        ? answerText(message.parts)
        : message.parts
            .filter((part) => part.type === 'text')
            .map((part) => part.text ?? '')
            .join('')
            .trim();
    const tools = message.parts
      .filter(
        (part) => part.type.startsWith('tool-') || part.type === 'dynamic-tool',
      )
      .map((part) => ({
        name: part.toolName ?? part.type.replace(/^tool-/u, ''),
        done: part.state === 'output-available',
      }));
    // The plugin marks an answer that did not finish with a notice, and it may hold nothing else to show.
    const failed = message.parts.some(
      (part) => part.type === 'data-notice' && part.data?.type === 'failed',
    );
    if (!text && !tools.length && !failed) return [];
    // Only an answer that finished offers its drafts: one cut off after its tool shows the notice and nothing to open.
    const drafts =
      message.role === 'assistant' &&
      !failed &&
      !(running && message.id === last)
        ? message.parts.flatMap((part) => draftOf(part) ?? [])
        : [];
    return [
      {
        id: message.id,
        executionId: message.metadata?.executionId ?? null,
        role: message.role,
        text,
        tools,
        failed,
        drafts,
      },
    ];
  });
}

export function ticketAssistantRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
  online: () => OnlineAgentService,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();
  const viewTickets = requireAction(
    { resource: TICKETS_RESOURCE, action: 'view' },
    ['tickets'],
  );

  // The ticket is the server's to say, here and in every tool: the model is never asked which one.
  const actor = (
    c: Context<SupportEnv>,
    ticketId: string,
    turn: { runId?: string; skill?: string } = {},
  ) => {
    const userId = userIdOf(c);
    return {
      user: { id: userId },
      authorization: c.get('authz'),
      credentials: { issuer: 'nocosupport', userId },
      business: { ticketId, ...turn },
    };
  };
  /** A run on this ticket the asker may follow up on: the same rule as opening its process. */
  const requireRun = async (ticketId: string, runId: string) => {
    const run = await root()
      .query.selectFrom('supportAgentRuns')
      .select(['ticketId', 'capability', 'result'])
      .where('id', '=', runId)
      .executeTakeFirst();
    const result = parseJson<Record<string, unknown>>(run?.result) ?? null;
    if (
      !run ||
      run.ticketId !== ticketId ||
      result?.mode === 'test' ||
      (run.capability === 'reply' && !result)
    )
      throw new ApiError({
        status: 'NOT_FOUND',
        reason: 'AGENT_RUN_NOT_FOUND',
        domain: SUPPORT_DOMAIN,
        message: `Agent run ${runId} was not found on this ticket.`,
      });
  };
  const sessionOf = async (ticketId: string, userId: string) => {
    const row = await root()
      .query.selectFrom('supportAssistantSessions')
      .select('sessionId')
      .where('ticketId', '=', ticketId)
      .where('userId', '=', userId)
      .executeTakeFirst();
    return row ? str(row.sessionId) : null;
  };
  const requireTicket = async (c: Context<SupportEnv>, ticketId: string) => {
    if (!(await viewableTicket(database, c.get('authz'), ticketId)))
      throw ticketNotFound(ticketId);
  };
  const view = async (c: Context<SupportEnv>, ticketId: string) => {
    const { values } = await readSetting(root(), 'agent');
    const sessionId = await sessionOf(ticketId, userIdOf(c));
    if (!sessionId)
      return { enabled: values.enabled, running: false, messages: [] };
    const chat = await online().realtime(actor(c, ticketId), { sessionId });
    const [history, status] = await Promise.all([
      chat.history(),
      chat.status(),
    ]);
    return {
      enabled: values.enabled,
      running: status === 'running',
      messages: messagesOf(
        history as readonly HistoryMessage[],
        status === 'running',
      ),
    };
  };

  routes.get(
    '/tickets/:ticketId/assistant',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      tags,
      summary: 'Read your conversation with the assistant on a ticket',
      operationId: 'getTicketAssistant',
      description:
        'Requires `support.tickets` `view` on this ticket. Only your own conversation.',
      responses: {
        '200': dataResponse(View),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', Params),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      await requireTicket(c, ticketId);
      return c.json({ data: await view(c, ticketId) });
    },
  );

  routes.post(
    '/tickets/:ticketId/assistant/messages',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      tags,
      summary: 'Ask the assistant something about a ticket',
      operationId: 'askTicketAssistant',
      description:
        'Requires `support.tickets` `view` on this ticket; writing a note or a tag also takes `handle`, and drafting a task or an issue `handle` and `support.tasks` `create`. It answers in the background: read it from `GET …/assistant`.',
      responses: {
        '200': dataResponse(View),
        ...apiErrorResponses,
        '400': apiErrorResponse(400, 'The agents are off (`AGENT_OFF`).'),
        '404': apiErrorResponse(
          404,
          'The ticket (`TICKET_NOT_FOUND`), or the run followed up on (`AGENT_RUN_NOT_FOUND`), does not exist.',
        ),
        '409': apiErrorResponse(
          409,
          'It is still answering (`ASSISTANT_BUSY`).',
        ),
      },
    }),
    apiValidator('param', Params),
    apiValidator(
      'json',
      z.strictObject({
        text: z.string().trim().min(1).max(4000),
        runId: z.string().min(1).max(36).optional().meta({
          description:
            'An earlier agent output on this ticket the question follows up on; its conclusion joins this one question.',
        }),
        skill: z.enum(ASSISTANT_SKILLS).optional().meta({
          description:
            'A method to follow for this one question, chosen as `/name`.',
        }),
      }),
    ),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { text, runId, skill } = c.req.valid('json');
      await requireTicket(c, ticketId);
      if (runId) await requireRun(ticketId, runId);
      const { values } = await readSetting(root(), 'agent');
      if (!values.enabled)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'AGENT_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'The agents are off.',
        });
      const userId = userIdOf(c);
      const known = await sessionOf(ticketId, userId);
      const chat = await online().realtime(
        actor(c, ticketId, {
          ...(runId ? { runId } : {}),
          ...(skill ? { skill } : {}),
        }),
        known
          ? { sessionId: known }
          : {
              scope: [ASSISTANT_SCOPE],
              source: ASSISTANT_SOURCE,
              showInChatList: false,
            },
      );
      if ((await chat.status()) === 'running')
        throw new ApiError({
          status: 'ABORTED',
          reason: 'ASSISTANT_BUSY',
          domain: SUPPORT_DOMAIN,
          message: 'It is still answering.',
        });
      if (!known)
        await root()
          .query.insertInto('supportAssistantSessions')
          .values({
            id: randomUUID(),
            ticketId,
            userId,
            sessionId: chat.sessionId,
            createdAt: new Date(),
          })
          .execute();
      await chat.send([{ role: 'user', content: text }], {
        overrides: { scope: [ASSISTANT_SCOPE] },
      });
      return c.json({ data: await view(c, ticketId) });
    },
  );

  routes.post(
    '/tickets/:ticketId/assistant/stop',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      tags,
      summary: 'Stop the assistant answering',
      operationId: 'stopTicketAssistant',
      description: 'Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': dataResponse(View),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', Params),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      await requireTicket(c, ticketId);
      const sessionId = await sessionOf(ticketId, userIdOf(c));
      if (sessionId)
        await (
          await online().realtime(actor(c, ticketId), { sessionId })
        ).abort();
      return c.json({ data: await view(c, ticketId) });
    },
  );

  return routes;
}
