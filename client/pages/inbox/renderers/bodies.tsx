import { useApiClient } from '@nocobase/app-client';
import { inboxKeys } from '@nocobase/app-plugin-notification-in-app/client/inbox';
import { useTranslation } from '@nocobase/i18n/client';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRightIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import type { InboxPartProps } from '@nocobase/app-plugin-notification-in-app/client';
import { LongText } from '#components/long-text';
import { Markdown } from '#components/message-markdown';
import { PropertyCard, PropertyRow } from '#components/property-fields';
import { RecordLink } from '#components/record-link';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';

import {
  PriorityBadge,
  ServiceTermBadge,
  SlaBadge,
  TaskStatusBadge,
  TicketStatusBadge,
} from '../../support/badges.js';
import { EmptyValue } from '../../support/empty-value.js';
import { statusOf } from '../../support/errors.js';
import { LoadError } from '../../support/load-error.js';
import { DetailSkeleton } from '../../support/skeletons.js';
import {
  History,
  Result,
  Section,
} from '../../support/approvals/detail/parts.js';
import type { ApprovalDetail } from '../../support/approvals/types.js';
import type { TaskDetail } from '../../support/tasks/types.js';
import { dueText, dueTitle } from '../../support/tasks/due.js';
import { withFileNames } from '../../support/attachments/inline-files.js';
import { useTicketFormat } from '../../support/tickets/format.js';
import { activitySentences } from '../../support/tickets/detail/timeline-data.js';
import type {
  Entry,
  EntryRefs,
  TicketDetail,
} from '../../support/tickets/types.js';
import type { CompanyService } from '../../support/types.js';
import { usePropertyLabels } from '../../support/use-property-labels.js';
import {
  dataOf,
  nameAt,
  numberAt,
  objectAt,
  subjectId,
  textAt,
} from './data.js';
import { ApprovalInfoCard } from '../approval-info.js';
import { useCalendarDate } from '../when.js';
import { Hint } from '#components/hint';

type ObjectKind = 'ticket' | 'task' | 'approval' | 'service';

