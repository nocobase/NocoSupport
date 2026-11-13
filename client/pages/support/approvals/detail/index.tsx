import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { inboxKeys } from '@nocobase/app-plugin-notification-in-app/client/inbox';
import { useTranslation } from '@nocobase/i18n/client';
import { useQueryClient } from '@tanstack/react-query';
import {
  CopyPlusIcon,
  LinkIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';

import { BackButton } from '#components/back-button';
import { LongText } from '#components/long-text';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { PropertyCard, PropertyRow } from '#components/property-fields';
import { RecordLink } from '#components/record-link';
import { RouteChildPage } from '#components/route-child-page';
import { Alert, AlertAction, AlertDescription } from '#components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { useListData } from '#hooks/use-list-data';

import { EmptyValue } from '../../empty-value.js';

import { ApprovalStatusBadge } from '../../badges.js';
import { reasonOf, statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useTicketLifecycle } from '../../tickets/options.js';
import { RefreshButton } from '../../tickets/refresh-button.js';
import { usePropertyLabels } from '../../use-property-labels.js';
import { EntryFiles } from '../../attachments/entry-files.js';
import { EntryMarkdown } from '../../attachments/entry-markdown.js';
import { filesOutsideText } from '../../attachments/inline-files.js';
import { useApprovalFormat } from '../format.js';
import {
  soleApprover,
  APPROVAL_LIFECYCLE,
  type ApprovalDetail,
  type ApprovalPageOutletContext,
  type ApprovalsOutletContext,
  type ApprovalTransition,
  isApplicantState,
} from '../types.js';
import {
  DecisionDialog,
  SubmitConfirm,
  type TransitionHandlers,
  WithdrawConfirm,
} from './actions.js';
import { ApproverValue, History, Result, Section } from './parts.js';

const STATUS_ID = 'approval-status';

/**
 * Route `:approvalId` under every view that opens an approval (the approvals views, a ticket page): the approval's
 * own page, covering that view (design §3.3). Single approver: a decision records the outcome and executes nothing.
 */
export default function ApprovalPage(): ReactElement {
  const { approvalId = '' } = useParams();
  return <ApprovalPageContent key={approvalId} approvalId={approvalId} />;
}

type Dialog = 'submit' | 'approve' | 'reject' | 'withdraw' | null;

function ApprovalPageContent({
  approvalId,
}: {
  readonly approvalId: string;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const format = useApprovalFormat();
  const labels = usePropertyLabels();
  const parent = useOutletContext<ApprovalsOutletContext | undefined>();
  const reloadView = parent?.reload;
  const nested = parent?.nested === true;

  const request = useListData<{ data: ApprovalDetail }>(
    `approvals/${encodeURIComponent(approvalId)}`,
  );
  const { reload: reloadApproval, replaceData } = request;
  const [gone, setGone] = useState(false);
  const notFound = gone || statusOf(request.error) === 404;
  const approval = notFound ? undefined : request.data?.data;
  const lifecycle = useTicketLifecycle(APPROVAL_LIFECYCLE, approvalId);

  useEffect(() => {
    if (statusOf(request.error) === 404) reloadView?.();
  }, [request.error, reloadView]);

  const refreshAll = useCallback(() => {
    reloadApproval();
    reloadView?.();
  }, [reloadApproval, reloadView]);

  // Someone else moved it on: the polled lifecycle view is ahead of the page (as the task page).
  const polledVersion = lifecycle.view?.version ?? null;
  const shownVersion = approval?.version;
  useEffect(() => {
    if (
      polledVersion !== null &&
      shownVersion !== undefined &&
      polledVersion > shownVersion
    )
      refreshAll();
  }, [polledVersion, shownVersion, refreshAll]);

  const [titleElement, setTitleElement] = useState<HTMLSpanElement | null>(
    null,
  );
  const focusTitle = useCallback(() => {
    requestAnimationFrame(() => titleElement?.focus());
    window.setTimeout(() => {
      if (document.activeElement === document.body) titleElement?.focus();
    }, 400);
  }, [titleElement]);
  const focusOnLoad =
    (location.state as { focusTitle?: boolean } | null)?.focusTitle === true;
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!focusOnLoad || focusedRef.current || !approval || !titleElement)
      return;
    focusedRef.current = true;
    titleElement.focus();
  }, [focusOnLoad, approval, titleElement]);
  // The pressed action is gone with the old status: the status takes the focus (A6).
  const focusStatus = useCallback(() => {
    const focus = (): void => document.getElementById(STATUS_ID)?.focus();
    requestAnimationFrame(focus);
    window.setTimeout(() => {
      if (document.activeElement === document.body) focus();
    }, 400);
  }, []);

  const notFoundRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (gone) notFoundRef.current?.focus();
  }, [gone]);

  const onSaved = useCallback(
    (saved: ApprovalDetail) => {
      replaceData({ data: saved });
      reloadView?.();
    },
    [replaceData, reloadView],
  );
  const onNotFound = useCallback(() => {
    setGone(true);
    reloadView?.();
  }, [reloadView]);

  const [dialog, setDialog] = useState<Dialog>(null);
  const handlers = useMemo<TransitionHandlers>(
    () => ({
      onDone: (transition: ApprovalTransition) => {
        const number = format.number(request.data?.data.number ?? 0);
        // The inbox's Needs my decision and the sidebar count read the approver's queue (inbox design §3).
        void queryClient.invalidateQueries({ queryKey: inboxKeys.all });
        void api
          .request<{ data: ApprovalDetail }>({
            path: `approvals/${encodeURIComponent(approvalId)}`,
          })
          .then(
            ({ data }) => {
              replaceData({ data });
              toaster.show({
                type: 'success',
                title:
                  transition === 'submit'
                    ? data.approver
                      ? t('approvals.toast.submitted', {
                          number,
                          name: data.approver.name,
                        })
                      : t('approvals.toast.submittedNoName', { number })
                    : t(
                        `approvals.toast.${transition === 'approve' ? 'approved' : transition === 'reject' ? 'rejected' : 'withdrawn'}`,
                        { number },
                      ),
              });
            },
            () => {
              reloadApproval();
              toaster.show({
                type: 'success',
                title:
                  transition === 'submit'
                    ? t('approvals.toast.submittedNoName', { number })
                    : t(
                        `approvals.toast.${transition === 'approve' ? 'approved' : transition === 'reject' ? 'rejected' : 'withdrawn'}`,
                        { number },
                      ),
              });
            },
          );
        reloadView?.();
        focusStatus();
      },
      onChanged: () => {
        toaster.show({ type: 'info', title: t('approvals.toast.changed') });
        refreshAll();
        focusStatus();
      },
      onNotFound,
      onForbidden: refreshAll,
      onEdit: () =>
        void navigate({ pathname: 'edit', search: location.search }),
    }),
    [
      api,
      approvalId,
      format,
      focusStatus,
      location.search,
      navigate,
      onNotFound,
      queryClient,
      refreshAll,
      reloadApproval,
      reloadView,
      replaceData,
      request.data,
      t,
      toaster,
    ],
  );

  const outletContext = useMemo<ApprovalPageOutletContext | undefined>(
    () =>
      approval
        ? {
            approval,
            onSaved,
            onNotFound,
            focusTitle,
            reload: refreshAll,
            nested: true,
            view: parent,
          }
        : undefined,
    [approval, onSaved, onNotFound, focusTitle, refreshAll, parent],
  );

  // Delete (drafts): confirmed first; the page then closes to the view it covers (design §3.7).
  const [deleting, setDeleting] = useState<'confirm' | 'busy' | null>(null);
  const [deleteError, setDeleteError] = useState<string>();
  async function remove(): Promise<void> {
    if (!approval) return;
    const number = format.number(approval.number);
    setDeleting('busy');
    setDeleteError(undefined);
    const leave = (message: string): void => {
      toaster.show({ type: 'success', title: message });
      reloadView?.();
      setDeleting(null);
      void navigate(
        { pathname: '..', search: location.search },
        { relative: 'route', replace: true },
      );
      parent?.focusAfterApprovalDelete?.();
    };
    try {
      await api.request({
        path: `approvals/${encodeURIComponent(approval.id)}`,
        method: 'DELETE',
      });
      leave(t('approvals.delete.done', { number }));
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status === 404) leave(t('approvals.delete.gone', { number }));
      else if (reasonOf(error) === 'APPROVAL_NOT_DRAFT') {
        setDeleting('confirm');
        setDeleteError(t('approvals.delete.notDraft'));
        reloadApproval();
      } else if (status === undefined || status >= 500) {
        // DELETE takes no key: an unknown outcome is settled by reading the approval again (design §3.12).
        try {
          await api.request({
            path: `approvals/${encodeURIComponent(approval.id)}`,
          });
          setDeleting('confirm');
          setDeleteError(t('approvals.delete.failed'));
        } catch (again: unknown) {
          if (statusOf(again) === 404)
            leave(t('approvals.delete.done', { number }));
          else {
            setDeleting('confirm');
            setDeleteError(t('approvals.delete.failed'));
          }
        }
      } else {
        setDeleting('confirm');
        setDeleteError(
          status === 403
            ? t('support.deleteError.forbidden')
            : t('approvals.delete.failed'),
        );
      }
    }
  }

  let body: ReactElement;
  if (notFound || (request.error && !approval)) {
    const forbidden = statusOf(request.error) === 403;
    body = (
      <LoadError
        ref={notFoundRef}
        error={notFound || forbidden ? undefined : request.error}
        notFound={notFound || forbidden}
        notFoundMessage={
          forbidden
            ? t('approvals.error.forbidden')
            : t('approvals.error.notFound')
        }
        onRetry={reloadApproval}
        notFoundAction={
          <Button
            variant='outline'
            size='sm'
            nativeButton={false}
            render={
              <Link
                replace
                to={{ pathname: '..', search: location.search }}
                relative='route'
              />
            }
          >
            {t('navigation.back')}
          </Button>
        }
      />
    );
  } else if (!approval) {
    body = (
      <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]'>
        <div
          role='status'
          aria-label={t('status.loading')}
          className='flex flex-col gap-3'
        >
          <Skeleton className='h-24 w-full' />
          <Skeleton className='h-5 w-2/3' />
          <Skeleton className='h-24 w-full' />
        </div>
        <div className='rounded-lg border p-4'>
          <DetailSkeleton />
        </div>
      </div>
    );
  } else {
    const outsideText = filesOutsideText(
      approval.files,
      approval.description ?? '',
    );
    body = (
      <div className='flex flex-col gap-4'>
        {request.error ? (
          // A reload of the approval on screen failed: it stays, said to be possibly out of date (design §3.3).
          <Alert variant='destructive'>
            <AlertDescription>
              {t('approvals.detail.reloadFailed')}
            </AlertDescription>
            <AlertAction>
              <Button variant='outline' size='sm' onClick={reloadApproval}>
                {t('status.retry')}
              </Button>
            </AlertAction>
          </Alert>
        ) : null}
        <div className='grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]'>
          <div className='flex min-w-0 flex-col gap-4'>
            <Section title={t('approvals.fields.description')}>
              {approval.description?.trim() ? (
                <LongText lines={5}>
                  <EntryMarkdown files={approval.files}>
                    {approval.description}
                  </EntryMarkdown>
                </LongText>
              ) : (
                <p className='text-sm text-muted-foreground'>
                  {t('approvals.detail.noDescription')}
                </p>
              )}
            </Section>
            {/* The files the description does not show where it writes about them. */}
            {outsideText?.length ? (
              <Section title={t('attachments.labels.title')}>
                <div className='flex flex-col gap-2'>
                  <EntryFiles files={outsideText} />
                  {isApplicantState(approval.status) && approval.can.edit ? (
                    <p className='text-sm text-muted-foreground'>
                      {t('approvals.files.draftHint')}
                    </p>
                  ) : null}
                </div>
              </Section>
            ) : null}
            <Result approval={approval} />
            <History approval={approval} />
          </div>
          <PropertyCard
            title={t('approvals.detail.info')}
            variant='inline'
            labels={labels}
          >
            <PropertyRow label={t('approvals.fields.item')}>
              {format.itemName(approval.item)}
            </PropertyRow>
            <PropertyRow label={t('approvals.fields.amount')}>
              <span className='tabular-nums'>
                {approval.amount === null ? (
                  <EmptyValue />
                ) : (
                  format.amount(approval.amount)
                )}
              </span>
            </PropertyRow>
            <PropertyRow label={t('approvals.fields.ticket')}>
              {approval.ticket ? (
                approval.ticket.canOpen && !nested ? (
                  <RecordLink
                    className='break-words'
                    to={{
                      pathname: `tickets/${encodeURIComponent(approval.ticket.id)}`,
                      search: location.search,
                    }}
                  >
                    {format.ticketNumber(approval.ticket.number)} ·{' '}
                    {approval.ticket.title}
                  </RecordLink>
                ) : (
                  <span className='break-words'>
                    {format.ticketNumber(approval.ticket.number)} ·{' '}
                    {approval.ticket.title}
                  </span>
                )
              ) : (
                <EmptyValue />
              )}
            </PropertyRow>
            <PropertyRow label={t('approvals.fields.applicant')}>
              {approval.applicant?.name ?? <EmptyValue />}
            </PropertyRow>
            <PropertyRow label={t('approvals.fields.approver')}>
              <ApproverValue approval={approval} />
            </PropertyRow>
            {/* The ticket's owner now: the approval has no owner of its own. */}
            <PropertyRow label={t('approvals.fields.owner')}>
              {approval.ticket?.owner?.name ?? <EmptyValue />}
            </PropertyRow>
            <PropertyRow label={t('approvals.fields.submittedAt')}>
              {approval.submittedAt ? (
                <time
                  dateTime={approval.submittedAt}
                  title={format.fullDateTime(approval.submittedAt)}
                >
                  {format.dateTime(approval.submittedAt)}
                </time>
              ) : (
                <EmptyValue />
              )}
            </PropertyRow>
            <PropertyRow label={t('approvals.fields.decidedAt')}>
              {approval.decidedAt ? (
                <time
                  dateTime={approval.decidedAt}
                  title={format.fullDateTime(approval.decidedAt)}
                >
                  {format.dateTime(approval.decidedAt)}
                </time>
              ) : (
                <EmptyValue />
              )}
            </PropertyRow>
          </PropertyCard>
        </div>
      </div>
    );
  }

  const description = approval ? (
    <span className='flex flex-col gap-2'>
      <span className='flex flex-wrap items-center gap-2'>
        <ApprovalStatusBadge
          id={STATUS_ID}
          tabIndex={-1}
          status={approval.status}
          size='sm'
          className='outline-none focus-visible:ring-2 focus-visible:ring-ring/50'
        />
      </span>
      <span>
        {approval.applicant
          ? t('approvals.detail.startedLine', {
              name: approval.applicant.name,
              time: format.dateTime(approval.createdAt),
            })
          : t('approvals.detail.startedLineNoName', {
              time: format.dateTime(approval.createdAt),
            })}
      </span>
    </span>
  ) : undefined;

  const allowed = (name: string) =>
    approval?.available.some(
      (transition) => transition.name === name && transition.allowed,
    ) ?? false;
  const submitGap = approval
    ? !approval.description?.trim()
      ? t('approvals.submitBlocked.description')
      : !(
            (approval.approverSource === 'manual' && approval.approver) ||
            soleApprover(approval.approverChoices)
          )
        ? t('approvals.submitBlocked.approver')
        : undefined
    : undefined;

  const headerActions = approval ? (
    <>
      {/* A draft submitted, or one withdrawn submitted again. */}
      {isApplicantState(approval.status) && approval.can.submit ? (
        submitGap ? (
          <Tooltip>
            <TooltipTrigger render={<span tabIndex={0} />}>
              <Button disabled>{t('approvals.actions.submit')}</Button>
            </TooltipTrigger>
            <TooltipContent>{submitGap}</TooltipContent>
          </Tooltip>
        ) : (
          <Button onClick={() => setDialog('submit')}>
            {t('approvals.actions.submit')}
          </Button>
        )
      ) : null}
      {approval.status === 'pending' && approval.can.decide ? (
        <>
          {allowed('approve') ? (
            <Button onClick={() => setDialog('approve')}>
              {t('approvals.actions.approve')}
            </Button>
          ) : null}
          {allowed('reject') ? (
            <Button variant='outline' onClick={() => setDialog('reject')}>
              {t('approvals.actions.reject')}
            </Button>
          ) : null}
        </>
      ) : null}
      {approval.status === 'pending' && approval.can.withdraw ? (
        <Button variant='outline' onClick={() => setDialog('withdraw')}>
          {t('approvals.actions.withdraw')}
        </Button>
      ) : null}
      {approval.can.copy ? (
        <Button
          variant='outline'
          nativeButton={false}
          render={<Link to={{ pathname: 'copy', search: location.search }} />}
        >
          <CopyPlusIcon data-icon='inline-start' />
          {t('approvals.actions.copy')}
        </Button>
      ) : null}
      <RefreshButton loading={request.loading} onRefresh={refreshAll} />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant='outline'
              size='icon'
              aria-label={t('support.actions.moreActions')}
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-auto min-w-40'>
          <DropdownMenuGroup>
            {approval.can.edit ? (
              <DropdownMenuItem
                onClick={() =>
                  void navigate({ pathname: 'edit', search: location.search })
                }
              >
                <PencilIcon />
                {t('support.actions.edit')}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              onClick={() => {
                void copyText(window.location.href).then((copied) =>
                  toaster.show(
                    copied
                      ? {
                          type: 'success',
                          title: t('approvals.toast.linkCopied'),
                        }
                      : { type: 'error', title: t('support.copyFailed') },
                  ),
                );
              }}
            >
              <LinkIcon />
              {t('tickets.detail.copyLink')}
            </DropdownMenuItem>
          </DropdownMenuGroup>
          {approval.can.delete ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant='destructive'
                  onClick={() => {
                    setDeleteError(undefined);
                    setDeleting('confirm');
                  }}
                >
                  <Trash2Icon />
                  {t('support.actions.delete')}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  ) : undefined;

  return (
    <>
      <RouteChildPage>
        <PageContainer>
          <PageHeader
            // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
            back={<BackButton />}
            title={
              <span
                ref={setTitleElement}
                tabIndex={-1}
                className='rounded-sm break-words outline-none focus-visible:ring-2 focus-visible:ring-ring/50'
              >
                {approval ? (
                  `${format.number(approval.number)} · ${format.itemName(approval.item)}`
                ) : notFound || request.error ? (
                  t('approvals.detail.title')
                ) : (
                  <Skeleton className='inline-block h-8 w-64 align-middle' />
                )}
              </span>
            }
            description={description}
            actions={headerActions}
          />
          {body}
        </PageContainer>
      </RouteChildPage>
      {approval ? (
        <>
          {dialog === 'submit' ? (
            <SubmitConfirm
              approval={approval}
              onClose={() => setDialog(null)}
              handlers={handlers}
            />
          ) : null}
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
          <WithdrawConfirm
            approval={approval}
            open={dialog === 'withdraw'}
            onClose={() => setDialog(null)}
            handlers={handlers}
          />
          <AlertDialog
            open={deleting !== null}
            onOpenChange={(open) => {
              if (!open && deleting !== 'busy') setDeleting(null);
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {t('approvals.delete.title', {
                    number: format.number(approval.number),
                  })}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {t('approvals.delete.description')}
                </AlertDialogDescription>
              </AlertDialogHeader>
              {deleteError ? (
                <p role='alert' className='text-sm text-destructive'>
                  {deleteError}
                </p>
              ) : null}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting === 'busy'}>
                  {t('actions.cancel')}
                </AlertDialogCancel>
                <Button
                  variant='destructive'
                  disabled={deleting === 'busy'}
                  focusableWhenDisabled
                  onClick={() => void remove()}
                >
                  {deleting === 'busy' ? (
                    <Spinner data-icon='inline-start' />
                  ) : null}
                  {t('support.actions.delete')}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      ) : null}
      {/* The edit and copy dialogs, and the ticket's page, stack on this page (I9). */}
      {outletContext ? <Outlet context={outletContext} /> : null}
    </>
  );
}
