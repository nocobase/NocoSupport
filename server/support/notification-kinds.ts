// The support notification types as the notification plugin's kinds (`support.<type>`): what System settings ›
// Notifications › Kinds lists and Personal settings › Notifications shows. The plugin always delivers a kind in the
// inbox (an `in-app` channel cannot be turned off), so every type reaches everyone it is for.
//
// Administrator-facing text is a translation key of the application's client namespace (`client/locales`, group
// `notificationKinds`), with its English text as the default; `tests/server/support-notification-kinds.test.ts` keeps
// the two equal. The message itself is rendered when the fact is recorded (`server/support/inbox.ts`) and passed
// through as `title` and `body`.

import type { NotificationI18nText } from '@nocobase/app-plugin-notification/server';

import { NOTIFICATION_TYPES, type NotificationType } from './inbox.js';

/** The application's client namespace: its package name. */
export const KIND_TEXT_NAMESPACE = 'nocosupport';

export type KindCategory =
  'tickets' | 'tasks' | 'approvals' | 'customers' | 'agents' | 'sources';

export const KIND_CATEGORIES: Readonly<Record<KindCategory, string>> = {
  tickets: 'Tickets',
  tasks: 'Tasks',
  approvals: 'Approvals',
  customers: 'Customers and services',
  agents: 'Agents',
  sources: 'Channels and documents',
};

interface KindText {
  readonly category: KindCategory;
  readonly name: string;
  readonly trigger: string;
  readonly recipients: string;
}

/** Each type's English text, the defaults of `notificationKinds.<field>.<type>`. */
export const KIND_TEXT: Readonly<Record<NotificationType, KindText>> = {
  ticketAssigned: {
    category: 'tickets',
    name: 'Ticket assigned to you',
    trigger:
      'When someone else or an assignment rule makes you a ticket’s owner',
    recipients: 'The ticket’s new owner',
  },
  ticketCustomerMessage: {
    category: 'tickets',
    name: 'New customer message',
    trigger: 'When a customer writes on a ticket you own or take part in',
    recipients: 'The ticket’s owner and participants',
  },
  ticketCustomerSilent: {
    category: 'tickets',
    name: 'Customer has not replied',
    trigger: 'When a ticket you own has waited on the customer for days',
    recipients: 'The ticket’s owner',
  },
  ticketSlaWarning: {
    category: 'tickets',
    name: 'SLA due soon',
    trigger: 'When a ticket you own is close to an SLA target',
    recipients: 'The ticket’s owner',
  },
  ticketSlaBreached: {
    category: 'tickets',
    name: 'SLA overdue',
    trigger: 'When a ticket you own misses an SLA target',
    recipients: 'The ticket’s owner',
  },
  ticketTaskCompleted: {
    category: 'tickets',
    name: 'Task on your ticket completed',
    trigger: 'When someone completes a task on a ticket you own',
    recipients: 'The ticket’s owner',
  },
  ticketReplyUndelivered: {
    category: 'tickets',
    name: 'Reply not delivered',
    trigger:
      'When a reply on a ticket you own could not be sent to its group or number',
    recipients: 'The ticket’s owner',
  },
  taskAssigned: {
    category: 'tasks',
    name: 'Task assigned to you',
    trigger: 'When someone else makes you a task’s owner',
    recipients: 'The task’s new owner',
  },
  taskMentioned: {
    category: 'tasks',
    name: 'Mentioned in a task',
    trigger: 'When someone @-mentions you in a task comment',
    recipients: 'The colleague mentioned',
  },
  taskDueSoon: {
    category: 'tasks',
    name: 'Task due soon',
    trigger: 'When a task you own is due within 24 hours',
    recipients: 'The task’s owner',
  },
  taskSyncFailed: {
    category: 'tasks',
    name: 'Task lost its issue',
    trigger:
      'When a task you own can no longer read its GitHub issue or pull request',
    recipients: 'The task’s owner',
  },
  approvalRequested: {
    category: 'approvals',
    name: 'Approval waiting on you',
    trigger: 'When someone submits an approval you decide',
    recipients: 'The approvers',
  },
  approvalDecided: {
    category: 'approvals',
    name: 'Approval decided',
    trigger: 'When an approval you submitted is approved or rejected',
    recipients: 'Who submitted the approval',
  },
  approvalCommented: {
    category: 'approvals',
    name: 'Comment on an approval',
    trigger: 'When someone comments on an approval you submitted or decide',
    recipients: 'The approval’s applicant and approvers, except who commented',
  },
  serviceExpiring: {
    category: 'customers',
    name: 'Service ending soon',
    trigger: 'When a service of a company you own ends within 30 days',
    recipients: 'The company’s owner',
  },
  customerSpike: {
    category: 'customers',
    name: 'Ticket spike',
    trigger:
      'When a company you own sends more than twice its usual tickets in a week',
    recipients: 'The company’s owner',
  },
  agentRunFailed: {
    category: 'agents',
    name: 'Agent could not work',
    trigger:
      'When the agent could not work on a ticket you own, or cannot call its model',
    recipients: 'The ticket’s owner',
  },
  agentHandoff: {
    category: 'agents',
    name: 'Agent hands over',
    trigger: 'When the agent thinks a person should take a ticket you own',
    recipients: 'The ticket’s owner',
  },
  knowledgeSyncFailed: {
    category: 'sources',
    name: 'Document sync failed',
    trigger:
      'When an external document source you saved last could not be synced at all',
    recipients: 'Who saved the source last',
  },
  channelGroupUnbound: {
    category: 'sources',
    name: 'Group waits to be bound',
    trigger:
      'When a group in a channel you manage waits to be bound to a company',
    recipients: 'The channel’s managers',
  },
};