/** A body's object could not be read: deleted (404), no longer visible (403), signed out (401), or a failure. */
function ObjectFailure({
  error,
  kind,
  onRetry,
  gone = false,
}: {
  readonly error: unknown;
  readonly kind: ObjectKind;
  readonly onRetry: () => void;
  /** The object read fine but no longer holds what the item is about, such as a service term removed. */
  readonly gone?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const status = gone ? 404 : statusOf(error);
  if (status === 401) return <SessionExpiredAlert />;
  if (status === 404 || status === 403)
    return (
      <Alert>
        <AlertDescription>
          {status === 404
            ? t(`supportInbox.body.gone.${kind}`)
            : t(
                `supportInbox.body.forbidden.${kind === 'service' ? 'company' : kind}`,
              )}
        </AlertDescription>
      </Alert>
    );
  return <LoadError error={error} onRetry={onRetry} />;
}

function MissingSubject(): ReactElement {
  const { t } = useTranslation();
  return (
    <Alert>
      <AlertDescription>
        {t('supportInbox.body.missingSubject')}
      </AlertDescription>
    </Alert>
  );
}

function BodySkeleton(): ReactElement {
  return (
    <div className='rounded-lg border p-4'>
      <DetailSkeleton rows={5} />
    </div>
  );
}

/** The button at the end of a body that opens what the item is about. */
function OpenButton({
  onOpen,
  label,
}: {
  readonly onOpen?: () => void;
  readonly label: string;
}): ReactElement | null {
  if (!onOpen) return null;
  return (
    <div>
      <Button variant='outline' onClick={onOpen}>
        {label}
        <ArrowUpRightIcon data-icon='inline-end' />
      </Button>
    </div>
  );
}

/** One read of what an item is about, refreshed with the inbox (under `inboxKeys.all`). */
function useObject<T>(
  kind: string,
  id: string | null,
  path: string | null,
  query?: Readonly<Record<string, string | number>>,
) {
  const api = useApiClient();
  return useQuery({
    queryKey: [...inboxKeys.all, 'object', kind, id],
    queryFn: ({ signal }) =>
      api.request<T>({ path: path ?? '', query, signal }),
    enabled: id !== null && path !== null,
    retry: false,
  });
}

interface EntriesPage {
  readonly data: readonly Entry[];
  readonly meta: { readonly refs: EntryRefs };
}

/** A timeline entry's actor, as the ticket's timeline names it. */
function useActorName(): (entry: Entry, refs: EntryRefs) => string {
  const { t } = useTranslation();
  return (entry, refs) => {
    const name =
      entry.actor?.name ??
      (entry.actorId ? refs.users[entry.actorId]?.name : undefined) ??
      (entry.actorType === 'system'
        ? t('tickets.timeline.system')
        : t('tickets.timeline.someone'));
    return entry.actorType === 'customer'
      ? t('tickets.activity.customerActor', { name })
      : name;
  };
}

/** The ticket types' body (inbox design §6.2): the customer's message, the ticket's summary and its last activity. */
export function TicketBody({
  entry,
  onOpen,
}: InboxPartProps<null>): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const labels = usePropertyLabels();
  const actorName = useActorName();
  const id = subjectId(entry, 'ticket');
  const path = id ? `tickets/${encodeURIComponent(id)}` : null;
  const ticket = useObject<{ data: TicketDetail }>('ticket', id, path);
  const entries = useObject<EntriesPage>(
    'ticketEntries',
    id,
    id ? `tickets/${encodeURIComponent(id)}/entries` : null,
    { limit: 3 },
  );
  const message = entry.notice?.type === 'ticketCustomerMessage';
  if (!id) return <MissingSubject />;
  if (ticket.error)
    return (
      <ObjectFailure
        error={ticket.error}
        kind='ticket'
        onRetry={() => void ticket.refetch()}
      />
    );
  const detail = ticket.data?.data;
  if (!detail) return <BodySkeleton />;
  const page = entries.data;
  const refs = page?.meta.refs;
  const entryId = textAt(dataOf(entry), 'entryId');
  const own = page?.data.find((item) => item.id === entryId);
  const excerpt = textAt(dataOf(entry), 'excerpt');
  return (
    <div className='flex flex-col gap-4'>
      {message ? (
        <Section title={t('supportInbox.body.customerMessage')}>
          <LongText lines={5}>
            {own?.content ? (
              <Markdown>{own.content}</Markdown>
            ) : (
              <p className='whitespace-pre-wrap break-words'>
                {excerpt ?? <EmptyValue />}
              </p>
            )}
          </LongText>
        </Section>
      ) : null}
      <PropertyCard
        title={format.number(detail.number)}
        variant='inline'
        labels={labels}
      >
        <PropertyRow label={t('tickets.fields.status')}>
          <TicketStatusBadge
            status={detail.status}
            substatus={detail.substatus}
            size='sm'
            wrap
          />
        </PropertyRow>
        <PropertyRow label={t('tickets.fields.priority')}>
          <PriorityBadge priority={detail.priority} />
        </PropertyRow>
        <PropertyRow label={t('tickets.fields.company')}>
          {detail.company?.name ?? <EmptyValue />}
        </PropertyRow>
        <PropertyRow label={t('tickets.fields.owner')}>
          {detail.owner?.name ?? <EmptyValue />}
        </PropertyRow>
        <PropertyRow label={t('tickets.fields.sla')}>
          <SlaBadge status={detail.sla.status} size='sm' />
        </PropertyRow>
      </PropertyCard>
      {page && refs && page.data.length > 0 ? (
        <Section title={t('supportInbox.body.recent')}>
          <ol className='flex flex-col gap-2'>
            {[...page.data].reverse().map((item) => {
              const actor = actorName(item, refs);
              const sentences =
                item.type === 'activity'
                  ? activitySentences(item, refs, actor, t, format)
                  : [
                      t('supportInbox.body.said', {
                        actor,
                        text: withFileNames(item.content ?? '').slice(0, 140),
                      }),
                    ];
              return (
                <li
                  key={item.id}
                  className='flex flex-col gap-0.5 text-sm text-muted-foreground'
                >
                  <span className='flex flex-wrap items-baseline justify-between gap-x-2'>
                    <span className='line-clamp-2 break-words text-foreground'>
                      {sentences.join(t('tickets.activity.separator'))}
                    </span>
                    <Hint
                      text={format.fullDateTime(item.at)}
                      render={<time dateTime={item.at} className='text-xs' />}
                    >
                      {format.dateTime(item.at)}
                    </Hint>
                  </span>
                </li>
              );
            })}
          </ol>
        </Section>
      ) : null}
      <OpenButton onOpen={onOpen} label={t('supportInbox.open.ticket')} />
    </div>
  );
}

