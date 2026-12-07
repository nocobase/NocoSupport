import type { AuthorizationEnv } from '@nocobase/app-plugin-authorization/server';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import { Hono, type MiddlewareHandler } from 'hono';
import { createMiddleware } from 'hono/factory';

import type { MessagingChatSummary, MessagingService } from '../tokens.js';
import {
  ChatParams,
  ListChatsQuery,
  MessagingChatSchema,
  RetryChatSchema,
  type MessagingChatView,
} from './schemas.js';

export interface MessagingChatsRoutesOptions {
  /** The session check: `Auth.required()`. */
  readonly authenticate: MiddlewareHandler;
  /** The authorization middleware, which sets `authz` on the context. */
  readonly authorization: MiddlewareHandler;
  readonly service: () => MessagingService;
}

/**
 * The Connections settings item. Chats are shown on a connection's page, so whoever may see the connection may see its
 * chats, and whoever may manage it may try them again.
 */
export const CONNECTIONS_SETTINGS = 'connections';
const DOMAIN = 'messaging';
const tags = ['Messaging'];

const view = (chat: MessagingChatSummary): MessagingChatView => ({
  id: chat.id,
  platform: chat.platform,
  connectionId: chat.connectionId,
  chatId: chat.chatId,
  name: chat.name,
  external: chat.external,
  subject: chat.subject ? { ...chat.subject } : null,
  messages: chat.messages,
  threads: chat.threads,
  waiting: chat.waiting,
  failed: chat.failed,
  failedReplies: chat.failedReplies,
  lastMessageAt: chat.lastMessageAt ? chat.lastMessageAt.toISOString() : null,
  createdAt: chat.createdAt.toISOString(),
});

/** A connection's chats, for the Chats card on its page. */
export function createChatsRoutes(
  options: MessagingChatsRoutesOptions,
): Hono<AuthorizationEnv> {
  const { authenticate, authorization, service } = options;
  const routes = new Hono<AuthorizationEnv>();
  const gate = (action: 'read' | 'manage') =>
    createMiddleware<AuthorizationEnv>(async (context, next) => {
      await context.get('authz').require({
        resource: { type: 'settings', id: CONNECTIONS_SETTINGS },
        action,
      });
      await next();
    });

  routes.get(
    '/messaging/chats',
    authenticate,
    authorization,
    gate('read'),
    describeRoute({
      tags,
      summary: 'List a connection’s chats',
      operationId: 'messagingListChats',
      description:
        'Each chat with what is bound to it, its threads, and what waits or failed in it, the newest first. Requires the `connections` settings item `read`.',
      responses: {
        '200': listResponse(MessagingChatSchema),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ListChatsQuery),
    async (context) => {
      const { connectionId } = context.req.valid('query');
      const data = (await service().chatSummaries(connectionId)).map(view);
      return context.json({ data, meta: { total: data.length } });
    },
  );

  routes.post(
    '/messaging/chats/:chatId/retry',
    authenticate,
    authorization,
    gate('manage'),
    describeRoute({
      tags,
      summary: 'Try a chat again',
      operationId: 'messagingRetryChat',
      description:
        'What waited or failed in the chat goes back to handling, and its failed replies are sent again. Requires the `connections` settings item `manage`.',
      responses: {
        '200': dataResponse(RetryChatSchema),
        '404': apiErrorResponse(404),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', ChatParams),
    async (context) => {
      const { chatId } = context.req.valid('param');
      const retried = await service().retryChat(chatId);
      if (retried === null)
        throw new ApiError({
          status: 'NOT_FOUND',
          reason: 'CHAT_NOT_FOUND',
          domain: DOMAIN,
          message: `Chat ${chatId} was not found.`,
        });
      return context.json({ data: { retried } });
    },
  );

  return routes;
}
