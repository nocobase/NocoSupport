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
import { parseJson, toDate } from '../../support/ticket-rows.js';
import { answerText } from '../../support/assistant-answer.js';
import { TICKETS_RESOURCE } from '../../support/resources.js';
import { agentWorking, readSetting } from '../../support/settings.js';
import {
  requireAction,
  str,
  SUPPORT_DOMAIN,
  userIdOf,
  type SupportEnv,
} from './shared.js';
import { ticketNotFound, viewableTicket } from './ticket-access.js';

// A colleague's conversations with the assistant on a ticket. Each person has their own, which only they can read, and may
// have several, switching between them: each is named by its first question, and the one used last opens first. What is
// said here stays here until the assistant is asked to write a note or a tag, under that person's own permissions.

const tags = ['Agents'];
const Params = z.object({ ticketId: z.string().min(1).max(36) });
const NotFound = apiErrorResponse(
  404,
  'The ticket does not exist (`TICKET_NOT_FOUND`).',
);

const Conversation = z.object({
  id: z.string(),
  title: z.string().meta({ description: 'Its first question.' }),
  lastUsedAt: z
    .string()
    .meta({ description: 'When it was last asked something.' }),
});
/** `?conversation=`: one of the asker's conversations on the ticket, or `new` for none yet; the one used last without. */
const ConversationQuery = z.object({
  conversation: z.string().min(1).max(36).optional(),
});
const NEW_CONVERSATION = 'new';
const TITLE_CHARACTERS = 200;