/** The task types' body: the task's status, due time, owner and linked tickets. */
export function TaskBody({
  entry,
  onOpen,
}: InboxPartProps<null>): ReactElement {
  const { t } = useTranslation();
  const ticketFormat = useTicketFormat();
  const labels = usePropertyLabels();
  const id = subjectId(entry, 'task');
  const task = useObject<{ data: TaskDetail }>(
    'task',
    id,
    id ? `tasks/${encodeURIComponent(id)}` : null,
  );
  if (!id) return <MissingSubject />;
  if (task.error)
    return (
      <ObjectFailure
        error={task.error}
        kind='task'
        onRetry={() => void task.refetch()}
      />
    );
  const detail = task.data?.data;
  if (!detail) return <BodySkeleton />;
  return (
    <div className='flex flex-col gap-4'>
      <PropertyCard
        title={t('supportInbox.objects.task')}
        variant='inline'
        labels={labels}
      >
        <PropertyRow label={t('tasks.fields.status')}>
          <TaskStatusBadge status={detail.status} size='sm' />
        </PropertyRow>
        <PropertyRow label={t('tasks.fields.dueAt')}>
          {detail.dueAt ? (
            <Hint
              text={dueTitle(ticketFormat, detail.dueAt)}
              render={<time dateTime={detail.dueAt} />}
            >
              {dueText(ticketFormat, detail.dueAt)}
            </Hint>
          ) : (
            <EmptyValue />
          )}
        </PropertyRow>
        <PropertyRow label={t('tasks.fields.owner')}>
          {detail.owner?.name ?? <EmptyValue />}
        </PropertyRow>
        <PropertyRow label={t('tasks.fields.tickets')}>
          {detail.tickets.length === 0 ? (
            <EmptyValue />
          ) : (
            <span className='flex flex-col gap-1'>
              {detail.tickets.map((ticket) => (
                <RecordLink
                  key={ticket.id}
                  className='break-words'
                  to={`/tickets/everything/${encodeURIComponent(ticket.id)}`}
                >
                  {ticketFormat.number(ticket.number)} · {ticket.title}
                </RecordLink>
              ))}
            </span>
          )}
        </PropertyRow>
      </PropertyCard>
      <OpenButton onOpen={onOpen} label={t('supportInbox.open.task')} />
    </div>
  );
}

