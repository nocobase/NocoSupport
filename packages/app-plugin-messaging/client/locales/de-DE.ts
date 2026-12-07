import type { MessagingResource } from './en-US.js';

const deDE: MessagingResource = {
  chats: {
    title: 'Chats',
    description:
      'Die Gruppenchats und Kanäle, aus denen der Bot Nachrichten erhalten hat. Fehlgeschlagene Nachrichten und nicht gesendete Antworten lassen sich erneut versuchen.',
    empty:
      'Noch keine Chats. Ein Chat erscheint hier, sobald der Bot darin eine Nachricht erhält.',
    loadFailed: 'Die Chats konnten nicht geladen werden.',
    reload: 'Neu laden',
    messages: 'Nachrichten',
    threads: 'Threads',
    waiting: 'Wartend',
    failed: 'Verarbeitung fehlgeschlagen',
    failedReplies: 'Antworten fehlgeschlagen',
    retry: 'Erneut versuchen',
    retried: 'Erneut zur Verarbeitung gegeben: {{count}}',
    retryFailed: 'Der Chat konnte nicht erneut versucht werden.',
  },
};

export default deDE;
