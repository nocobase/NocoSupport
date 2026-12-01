// What the IM channels share besides the messaging engine (`@nocobase/app-plugin-messaging`).

import type {
  MessagingLogger,
  MessagingRow,
} from '@nocobase/app-plugin-messaging/server';

export const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

export type Row = MessagingRow;
export type ImLogger = MessagingLogger;

/** The connection every application-owned channel serves: the id of its own settings row. */
export const IM_CONNECTION_ID = 'default';

/** Where a chat's default contact is kept, by the chat's `messagingChats` id. */
export const IM_CHAT_CONTACTS = 'supportImChatContacts';
