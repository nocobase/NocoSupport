import { useApiClient, useToaster } from '@nocobase/app-client';
import { inboxKeys } from '@nocobase/app-plugin-notification-in-app/client/inbox';
import { useTranslation } from '@nocobase/i18n/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { InboxIcon, StampIcon } from 'lucide-react';
import {
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { InboxDetailHeader } from '#extensions/nocobase-inbox/inbox-detail';
import { relativeTime } from '#extensions/nocobase-inbox/model';
import { LongText } from '#components/long-text';
import { Markdown } from '#components/markdown';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { Skeleton } from '#components/ui/skeleton';
import { cn } from 'cn';

import { ApprovalStatusBadge } from '../support/badges.js';
import { statusOf } from '../support/errors.js';
import { LoadError } from '../support/load-error.js';
import { DetailSkeleton } from '../support/skeletons.js';
import {
  DecisionDialog,
  type TransitionHandlers,
} from '../support/approvals/detail/actions.js';
import { History, Section } from '../support/approvals/detail/parts.js';
import { useApprovalFormat } from '../support/approvals/format.js';
import type {
  ApprovalDetail,
  ApprovalSummary,
} from '../support/approvals/types.js';
import { APPROVAL_PARAM, DECISIONS_CAP, useDecisions } from './decisions.js';
import { ApprovalInfoCard } from './approval-info.js';
import { isToday, useClock, useWhen } from './when.js';

const HEADING_ID = 'support-inbox-decisions';
const TITLE_ID = 'support-inbox-approval-title';

/** Where an approval waiting on me opens as a page: Approvals › Assigned to me. */
function approvalPath(id: string): string {
  return `/approvals/approver/${encodeURIComponent(id)}`;
}

/**
 * Moves focus to a feed card once it can take it: after a decision, or back from the detail on a narrow screen, where
 * the list shows again only after the URL changed, and a closing dialog holds focus until it has gone. Tries for up to
 * a second.
 */
function focusCard(id: string, tries = 60): void {
  requestAnimationFrame(() => {
    const card = document.querySelector<HTMLElement>(
      `[data-inbox-feed-item="${CSS.escape(id)}"]`,
    );
    card?.focus();
    if (document.activeElement !== card && tries > 0) focusCard(id, tries - 1);
  });
}

/** The view tab the list shows, the place focus goes when no decision is left. */
function focusViewTab(): void {
  requestAnimationFrame(() =>
    document
      .querySelector<HTMLElement>(
        '[role="tablist"] [role="tab"][aria-selected="true"]',
      )
      ?.focus(),
  );
}

export function ApprovalsFeedList({
  items,
  selectedId,
  onSelect,
}: {
  readonly items: readonly ApprovalSummary[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const { query } = useDecisions();
  const total = query.data?.meta.total ?? items.length;
  return (
    <section aria-labelledby={HEADING_ID} className='space-y-1'>
      <h2
        id={HEADING_ID}
        className='flex items-center gap-2 text-xs font-medium tracking-wider text-muted-foreground uppercase'
      >
        {t('supportInbox.decisions.heading')}
        <span
          className='tabular-nums'
          aria-label={t('supportInbox.decisions.count', { count: total })}
        >
          {total}
        </span>
      </h2>
      <ul
        aria-labelledby={HEADING_ID}
        className='space-y-0.5'
        data-testid='support-inbox-decisions'
      >
        {items.map((item) => (
          <li key={item.id}>
            <FeedCard
              approval={item}
              selected={item.id === selectedId}
              onSelect={onSelect}
            />
          </li>
        ))}
      </ul>
      {total > items.length || total > DECISIONS_CAP ? (
        <p className='pt-1 text-xs text-muted-foreground'>
          <Link
            to='/approvals/approver'
            className='underline-offset-4 hover:underline'
          >
            {t('supportInbox.decisions.cap', { count: DECISIONS_CAP })}
          </Link>
        </p>
      ) : null}
    </section>
  );
}

/**
 * One waiting decision, shaped like the block's cards (inbox design §4.5): a waiting bar and icon in the theme's warning
 * colour, the approval's number and item, the time it was submitted, and one line of particulars. Click or Space
 * selects it; Enter opens the approval's page, as Enter on a notification card opens its route.
 */
function FeedCard({
  approval,
  selected,
  onSelect,
}: {
  readonly approval: ApprovalSummary;
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
}): ReactElement {
  const { t, i18n } = useTranslation();
  const format = useApprovalFormat();
  const navigate = useNavigate();
  const title = `${format.number(approval.number)} · ${format.itemName(approval.item)}`;
  const particulars = [
    approval.applicant?.name ?? t('approvals.detail.someone'),
    approval.amount === null ? null : format.amount(approval.amount),
  ].filter((part): part is string => part !== null);
  const at = approval.submittedAt ?? approval.updatedAt;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      void navigate(approvalPath(approval.id));
    }
  }

  return (
    <div
      data-selected={selected ? 'true' : undefined}
      className={cn(
        'group relative -mx-[calc(--spacing(3)+1px)] flex items-start gap-3 rounded-lg border border-transparent p-3 transition-[background-color,border-color] duration-200',
        selected ? 'bg-hover' : 'hover:bg-hover',
      )}
    >
      <span
        aria-hidden='true'
        className={cn(
          'absolute top-3 bottom-3 -left-px w-0.5 rounded-full',
          selected ? 'bg-primary' : 'bg-(--status-warning)',
        )}
      />
      <StampIcon
        aria-hidden='true'
        className='mt-0.5 size-4 shrink-0 text-(--status-warning)'
      />
      <Button
        variant='ghost'
        type='button'
        data-inbox-feed-item={approval.id}
        aria-current={selected ? 'true' : undefined}
        className="grid h-auto min-w-0 flex-1 cursor-pointer grid-cols-[minmax(0,1fr)] gap-1 rounded-none border-0 bg-transparent p-0 text-left font-normal whitespace-normal hover:bg-transparent active:translate-y-0 after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-none"
        onClick={() => onSelect(approval.id)}
        onKeyDown={onKeyDown}
      >
        <span className='flex min-w-0 items-baseline gap-1.5'>
          <span
            className='min-w-0 truncate text-sm font-semibold group-has-focus-visible:underline'
            title={title}
          >
            {title}
          </span>
          <time
            className='ml-auto shrink-0 text-xs text-muted-foreground tabular-nums'
            dateTime={at}
            title={format.fullDateTime(at)}
          >
            {relativeTime(at, i18n.language)}
          </time>
        </span>
        <span
          className='line-clamp-1 text-xs text-muted-foreground wrap-anywhere'
          title={[
            t('supportInbox.approval.label'),
            approval.ticket ? format.ticketNumber(approval.ticket.number) : '',
            ...particulars,
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          {t('supportInbox.approval.label')}
          {approval.ticket ? (
            <span className='font-mono'>
              {' '}
              {format.ticketNumber(approval.ticket.number)}
            </span>
          ) : null}
          {particulars.map((part) => ` · ${part}`).join('')}
        </span>
      </Button>
    </div>
  );
}

/**
 * The decision in the inbox's detail pane (inbox design §5): the block's header (kind, title linking to the approval's
 * page, who submitted it and when, its status and amount, Approve / Reject), then Description, Details and History as on the
 * approval's page. Deciding opens the approval page's own dialogs.
 */
export function ApprovalsFeedDetail({
  id,
  onBack,
}: {
  readonly id: string;
  readonly onBack: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const format = useApprovalFormat();
  const when = useWhen();
  const clock = useClock();
  const [, setParams] = useSearchParams();
  const { query: decisions } = useDecisions();
  const titleRef = useRef<HTMLDivElement>(null);
  const goneRef = useRef<HTMLDivElement>(null);
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
  const detail = useQuery({
    queryKey: [...inboxKeys.all, 'approval', id],
    queryFn: ({ signal }) =>
      api.request<{ data: ApprovalDetail }>({
        path: `approvals/${encodeURIComponent(id)}`,
        signal,
      }),
    retry: false,
  });
  const approval = detail.data?.data;
  const row = decisions.data?.data.find((item) => item.id === id);
  const shown = approval ?? row;
  const waiting = decisions.data?.data ?? [];

  /** Shows the decision after this one (else the one before), or none; focus follows (inbox design §5.4). */
  function moveOn(): void {
    const index = waiting.findIndex((item) => item.id === id);
    const others = waiting.filter((item) => item.id !== id);
    const next =
      index === -1 ? others[0] : (waiting[index + 1] ?? waiting[index - 1]);
    setParams(
      (params) => {
        const updated = new URLSearchParams(params);
        if (next) updated.set(APPROVAL_PARAM, next.id);
        else updated.delete(APPROVAL_PARAM);
        return updated;
      },
      { replace: true },
    );
    if (next) focusCard(next.id);
    else focusViewTab();
  }

  /** Back to the list on a narrow screen, with focus on the card this decision was opened from (inbox design §12.3). */
  function back(): void {
    onBack();
    focusCard(id);
  }

  function refreshAll(): void {
    void queryClient.invalidateQueries({ queryKey: inboxKeys.all });
  }

  function focusTitle(): void {
    requestAnimationFrame(() =>
      titleRef.current
        ?.querySelector<HTMLElement>('[data-slot="inbox-detail-link"]')
        ?.focus(),
    );
  }

  // Rebuilt every render, so they read this render's list and selection.
  const handlers: TransitionHandlers = {
    onDone: (transition) => {
      const number = format.number(shown?.number ?? 0);
      toaster.show({
        type: 'success',
        title: t(
          transition === 'reject'
            ? 'approvals.toast.rejected'
            : 'approvals.toast.approved',
          { number },
        ),
      });
      moveOn();
      refreshAll();
    },
    onChanged: () => {
      toaster.show({ type: 'info', title: t('approvals.toast.changed') });
      refreshAll();
      focusTitle();
    },
    onNotFound: () => {
      toaster.show({
        type: 'info',
        title: t('supportInbox.approval.goneToast', {
          number: format.number(shown?.number ?? 0),
        }),
      });
      moveOn();
      refreshAll();
    },
    onForbidden: () => {
      void detail.refetch();
      focusTitle();
    },
    onEdit: () => undefined,
  };

  const status = detail.error ? statusOf(detail.error) : undefined;

  if (status === 404)
    return (
      <div className='flex h-full items-center justify-center p-6'>
        <Empty className='min-h-48'>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <InboxIcon />
            </EmptyMedia>
            <div ref={goneRef} tabIndex={-1} className='outline-none'>
              <EmptyTitle>{t('supportInbox.approval.goneTitle')}</EmptyTitle>
            </div>
            <EmptyDescription>
              {t('supportInbox.approval.goneDescription')}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className='flex-row justify-center'>
            {waiting.some((item) => item.id !== id) ? (
              <Button variant='outline' size='sm' onClick={moveOn}>
                {t('supportInbox.approval.next')}
              </Button>
            ) : null}
            <Button
              variant='outline'
              size='sm'
              className='lg:hidden'
              onClick={back}
            >
              {t('supportInbox.approval.backToList')}
            </Button>
          </EmptyContent>
        </Empty>
        <FocusOnMount target={goneRef} />
      </div>
    );

  const decidable =
    approval?.status === 'pending' &&
    approval.isApprover &&
    approval.can.decide;
  let actions: ReactElement | null = null;
  if (!approval && !detail.error)
    actions = (
      <div
        role='status'
        aria-label={t('supportInbox.loading')}
        className='flex gap-2'
      >
        <Skeleton className='h-8 w-20' />
        <Skeleton className='h-8 w-20' />
      </div>
    );
  else if (approval && decidable)
    actions = (
      <div className='flex flex-wrap items-center gap-2'>
        <Button onClick={() => setDialog('approve')}>
          {t('approvals.actions.approve')}
        </Button>
        <Button variant='outline' onClick={() => setDialog('reject')}>
          {t('approvals.actions.reject')}
        </Button>
      </div>
    );
  else if (approval && approval.status !== 'pending')
    actions = (
      <p className='text-sm text-muted-foreground'>
        {t('supportInbox.approval.notWaiting', {
          status: t(`approvals.status.${approval.status}`),
        })}
        {approval.status === 'withdrawn'
          ? ` · ${t('approvals.detail.withdrawnLine', {
              name: approval.applicant?.name ?? t('approvals.detail.someone'),
              time: format.dateTime(approval.statusChangedAt),
            })}`
          : approval.status === 'approved' || approval.status === 'rejected'
            ? ` · ${t('approvals.detail.decidedLine', {
                name: approval.approver?.name ?? t('approvals.detail.someone'),
                time: format.dateTime(
                  approval.decidedAt ?? approval.statusChangedAt,
                ),
              })}`
            : ''}
      </p>
    );
  else if (approval)
    actions = (
      <p className='text-sm text-muted-foreground'>
        {t('supportInbox.approval.cannotDecide')}
      </p>
    );

  const submittedAt = shown?.submittedAt ?? null;
  const applicant = shown?.applicant?.name ?? t('approvals.detail.someone');
  const sentence = submittedAt
    ? isToday(submittedAt)
      ? t('supportInbox.approval.submittedToday', {
          applicant,
          time: clock(submittedAt),
        })
      : t('supportInbox.approval.submitted', {
          applicant,
          when: when(submittedAt),
        })
    : null;

  let body: ReactElement;
  if (status === 401) body = <SessionExpiredAlert />;
  else if (status === 403)
    body = (
      <Alert variant='destructive'>
        <AlertDescription>
          {t('supportInbox.approval.forbidden')}
        </AlertDescription>
      </Alert>
    );
  else if (detail.error)
    body = (
      <LoadError error={detail.error} onRetry={() => void detail.refetch()} />
    );
  else if (!approval)
    body = (
      <div className='flex flex-col gap-4'>
        <div
          role='status'
          aria-label={t('supportInbox.loading')}
          className='flex flex-col gap-2 rounded-lg border p-4'
        >
          <Skeleton className='h-4 w-24' />
          <Skeleton className='h-4 w-full' />
          <Skeleton className='h-4 w-2/3' />
        </div>
        <div className='rounded-lg border p-4'>
          <DetailSkeleton rows={5} />
        </div>
      </div>
    );
  else
    body = (
      <div className='flex flex-col gap-4'>
        <Section title={t('approvals.fields.description')}>
          {approval.description?.trim() ? (
            <LongText lines={5}>
              <Markdown>{approval.description}</Markdown>
            </LongText>
          ) : (
            <p className='text-sm text-muted-foreground'>
              {t('approvals.detail.noDescription')}
            </p>
          )}
        </Section>
        <ApprovalInfoCard approval={approval} />
        <History approval={approval} />
      </div>
    );

  const title = shown ? (
    `${format.number(shown.number)} · ${format.itemName(shown.item)}`
  ) : (
    <Skeleton className='h-6 w-48' />
  );

  return (
    <article
      className='flex min-h-full flex-col'
      aria-labelledby={TITLE_ID}
      data-testid='support-inbox-approval'
    >
      <div ref={titleRef}>
        <InboxDetailHeader
          titleId={TITLE_ID}
          icon={
            <StampIcon
              aria-hidden='true'
              className='size-4 shrink-0 text-(--status-warning)'
            />
          }
          kind={t('supportInbox.approval.label')}
          title={title}
          href={shown ? approvalPath(id) : null}
          openLabel={t('supportInbox.approval.open')}
          onOpen={() => void navigate(approvalPath(id))}
          sentence={
            sentence ?? (shown ? null : <Skeleton className='h-4 w-40' />)
          }
          meta={
            shown ? (
              <>
                <ApprovalStatusBadge status={shown.status} size='sm' />
                {shown.amount !== null ? (
                  <span className='tabular-nums'>
                    {t('supportInbox.approval.amount', {
                      amount: format.amount(shown.amount),
                    })}
                  </span>
                ) : null}
              </>
            ) : null
          }
          actions={actions}
          onBack={back}
          backLabel={t('supportInbox.approval.backToList')}
        />
      </div>
      <div className='flex flex-1 flex-col gap-6 p-5 md:px-6'>{body}</div>
      {approval ? (
        <>
          <DecisionDialog
            key={`approve-${dialog === 'approve'}`}
            approval={approval}
            decision='approve'
            open={dialog === 'approve'}
            onClose={() => setDialog(null)}
            handlers={handlers}
          />
          <DecisionDialog
            key={`reject-${dialog === 'reject'}`}
            approval={approval}
            decision='reject'
            open={dialog === 'reject'}
            onClose={() => setDialog(null)}
            handlers={handlers}
          />
        </>
      ) : null}
    </article>
  );
}

/** Moves focus to `target` once it renders: the gone state replaces what had focus. */
function FocusOnMount({
  target,
}: {
  readonly target: RefObject<HTMLElement | null>;
}): null {
  useEffect(() => {
    target.current?.focus();
  }, [target]);
  return null;
}