const View = z
  .object({
    enabled: z.boolean().meta({
      description:
        'Whether the assistant may be asked: the agents are on and the assistant is.',
    }),
    conversationId: z.string().nullable().meta({
      description:
        'The conversation shown; null for a new one, which its first question starts.',
    }),
    conversations: z.array(Conversation).meta({
      description:
        "All of the asker's conversations on the ticket, the one used last first.",
    }),
    running: z.boolean(),
    messages: z.array(
      z.object({
        id: z.string(),
        executionId: z.string().nullable(),
        at: z.string().nullable().meta({ description: 'When it was said.' }),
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
  readonly metadata?: {
    readonly executionId?: string;
    readonly createdAt?: string;
  };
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
        at: message.metadata?.createdAt ?? null,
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
  const conversationsOf = async (ticketId: string, userId: string) => {
    const rows = await root()
      .query.selectFrom('supportAssistantSessions')
      .select(['id', 'sessionId', 'title', 'lastUsedAt', 'createdAt'])
      .where('ticketId', '=', ticketId)
      .where('userId', '=', userId)
      .execute();
    return rows
      .map((row) => ({
        id: str(row.id),
        sessionId: str(row.sessionId),
        title: str(row.title),
        lastUsedAt: (
          toDate(row.lastUsedAt) ??
          toDate(row.createdAt) ??
          new Date(0)
        ).toISOString(),
      }))
      .sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt));
  };
  /** The conversation asked for, the one used last without, or none for a new one (`new`, or none yet). */
  const conversationOf = async (
    ticketId: string,
    userId: string,
    requested?: string,
  ) => {
    const all = await conversationsOf(ticketId, userId);
    if (requested === NEW_CONVERSATION) return { all, current: null };
    if (!requested) return { all, current: all[0] ?? null };
    const current = all.find((item) => item.id === requested);
    if (!current)
      throw new ApiError({
        status: 'NOT_FOUND',
        reason: 'ASSISTANT_CONVERSATION_NOT_FOUND',
        domain: SUPPORT_DOMAIN,
        message: `Conversation ${requested} was not found on this ticket.`,
      });
    return { all, current };
  };
  const requireTicket = async (c: Context<SupportEnv>, ticketId: string) => {
    if (!(await viewableTicket(database, c.get('authz'), ticketId)))
      throw ticketNotFound(ticketId);
  };
  const view = async (
    c: Context<SupportEnv>,
    ticketId: string,
    requested?: string,
  ) => {
    const { values } = await readSetting(root(), 'agent');
    const works = await agentWorking(root(), values);
    const { all, current } = await conversationOf(
      ticketId,
      userIdOf(c),
      requested,
    );
    // A conversation from before they were named has no title: it is named once, by its first question, as a new one is.
    for (const item of all.filter((entry) => !entry.title)) {
      const chat = await online().realtime(actor(c, ticketId), {
        sessionId: item.sessionId,
      });
      const first = messagesOf(
        (await chat.history()) as readonly HistoryMessage[],
        false,
      ).find((message) => message.role === 'user' && message.text.trim());
      if (!first) continue;
      item.title = first.text.trim().slice(0, TITLE_CHARACTERS);
      await root()
        .query.updateTable('supportAssistantSessions')
        .set({ title: item.title })
        .where('id', '=', item.id)
        .execute();
    }
    const conversations = all.map(({ id, title, lastUsedAt }) => ({
      id,
      title,
      lastUsedAt,
    }));
    if (!current)
      return {
        enabled: works && values.assistant === 'on',
        conversationId: null,
        conversations,
        running: false,
        messages: [],
      };
    const chat = await online().realtime(actor(c, ticketId), {
      sessionId: current.sessionId,
    });
    const [history, status] = await Promise.all([
      chat.history(),
      chat.status(),
    ]);
    return {
      enabled: works && values.assistant === 'on',
      conversationId: current.id,
      conversations,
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
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Read your conversations with the assistant on a ticket',
      operationId: 'getTicketAssistant',
      description:
        'Requires `support.tickets` `view` on this ticket. Only your own conversations: all of them listed, and the one asked for (`?conversation=`, `new` for none) or the one used last read.',
      responses: {
        '200': dataResponse(View),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The ticket (`TICKET_NOT_FOUND`) or the conversation (`ASSISTANT_CONVERSATION_NOT_FOUND`) does not exist.',
        ),
      },
    }),
    apiValidator('param', Params),
    apiValidator('query', ConversationQuery),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { conversation } = c.req.valid('query');
      await requireTicket(c, ticketId);
      return c.json({ data: await view(c, ticketId, conversation) });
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
        '400': apiErrorResponse(
          400,
          'The agents are off (`AGENT_OFF`), or the assistant is (`AGENT_ASSISTANT_OFF`).',
        ),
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
        conversation: z.string().min(1).max(36).optional().meta({
          description:
            'The conversation to ask in, or `new` to start one; the one used last without.',
        }),
      }),
    ),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { text, runId, skill, conversation } = c.req.valid('json');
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
      if (values.assistant === 'off')
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'AGENT_ASSISTANT_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'The ticket assistant is turned off.',
        });
      const userId = userIdOf(c);
      const { current } = await conversationOf(ticketId, userId, conversation);
      const known = current?.sessionId ?? null;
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
      const now = new Date();
      const conversationId = current?.id ?? randomUUID();
      if (current)
        await root()
          .query.updateTable('supportAssistantSessions')
          .set({ lastUsedAt: now })
          .where('id', '=', current.id)
          .execute();
      else
        await root()
          .query.insertInto('supportAssistantSessions')
          .values({
            id: conversationId,
            ticketId,
            userId,
            sessionId: chat.sessionId,
            // Named by its first question, as a list of them shows it.
            title: text.slice(0, TITLE_CHARACTERS),
            createdAt: now,
            lastUsedAt: now,
          })
          .execute();
      await chat.send([{ role: 'user', content: text }], {
        overrides: { scope: [ASSISTANT_SCOPE] },
      });
      return c.json({ data: await view(c, ticketId, conversationId) });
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
    apiValidator('query', ConversationQuery),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { conversation } = c.req.valid('query');
      await requireTicket(c, ticketId);
      const { current } = await conversationOf(
        ticketId,
        userIdOf(c),
        conversation,
      );
      if (current)
        await (
          await online().realtime(actor(c, ticketId), {
            sessionId: current.sessionId,
          })
        ).abort();
      return c.json({ data: await view(c, ticketId, current?.id) });
    },
  );

  return routes;
}
