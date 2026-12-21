import { useTranslation } from '@nocobase/i18n/client';
import {
  AtSignIcon,
  BookOpenIcon,
  UsersRoundIcon,
  HourglassIcon,
  ListChecksIcon,
  AlarmClockIcon,
  AlarmClockOffIcon,
  CalendarClockIcon,
  CalendarX2Icon,
  MessageSquareTextIcon,
  MessagesSquareIcon,
  SquareCheckBigIcon,
  StampIcon,
  TicketIcon,
  TrendingUpIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentType } from 'react';

import {
  defineInboxRenderer,
  type EntryText,
  type InboxEntry,
  type InboxEntryRenderer,
  type InboxPartProps,
} from '@nocobase/app-plugin-notification-in-app/client';

import { useApprovalFormat } from '../../support/approvals/format.js';
import { useWhen, useCalendarDate } from '../when.js';
import {
  ApprovalCommentedBody,
  ApprovalDecidedBody,
  ApprovalRequestedBody,
  CustomerSpikeBody,
  ChannelGroupBody,
  KnowledgeSyncBody,
  ServiceBody,
  TaskBody,
  TicketBody,
} from './bodies.js';
import {
  dataOf,
  nameAt,
  numberAt,
  objectAt,
  textAt,
  NOTICE_SOURCE,
  type NoticeType,
} from './data.js';
import { isDateOnlyDue } from '../../support/tasks/due.js';

type Translate = (
  key: string,
  options?: Readonly<Record<string, unknown>>,
) => string;

interface Wording {
  readonly t: Translate;
  readonly someone: string;
  /** `dateOnly` leaves the time out: a day, as for a task due by the end of a date. */
  readonly when: (iso: string, options?: { dateOnly?: boolean }) => string;
  readonly date: (day: string) => string;
  readonly approval: ReturnType<typeof useApprovalFormat>;
}

/** What one type says, from the notice's `data` in the viewer's language (inbox design §6.1). */
interface TypeSpec {
  readonly icon: LucideIcon;
  readonly open:
    'ticket' | 'task' | 'company' | 'approval' | 'sources' | 'channel';
  readonly Body: ComponentType<InboxPartProps<null>>;
  readonly text: (entry: InboxEntry, words: Wording) => EntryText | null;
}

const SLA_TIMERS = new Set(['firstResponse', 'nextResponse', 'resolution']);

function ticketTitle(entry: InboxEntry): string | null {
  return textAt(objectAt(dataOf(entry), 'ticket'), 'title');
}

function taskTitle(entry: InboxEntry): string | null {
  return textAt(objectAt(dataOf(entry), 'task'), 'title');
}

function slaText(
  entry: InboxEntry,
  { t, when }: Wording,
  type: 'ticketSlaWarning' | 'ticketSlaBreached',
): EntryText | null {
  const data = dataOf(entry);
  const title = ticketTitle(entry);
  const timer = textAt(data, 'timer');
  const dueAt = textAt(data, 'dueAt');
  if (!title || !timer || !dueAt || !SLA_TIMERS.has(timer)) return null;
  return {
    title,
    sentence: t(`supportInbox.types.${type}.sentence`, {
      timer: t(`services.kind.${timer}`),
      when: when(dueAt),
    }),
  };
}