/** Service ending soon: the company's service term as it stands now (its end may have moved since the reminder). */
export function ServiceBody({
  entry,
  onOpen,
}: InboxPartProps<null>): ReactElement {
  const { t } = useTranslation();
  const date = useCalendarDate();
  const labels = usePropertyLabels();
  const data = dataOf(entry);
  const companyId =
    textAt(objectAt(data, 'company'), 'id') ??
    entry.notice?.subject?.id ??
    null;
  const termId = textAt(data, 'companyServiceId');
  const terms = useObject<{ data: readonly CompanyService[] }>(
    'companyServices',
    companyId,
    companyId && termId
      ? `companies/${encodeURIComponent(companyId)}/services`
      : null,
  );
  if (!companyId || !termId) return <MissingSubject />;
  if (terms.error)
    return (
      <ObjectFailure
        error={terms.error}
        kind='service'
        onRetry={() => void terms.refetch()}
      />
    );
  if (!terms.data) return <BodySkeleton />;
  const term = terms.data.data.find((item) => item.id === termId);
  if (!term)
    return (
      <ObjectFailure
        error={null}
        gone
        kind='service'
        onRetry={() => void terms.refetch()}
      />
    );
  return (
    <div className='flex flex-col gap-4'>
      <PropertyCard
        title={t('companyServices.field.service')}
        variant='inline'
        labels={labels}
      >
        <PropertyRow label={t('companies.fields.name')}>
          {nameAt(data, 'company') ?? <EmptyValue />}
        </PropertyRow>
        <PropertyRow label={t('companyServices.field.service')}>
          {term.service?.name ?? nameAt(data, 'service') ?? <EmptyValue />}
        </PropertyRow>
        <PropertyRow label={t('companyServices.field.startDate')}>
          {date(term.startDate)}
        </PropertyRow>
        <PropertyRow label={t('companyServices.field.endDate')}>
          {date(term.endDate)}
        </PropertyRow>
        <PropertyRow label={t('companyServices.field.status')}>
          <ServiceTermBadge status={term.status} />
        </PropertyRow>
      </PropertyCard>
      <OpenButton onOpen={onOpen} label={t('supportInbox.open.company')} />
    </div>
  );
}

/** A company's tickets jumped this week: the figures as they were when the week was summed up. */
export function CustomerSpikeBody({
  entry,
  onOpen,
}: InboxPartProps<null>): ReactElement {
  const { t } = useTranslation();
  const labels = usePropertyLabels();
  const data = dataOf(entry);
  return (
    <div className='flex flex-col gap-4'>
      <PropertyCard
        title={t('supportInbox.types.customerSpike.label')}
        variant='inline'
        labels={labels}
      >
        <PropertyRow label={t('companies.fields.name')}>
          {nameAt(data, 'company') ?? <EmptyValue />}
        </PropertyRow>
        <PropertyRow label={t('supportInbox.types.customerSpike.thisWeek')}>
          {numberAt(data, 'tickets') ?? <EmptyValue />}
        </PropertyRow>
        <PropertyRow label={t('supportInbox.types.customerSpike.usual')}>
          {numberAt(data, 'usual') ?? <EmptyValue />}
        </PropertyRow>
      </PropertyCard>
      <OpenButton onOpen={onOpen} label={t('supportInbox.open.company')} />
    </div>
  );
}

/** A group waits to be bound to a company: which one, and the way to its channel's settings. */
export function ChannelGroupBody({
  entry,
  onOpen,
}: InboxPartProps<null>): ReactElement {
  const { t } = useTranslation();
  const labels = usePropertyLabels();
  const data = dataOf(entry);
  const channel = typeof data.channel === 'string' ? data.channel : null;
  return (
    <div className='flex flex-col gap-4'>
      <PropertyCard
        title={t('supportInbox.types.channelGroupUnbound.label')}
        variant='inline'
        labels={labels}
      >
        {channel ? (
          <PropertyRow label={t('supportInbox.channelGroup.channel')}>
            {t(`tickets.source.${channel}`, { defaultValue: channel })}
          </PropertyRow>
        ) : null}
        <PropertyRow label={t('supportInbox.channelGroup.group')}>
          {typeof data.group === 'string' && data.group ? (
            data.group
          ) : (
            <EmptyValue />
          )}
        </PropertyRow>
      </PropertyCard>
      <p className='text-muted-foreground text-sm'>
        {t('supportInbox.types.channelGroupUnbound.sentence')}
      </p>
      <OpenButton onOpen={onOpen} label={t('supportInbox.open.channel')} />
    </div>
  );
}