export const KIND_SHARED_TEXT = {
  contributor: 'NocoSupport',
  businessRule:
    'Recorded with the change that causes it and sent once it is saved; a send that fails is retried by the Support reminders task every five minutes.',
  languagePolicy:
    'Written in the application’s default language when the event happens.',
  title: 'The notification’s title',
  body: 'The notification’s text',
} as const;

const text = (key: string, defaultValue: string): NotificationI18nText => ({
  ns: KIND_TEXT_NAMESPACE,
  key: `notificationKinds.${key}`,
  defaultValue,
});

/** What renders a type's wording in one language, with the parameters given. */
export type KindRenderer = (
  locale: string,
  type: NotificationType,
  params: Readonly<Record<string, string | number>>,
) => { readonly title: string; readonly body: string };

/** Synthetic values for a preview: every parameter any type's wording uses. */
const SAMPLE_PARAMS: Readonly<Record<string, string | number>> = {
  actor: 'Alex Example',
  label: '#1024',
  title: 'Example ticket title',
  customer: 'Sam Example',
  excerpt: 'An example message from the customer.',
  days: 3,
  task: 'Example task',
  timer: '@timers.firstResponse',
  company: 'Example Co.',
  service: 'Example service',
  endDate: '2026-12-31',
  tickets: 12,
  usual: 5,
  item: '@approvalItems.other',
  outcome: '@outcomes.approved',
  comment: 'An example comment.',
  error: 'Example error',
};

/** The parameters as placeholders, for the definition view. */
const PLACEHOLDER_PARAMS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.keys(SAMPLE_PARAMS).map((name) => [name, `{{${name}}}`]),
);

/** The kind definitions, ready for `notificationTemplateRegistryToken.register()`. */
export function supportNotificationKinds(
  render: KindRenderer,
  locales: readonly string[],
) {
  return NOTIFICATION_TYPES.map((type) => {
    const kind = KIND_TEXT[type];
    return {
      id: `support.${type}`,
      contributor: KIND_TEXT_NAMESPACE,
      contributorLabel: text('contributor', KIND_SHARED_TEXT.contributor),
      category: text(
        `categories.${kind.category}`,
        KIND_CATEGORIES[kind.category],
      ),
      categoryKey: `support-${kind.category}`,
      name: text(`name.${type}`, kind.name),
      trigger: text(`trigger.${type}`, kind.trigger),
      recipients: text(`recipients.${type}`, kind.recipients),
      businessRule: text('businessRule', KIND_SHARED_TEXT.businessRule),
      locales,
      languagePolicy: text('languagePolicy', KIND_SHARED_TEXT.languagePolicy),
      variables: [
        {
          name: 'title',
          description: text('variables.title', KIND_SHARED_TEXT.title),
        },
        {
          name: 'body',
          description: text('variables.body', KIND_SHARED_TEXT.body),
        },
      ],
      // The inbox keeps every notification: the plugin makes `in-app` required whatever a kind declares.
      channels: { 'in-app': 'required' as const },
      content: ({
        data,
      }: {
        readonly data: Readonly<Record<string, unknown>>;
      }) => ({
        title: typeof data.title === 'string' ? data.title : '',
        body: typeof data.body === 'string' ? data.body : '',
      }),
      render: (locale: string, example: 'definition' | 'sample') =>
        render(
          locale,
          type,
          example === 'sample' ? SAMPLE_PARAMS : PLACEHOLDER_PARAMS,
        ),
    };
  });
}
