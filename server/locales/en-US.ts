import type { LocaleResource } from '@nocobase/i18n';

// The application's own server-side wording. `inbox` is the text an in-app notification is sent with, in the
// application's default language: what the inbox shows for an item no renderer words (the client renderers word
// each type from its data in the viewer's language). Use `overrides` to reword a plugin's strings.
const enUS = {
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
    customerSpike: {
      title: '{{company}} sent {{tickets}} tickets this week',
      body: 'Its usual week has about {{usual}}.',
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
    taskDueSoon: {
      title: 'A task is due within 24 hours',
      body: '{{title}}',
    },
    serviceExpiring: {
      title: '{{company}}: {{service}} ends on {{endDate}}',
      body: 'The service ends within 30 days.',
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
};

export type AppServerResource = LocaleResource<typeof enUS>;

export default enUS;
