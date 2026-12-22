import type { LocaleResource } from '@nocobase/i18n';

// The application's own server-side wording. `inbox` is the text an in-app notification is sent with, in the
// application's default language: what the inbox shows for an item no renderer words (the client renderers word
// each type from its data in the viewer's language). Use `overrides` to reword a plugin's strings.
const enUS = {
  scheduler: {
    prune: {
      title: 'Clean up submission receipts',
      description:
        'Delete expired receipts used to prevent duplicate submissions.',
    },
    reminders: {
      title: 'Support reminders',
      description:
        'Every five minutes: tells ticket owners of SLA warnings and breaches, task owners of tasks due within 24 hours and company owners of services ending within 30 days, each once, retries inbox notifications that failed, and posts SLA breaches and unassigned tickets to the chat channels of the channel notification rules.',
    },
    fileCleanup: {
      title: 'Attachment cleanup',
      description:
        'Every hour: deletes the uploads nobody attached within 24 hours, their stored objects included.',
    },
    knowledgeSync: {
      title: 'External document sync',
      description:
        'Every hour: reads again each external document source whose daily or weekly turn came, and keeps its pages as help articles.',
    },
  },
  accounts: {
    chatServiceAccount:
      'You can’t delete this chat service account. The channel keeps it after you disconnect so it can use the same account when you reconnect.',
  },
  mail: {
    providerUnavailable:
      'The selected mail provider is not configured or is disabled.',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: 'A reply on {{label}} did not reach the customer',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: 'A task lost the issue it follows',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'An agent suggests you take {{label}}',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title: 'External documents from {{label}} could not be synced',
      body: '{{error}}',
    },
    channelGroupUnbound: {
      title: 'The group {{label}} waits to be bound to a company',
      body: 'Someone mentioned the bot there. Once it is bound, their messages become tickets.',
    },
    agentRunFailed: {
      title: 'An agent could not work on {{label}}',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}} assigned {{label}} to you',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}} assigned you a task',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}} mentioned you in a task comment',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: 'New customer message on {{label}}',
      body: '{{customer}}: {{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}}: no reply from the customer for {{days}} days',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}} completed the task “{{task}}” on {{label}}',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}}: {{timer}} is due soon',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}}: {{timer}} is overdue',
      body: '{{title}}',
    },
    approvalRequested: {
      title: '{{actor}} asks you to decide {{label}}',
      body: '{{item}}',
    },
    approvalDecided: {
      title: '{{label}} was {{outcome}}',
      body: '{{item}} · {{actor}}',
    },
    approvalCommented: {
      title: '{{actor}} commented on {{label}}',
      body: '{{comment}}',
    },
    outcomes: { approved: 'approved', rejected: 'rejected' },
    timers: {
      firstResponse: 'first response',
      nextResponse: 'next response',
      resolution: 'resolution',
    },
    approvalItems: {
      refund: 'Refund',
      discount: 'Discount',
      extendService: 'Service extension',
      outOfScope: 'Out-of-scope work',
      other: 'Other',
    },
    someone: 'Someone',
  },
  // What the channel notification rules post (server/support/channel-notification-sweep.ts), and a rule's test message
  // (server/providers/support-channel-notifications.ts).
  channelNotifications: {
    events: {
      ticketCreated: 'New ticket',
      ticketSlaBreached: 'SLA breached',
      ticketUnassigned: 'Unassigned',
    },
    slaBreached: { content: '{{timer}} is overdue (due {{dueAt}})' },
    unassigned: {
      content: 'Nobody has taken it {{minutes}} minutes after it was created',
    },
    timers: {
      firstResponse: 'First response',
      nextResponse: 'Next response',
      resolution: 'Resolution',
    },
    owner: 'Owner: {{name}}',
    open: 'Open ticket',
    noOwner: 'No owner',
    unknownOwner: 'Unknown',
    test: {
      open: 'Open settings',
      title: 'Test notification',
      content: {
        ticketCreated: 'New tickets will be posted here.',
        ticketSlaBreached:
          'Tickets that go past an SLA due time will be posted here.',
        ticketUnassigned:
          'Tickets nobody has taken {{minutes}} minutes after they were created will be posted here.',
      },
    },
  },
};

export type AppServerResource = LocaleResource<typeof enUS>;

export default enUS;