/** An external document source could not be synced: which one, and the way to its settings. */
export function KnowledgeSyncBody({
  entry,
  onOpen,
}: InboxPartProps<null>): ReactElement {
  const { t } = useTranslation();
  const labels = usePropertyLabels();
  const data = dataOf(entry);
  return (
    <div className='flex flex-col gap-4'>
      <PropertyCard
        title={t('supportInbox.types.knowledgeSyncFailed.label')}
        variant='inline'
        labels={labels}
      >
        <PropertyRow label={t('knowledgeSources.fields.title')}>
          {nameAt(data, 'source') ?? <EmptyValue />}
        </PropertyRow>
      </PropertyCard>
      <p className='text-muted-foreground text-sm'>
        {t('supportInbox.types.knowledgeSyncFailed.sentence')}
      </p>
      <OpenButton onOpen={onOpen} label={t('supportInbox.open.sources')} />
    </div>
  );
}

/**
 * An approval waiting on the recipient: who it waits on, or what became of it since, what is asked and the approval's
 * particulars. It is decided on its own page, which the button opens.
 */
export function ApprovalRequestedBody({
  entry,
  onOpen,
}: InboxPartProps<null>): ReactElement {
  const { t } = useTranslation();
  const id = subjectId(entry, 'approval');
  const approval = useObject<{ data: ApprovalDetail }>(
    'approval',
    id,
    id ? `approvals/${encodeURIComponent(id)}` : null,
  );
  if (!id) return <MissingSubject />;
  if (approval.error)
    return (
      <ObjectFailure
        error={approval.error}
        kind='approval'
        onRetry={() => void approval.refetch()}
      />
    );
  const detail = approval.data?.data;
  if (!detail) return <BodySkeleton />;
  return (
    <div className='flex flex-col gap-4'>
      <Result approval={detail} />
      <Section title={t('approvals.fields.description')}>
        {detail.description?.trim() ? (
          <LongText lines={5}>
            <Markdown>{detail.description}</Markdown>
          </LongText>
        ) : (
          <p className='text-sm text-muted-foreground'>
            {t('approvals.detail.noDescription')}
          </p>
        )}
      </Section>
      <ApprovalInfoCard approval={detail} />
      <OpenButton onOpen={onOpen} label={t('supportInbox.approval.open')} />
    </div>
  );
}

/** Approval decided: the outcome with the approver's comment, and the approval's particulars. */
export function ApprovalDecidedBody({
  entry,
  onOpen,
}: InboxPartProps<null>): ReactElement {
  const { t } = useTranslation();
  const id = subjectId(entry, 'approval');
  const approval = useObject<{ data: ApprovalDetail }>(
    'approval',
    id,
    id ? `approvals/${encodeURIComponent(id)}` : null,
  );
  if (!id) return <MissingSubject />;
  if (approval.error)
    return (
      <ObjectFailure
        error={approval.error}
        kind='approval'
        onRetry={() => void approval.refetch()}
      />
    );
  const detail = approval.data?.data;
  if (!detail) return <BodySkeleton />;
  return (
    <div className='flex flex-col gap-4'>
      <Result approval={detail} />
      <ApprovalInfoCard approval={detail} />
      <OpenButton onOpen={onOpen} label={t('supportInbox.approval.open')} />
    </div>
  );
}

/** A comment on an approval: what was said, by whom, then the approval as the decided one shows it. */
export function ApprovalCommentedBody({
  entry,
  onOpen,
}: InboxPartProps<null>): ReactElement {
  const { t } = useTranslation();
  const id = subjectId(entry, 'approval');
  const approval = useObject<{ data: ApprovalDetail }>(
    'approval',
    id,
    id ? `approvals/${encodeURIComponent(id)}` : null,
  );
  if (!id) return <MissingSubject />;
  if (approval.error)
    return (
      <ObjectFailure
        error={approval.error}
        kind='approval'
        onRetry={() => void approval.refetch()}
      />
    );
  const detail = approval.data?.data;
  if (!detail) return <BodySkeleton />;
  return (
    <div className='flex flex-col gap-4'>
      <History approval={detail} />
      <ApprovalInfoCard approval={detail} />
      <OpenButton onOpen={onOpen} label={t('supportInbox.approval.open')} />
    </div>
  );
}