const TYPES: Readonly<Record<NoticeType, TypeSpec>> = {
  ticketReplyUndelivered: {
    icon: TicketIcon,
    open: 'ticket',
    Body: TicketBody,
    text: (entry, { t }) => {
      const title = ticketTitle(entry);
      if (!title) return null;
      return {
        title,
        sentence: t('supportInbox.types.ticketReplyUndelivered.sentence'),
      };
    },
  },
  taskSyncFailed: {
    icon: SquareCheckBigIcon,
    open: 'task',
    Body: TaskBody,
    text: (entry, { t }) => {
      const title = taskTitle(entry);
      if (!title) return null;
      return {
        title,
        sentence: t('supportInbox.types.taskSyncFailed.sentence'),
      };
    },
  },
  agentRunFailed: {
    icon: TicketIcon,
    open: 'ticket',
    Body: TicketBody,
    text: (entry, { t }) => {
      const title = ticketTitle(entry);
      if (!title) return null;
      return {
        title,
        sentence: t(
          textAt(dataOf(entry), 'failure') === 'installation'
            ? 'supportInbox.types.agentRunFailed.installation'
            : 'supportInbox.types.agentRunFailed.sentence',
        ),
      };
    },
  },
  agentHandoff: {
    icon: TicketIcon,
    open: 'ticket',
    Body: TicketBody,
    text: (entry, { t }) => {
      const title = ticketTitle(entry);
      if (!title) return null;
      const reason = textAt(dataOf(entry), 'reason');
      return {
        title,
        sentence: t('supportInbox.types.agentHandoff.sentence', {
          reason: t(`ticketAgent.handoffReasons.${reason ?? 'noKnowledge'}`, {
            defaultValue: t('ticketAgent.handoffReasons.noKnowledge'),
          }),
        }),
      };
    },
  },
  ticketAssigned: {
    icon: TicketIcon,
    open: 'ticket',
    Body: TicketBody,
    text: (entry, { t }) => {
      const title = ticketTitle(entry);
      if (!title) return null;
      const actor = nameAt(dataOf(entry), 'actor');
      const rule = nameAt(dataOf(entry), 'rule');
      return {
        title,
        sentence: actor
          ? t('supportInbox.types.ticketAssigned.byActor', { actor })
          : rule
            ? t('supportInbox.types.ticketAssigned.byRuleNamed', { rule })
            : t('supportInbox.types.ticketAssigned.byRule'),
      };
    },
  },
  taskAssigned: {
    icon: SquareCheckBigIcon,
    open: 'task',
    Body: TaskBody,
    text: (entry, { t, someone }) => {
      const title = taskTitle(entry);
      if (!title) return null;
      return {
        title,
        sentence: t('supportInbox.types.taskAssigned.byActor', {
          actor: nameAt(dataOf(entry), 'actor') ?? someone,
        }),
      };
    },
  },
  taskMentioned: {
    icon: AtSignIcon,
    open: 'task',
    Body: TaskBody,
    text: (entry, { t, someone }) => {
      const title = taskTitle(entry);
      if (!title) return null;
      return {
        title,
        sentence: t('supportInbox.types.taskMentioned.byActor', {
          actor: nameAt(dataOf(entry), 'actor') ?? someone,
        }),
      };
    },
  },
  ticketCustomerMessage: {
    icon: MessageSquareTextIcon,
    open: 'ticket',
    Body: TicketBody,
    text: (entry, { t }) => {
      const data = dataOf(entry);
      const title = ticketTitle(entry);
      if (!title) return null;
      // With files: " (with N files)" after the words, or the files alone (attachments design §7).
      const fileCount = numberAt(data, 'fileCount') ?? 0;
      const words = textAt(data, 'excerpt') ?? '';
      const excerpt =
        fileCount > 0
          ? words.trim()
            ? `${words}${t('supportInbox.withFiles', { count: fileCount })}`
            : t('supportInbox.filesOnly', { count: fileCount })
          : words;
      const customer = nameAt(data, 'customer');
      const recorder = nameAt(data, 'recordedBy');
      return {
        title,
        sentence: !customer
          ? t('supportInbox.types.ticketCustomerMessage.anonymous', {
              excerpt,
            })
          : recorder
            ? t('supportInbox.types.ticketCustomerMessage.recorded', {
                customer,
                excerpt,
                recorder,
              })
            : t('supportInbox.types.ticketCustomerMessage.sentence', {
                customer,
                excerpt,
              }),
      };
    },
  },
  ticketCustomerSilent: {
    icon: HourglassIcon,
    open: 'ticket',
    Body: TicketBody,
    text: (entry, { t, when }) => {
      const data = dataOf(entry);
      const title = ticketTitle(entry);
      const days = numberAt(data, 'days');
      if (!title || days === null) return null;
      const closeAt = textAt(data, 'closeAt');
      return {
        title,
        sentence: closeAt
          ? t('supportInbox.types.ticketCustomerSilent.sentenceClosing', {
              days,
              when: when(closeAt),
            })
          : t('supportInbox.types.ticketCustomerSilent.sentence', { days }),
      };
    },
  },
  ticketSlaWarning: {
    icon: AlarmClockIcon,
    open: 'ticket',
    Body: TicketBody,
    text: (entry, words) => slaText(entry, words, 'ticketSlaWarning'),
  },
  ticketSlaBreached: {
    icon: AlarmClockOffIcon,
    open: 'ticket',
    Body: TicketBody,
    text: (entry, words) => slaText(entry, words, 'ticketSlaBreached'),
  },
  taskDueSoon: {
    icon: CalendarClockIcon,
    open: 'task',
    Body: TaskBody,
    text: (entry, { t, when }) => {
      const title = taskTitle(entry);
      const dueAt = textAt(dataOf(entry), 'dueAt');
      if (!title || !dueAt) return null;
      return {
        title,
        sentence: t('supportInbox.types.taskDueSoon.sentence', {
          when: when(dueAt, { dateOnly: isDateOnlyDue(dueAt) }),
        }),
      };
    },
  },
  ticketTaskCompleted: {
    icon: ListChecksIcon,
    open: 'ticket',
    Body: TicketBody,
    text: (entry, { t, someone }) => {
      const data = dataOf(entry);
      const title = ticketTitle(entry);
      const task = textAt(objectAt(data, 'task'), 'title');
      if (!title || !task) return null;
      const actor = nameAt(data, 'actor') ?? someone;
      return {
        title,
        sentence:
          data.resumed === true
            ? t('supportInbox.types.ticketTaskCompleted.sentenceResumed', {
                actor,
                task,
              })
            : t('supportInbox.types.ticketTaskCompleted.sentence', {
                actor,
                task,
              }),
      };
    },
  },
  customerSpike: {
    icon: TrendingUpIcon,
    open: 'company',
    Body: CustomerSpikeBody,
    text: (entry, { t }) => {
      const data = dataOf(entry);
      const company = nameAt(data, 'company');
      const tickets = numberAt(data, 'tickets');
      if (!company || tickets === null) return null;
      return {
        title: company,
        sentence: t('supportInbox.types.customerSpike.sentence', {
          tickets,
          usual: numberAt(data, 'usual') ?? 0,
        }),
      };
    },
  },
  channelGroupUnbound: {
    icon: UsersRoundIcon,
    open: 'channel',
    Body: ChannelGroupBody,
    text: (entry, { t }) => {
      const group = dataOf(entry).group;
      if (typeof group !== 'string' || !group) return null;
      return {
        title: group,
        sentence: t('supportInbox.types.channelGroupUnbound.sentence'),
      };
    },
  },
  knowledgeSyncFailed: {
    icon: BookOpenIcon,
    open: 'sources',
    Body: KnowledgeSyncBody,
    text: (entry, { t }) => {
      const title = nameAt(dataOf(entry), 'source');
      if (!title) return null;
      return {
        title,
        sentence: t('supportInbox.types.knowledgeSyncFailed.sentence'),
      };
    },
  },
  serviceExpiring: {
    icon: CalendarX2Icon,
    open: 'company',
    Body: ServiceBody,
    text: (entry, { t, date }) => {
      const data = dataOf(entry);
      const company = nameAt(data, 'company');
      const endsOn = textAt(data, 'endsOn');
      if (!company || !endsOn) return null;
      const service = nameAt(data, 'service');
      return {
        title: service ? `${company} · ${service}` : company,
        sentence: t('supportInbox.types.serviceExpiring.sentence', {
          date: date(endsOn),
        }),
      };
    },
  },
  // An approval waits on the recipient's decision; they decide it on its page.
  approvalRequested: {
    icon: StampIcon,
    open: 'approval',
    Body: ApprovalRequestedBody,
    text: (entry, { t, someone, approval: format }) => {
      const data = dataOf(entry);
      const subject = objectAt(data, 'approval');
      const number = numberAt(subject, 'number');
      if (number === null) return null;
      const item = objectAt(subject, 'item');
      return {
        title: `${format.number(number)} · ${format.itemName(
          item
            ? {
                id: textAt(item, 'id') ?? '',
                key: textAt(item, 'key') ?? '',
                name: textAt(item, 'name'),
              }
            : null,
        )}`,
        sentence: t('supportInbox.types.approvalRequested.byActor', {
          actor: nameAt(data, 'applicant') ?? someone,
        }),
      };
    },
  },
  approvalDecided: {
    icon: StampIcon,
    open: 'approval',
    Body: ApprovalDecidedBody,
    text: (entry, { t, someone, approval: format }) => {
      const data = dataOf(entry);
      const subject = objectAt(data, 'approval');
      const number = numberAt(subject, 'number');
      const outcome = textAt(data, 'outcome');
      if (number === null || (outcome !== 'approved' && outcome !== 'rejected'))
        return null;
      const item = objectAt(subject, 'item');
      const approver = nameAt(data, 'approver') ?? someone;
      const reason = textAt(data, 'comment');
      return {
        title: `${format.number(number)} · ${format.itemName(
          item
            ? {
                id: textAt(item, 'id') ?? '',
                key: textAt(item, 'key') ?? '',
                name: textAt(item, 'name'),
              }
            : null,
        )}`,
        sentence:
          outcome === 'approved'
            ? t('supportInbox.types.approvalDecided.approved', { approver })
            : reason
              ? t('supportInbox.types.approvalDecided.rejected', {
                  approver,
                  reason,
                })
              : t('supportInbox.types.approvalDecided.rejectedNoReason', {
                  approver,
                }),
      };
    },
  },
  // Someone said something on an approval the recipient asked for or decides.
  approvalCommented: {
    icon: MessagesSquareIcon,
    open: 'approval',
    Body: ApprovalCommentedBody,
    text: (entry, { t, someone, approval: format }) => {
      const data = dataOf(entry);
      const subject = objectAt(data, 'approval');
      const number = numberAt(subject, 'number');
      if (number === null) return null;
      const item = objectAt(subject, 'item');
      return {
        title: `${format.number(number)} · ${format.itemName(
          item
            ? {
                id: textAt(item, 'id') ?? '',
                key: textAt(item, 'key') ?? '',
                name: textAt(item, 'name'),
              }
            : null,
        )}`,
        sentence: t('supportInbox.types.approvalCommented.byActor', {
          actor: nameAt(data, 'actor') ?? someone,
          comment: textAt(data, 'comment') ?? '',
        }),
      };
    },
  },
};

