import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  chats: {
    title: 'Chats',
    description:
      'The group chats and channels the bot has heard from. Messages whose handling failed and replies that could not be sent can be tried again.',
    empty:
      'No chats yet. A chat shows here once the bot receives a message in it.',
    loadFailed: 'The chats could not be loaded.',
    reload: 'Reload',
    messages: 'Messages',
    threads: 'Threads',
    waiting: 'Waiting',
    failed: 'Handling failed',
    failedReplies: 'Replies failed',
    retry: 'Try again',
    retried: 'Sent back for handling: {{count}}',
    retryFailed: 'The chat could not be tried again.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type MessagingResource = LocaleResource<typeof enUS>;

export default enUS;
