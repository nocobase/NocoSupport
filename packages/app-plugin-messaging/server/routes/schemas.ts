import { z } from 'zod';

/** A chat as the Chats card lists it. */
export interface MessagingChatView {
  readonly id: string;
  readonly platform: string;
  readonly connectionId: string;
  readonly chatId: string;
  readonly name: string | null;
  readonly external: boolean;
  readonly subject: { readonly type: string; readonly id: string } | null;
  readonly messages: number;
  readonly threads: number;
  readonly waiting: number;
  readonly failed: number;
  readonly failedReplies: number;
  readonly lastMessageAt: string | null;
  readonly createdAt: string;
}

export const MessagingChatSchema: z.ZodType<MessagingChatView> = z
  .object({
    id: z.string().meta({ description: 'The chat’s row id.' }),
    platform: z
      .string()
      .meta({ description: 'The platform, such as `discord`.' }),
    connectionId: z
      .string()
      .meta({ description: 'The connection the chat came through.' }),
    chatId: z.string().meta({ description: 'The platform’s id for the chat.' }),
    name: z
      .string()
      .nullable()
      .meta({ description: 'The chat’s name, as the platform last gave it.' }),
    external: z.boolean().meta({
      description:
        'Shared with another organization, where the platform has such chats.',
    }),
    subject: z
      .object({ type: z.string(), id: z.string() })
      .nullable()
      .meta({ description: 'The business record the chat is bound to.' }),
    messages: z.number().int().meta({
      description:
        'Received messages still kept; handled and ignored ones are pruned after 30 days.',
    }),
    threads: z
      .number()
      .int()
      .meta({ description: 'How many threads were opened in it.' }),
    waiting: z.number().int().meta({
      description:
        'Received messages the business keeps waiting until the chat is tried again.',
    }),
    failed: z.number().int().meta({
      description: 'Received messages whose handling failed for good.',
    }),
    failedReplies: z
      .number()
      .int()
      .meta({ description: 'Replies that could not be sent for good.' }),
    lastMessageAt: z.string().nullable().meta({
      description: 'When the newest message still kept arrived.',
    }),
    createdAt: z.string(),
  })
  .meta({ ref: 'MessagingChat' });

export const ListChatsQuery: z.ZodType<{ connectionId: string }> =
  z.strictObject({
    connectionId: z
      .string()
      .min(1)
      .max(64)
      .meta({ description: 'The connection whose chats to list.' }),
  });

export const ChatParams: z.ZodType<{ chatId: string }> = z.strictObject({
  chatId: z.string().min(1).max(36).meta({ description: 'The chat’s row id.' }),
});

export const RetryChatSchema: z.ZodType<{ retried: number }> = z.object({
  retried: z
    .number()
    .int()
    .meta({ description: 'How many messages and replies went round again.' }),
});