/** The application's client namespace: its package name (`client/runtime.ts`). */
const APP_NAMESPACE = 'nocosupport';

const OPEN_LABEL = {
  ticket: 'supportInbox.open.ticket',
  task: 'supportInbox.open.task',
  company: 'supportInbox.open.company',
  approval: 'supportInbox.approval.open',
  sources: 'supportInbox.open.sources',
  channel: 'supportInbox.open.channel',
} as const;

function rendererFor(type: NoticeType): InboxEntryRenderer<never> {
  const spec = TYPES[type];
  return defineInboxRenderer<null>({
    source: NOTICE_SOURCE,
    types: [type],
    // The inbox renders in the plugin's namespace; these parts are worded in the application's.
    namespace: APP_NAMESPACE,
    icon: () => spec.icon,
    useWording() {
      const { t } = useTranslation();
      const when = useWhen();
      const date = useCalendarDate();
      const approval = useApprovalFormat();
      const words: Wording = {
        t,
        someone: t('approvals.detail.someone'),
        when,
        date,
        approval,
      };
      return {
        label: (_entry, where) =>
          type === 'ticketCustomerMessage' && where === 'detail'
            ? t('supportInbox.types.ticketCustomerMessage.detailLabel')
            : t(`supportInbox.types.${type}.label`),
        // Worded from the notice's data; the server's own title and body (in the application's default language)
        // only when the data lacks what the type needs.
        text: (entry) =>
          spec.text(entry, words) ?? {
            title: entry.item.title,
            sentence:
              entry.item.body && entry.item.body !== entry.item.title
                ? entry.item.body
                : null,
          },
        open: t(OPEN_LABEL[spec.open]),
      };
    },
    Body: spec.Body,
  });
}

/** One renderer per type the support feature sends (inbox design §6). */
export const supportRenderers: readonly InboxEntryRenderer<never>[] = (
  Object.keys(TYPES) as NoticeType[]
).map(rendererFor);
