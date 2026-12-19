import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { inboxKeys } from '@nocobase/app-plugin-notification-in-app/client/inbox';
import { useTranslation } from '@nocobase/i18n/client';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeftRightIcon,
  CheckIcon,
  LinkIcon,
  MoreHorizontalIcon,
  PencilIcon,
  SendIcon,
  Trash2Icon,
  Undo2Icon,
  XIcon,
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
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { PropertyCard, PropertyRow } from '#components/property-fields';
import { RecordLink } from '#components/record-link';
import { RouteChildPage } from '#components/route-child-page';
import { RouteDrawer } from '#components/route-drawer';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { cn } from 'cn';
import { useListData } from '#hooks/use-list-data';
import { useMediaQuery } from '#hooks/use-media-query';
import { useTitleAway } from '#hooks/use-title-away';

import { ApprovalStatusMark } from '../../badges.js';
import { SIDE_CARD_ACTION, SideCard } from '../../tasks/side-card.js';
import {
  ASIDE,
  COLUMNS,
  COLUMNS_IN_DRAWER,
  COMPOSER_FOOT,
  COMPOSER_FOOT_PINNED,
  PINNED_COLUMNS,
  PINNED_GROW,
  PINNED_PAGE,
  CONVERSATION,
  CONVERSATION_HEAD,
  MIDDLE,
  MIDDLE_EDGES,
} from '../../tickets/detail/layout.js';
import { allTicketsLink } from '../../tickets/all-tickets-link.js';
import { SubstatusIcon } from '../../tickets/substatus-icon.js';
import { useTicketFormat } from '../../tickets/format.js';
import { CompanyLogo } from '../../companies/company-logo.js';
import { RelativeTime } from '../../relative-time.js';
import { reasonOf, statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useTicketLifecycle } from '../../tickets/options.js';
import { usePropertyLabels } from '../../use-property-labels.js';
import { useApprovalsChanged } from '../../live.js';
import { EntryFiles } from '../../attachments/entry-files.js';
import { filesOutsideText } from '../../attachments/inline-files.js';
import { useApprovalFormat } from '../format.js';
import {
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
import { ApprovalComposer } from './composer.js';
import { DetailsToggle, RecordPhoneBar } from '../../record-phone-bar.js';
import { ApprovalDescription } from './description.js';
import { History, PersonValue, Result, Section } from './parts.js';
import { ApprovalItemAndApprover } from './properties.js';
import { Hint } from '#components/hint';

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
  // On its own page below lg, as a ticket's: what it says or the side column, one at a time, by the Details button, and
  // a bar held at the top, with the title's first line once it has scrolled away. A drawer over a ticket keeps the
  // two under each other.
  const wide = useMediaQuery('(min-width: 1024px)');
  const [pane, setPane] = useState<'body' | 'details'>('body');
  const headRef = useRef<HTMLDivElement>(null);
  const titleAway = useTitleAway(
    headRef,
    !wide && !nested && approval !== undefined,
  );
  const lifecycle = useTicketLifecycle(APPROVAL_LIFECYCLE, approvalId);

  useEffect(() => {
    if (statusOf(request.error) === 404) reloadView?.();
  }, [request.error, reloadView]);

  const refreshAll = useCallback(() => {
    reloadApproval();
    reloadView?.();
  }, [reloadApproval, reloadView]);

  // Changed by someone else (edited, decided, commented on): the page reads it again at once, as a task's does.
  useApprovalsChanged((ids) => {
    if (ids.length > 0 && !ids.includes(approvalId)) return;
    reloadApproval();
  });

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

  async function confirmDeletion(id: string) {
    try {
      await api.request({ path: `approvals/${encodeURIComponent(id)}` });
      return false;
    } catch (error: unknown) {
      return statusOf(error) === 404;
    }
  }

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
        if (await confirmDeletion(approval.id))
          leave(t('approvals.delete.done', { number }));
        else {
          setDeleting('confirm');
          setDeleteError(t('approvals.delete.failed'));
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

  function renderBody() {
    if (notFound || (request.error && !approval)) {
      const forbidden = statusOf(request.error) === 403;
      return (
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
      return (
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
    }
    return renderApproval(approval);
  }

  function renderApproval(approval: ApprovalDetail) {
    const outsideText = filesOutsideText(
      approval.files,
      approval.description ?? '',
    );
    return (
      // A rule between the parts, as on a task's page.
      <div className='flex flex-col gap-4 [&>section+section]:border-t [&>section+section]:pt-4'>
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
        {/* As a task's page reads: a heading over each part, no cards. */}
        <Section title={t('approvals.fields.description')} framed={false}>
          {/* Edited in place while its applicant may still change it, as a task's description is. */}
          <ApprovalDescription
            approval={approval}
            editable={isApplicantState(approval.status) && approval.can.edit}
            onSaved={onSaved}
            onNotFound={onNotFound}
          />
        </Section>
        {/* The files the description does not show where it writes about them. */}
        {outsideText?.length ? (
          <Section title={t('attachments.labels.title')} framed={false}>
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
        <Result approval={approval} framed={false} />
        <History approval={approval} framed={false} resultShown />
      </div>
    );
  }
  const body = renderBody();
  // The side column, as a task's: its properties, then its ticket.
  function renderSide() {
    return approval ? (
      <>
        <PropertyCard
          title={t('approvals.detail.info')}
          variant='inline'
          labels={labels}
          framed={false}
        >
          <PropertyRow label={t('approvals.fields.status')}>
            {/* The focus target after a decision (design §3.4). */}
            <span
              id={STATUS_ID}
              tabIndex={-1}
              className='inline-flex items-center gap-2 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50'
            >
              <ApprovalStatusMark status={approval.status} decorative />
              {t(`approvals.status.${approval.status}`)}
            </span>
          </PropertyRow>
          {/* Its item and who decides, edited in place while the applicant may still change it, as a task's owner. */}
          <ApprovalItemAndApprover
            approval={approval}
            editable={isApplicantState(approval.status) && approval.can.edit}
            onSaved={onSaved}
            onNotFound={onNotFound}
          />
          {/* The ticket's owner now: the approval has no owner of its own. */}
          <PropertyRow label={t('approvals.fields.owner')}>
            <PersonValue person={approval.ticket?.owner ?? null} />
          </PropertyRow>
          {/* Set by what happens to it, not by anyone: shown once it has been submitted, once decided. */}
          {approval.submittedAt ? (
            <PropertyRow label={t('approvals.fields.submittedAt')}>
              <Hint
                text={format.fullDateTime(approval.submittedAt)}
                render={<time dateTime={approval.submittedAt} />}
              >
                {format.dateTime(approval.submittedAt)}
              </Hint>
            </PropertyRow>
          ) : null}
          {approval.decidedAt ? (
            <PropertyRow label={t('approvals.fields.decidedAt')}>
              <Hint
                text={format.fullDateTime(approval.decidedAt)}
                render={<time dateTime={approval.decidedAt} />}
              >
                {format.dateTime(approval.decidedAt)}
              </Hint>
            </PropertyRow>
          ) : null}
          {/* Who wrote it down and when, last, as a task's page closes its properties. */}
          <PropertyRow label={t('approvals.fields.applicant')}>
            <PersonValue person={approval.applicant} />
          </PropertyRow>
          <PropertyRow label={t('approvals.fields.createdAt')}>
            <Hint
              text={format.fullDateTime(approval.createdAt)}
              render={<time dateTime={approval.createdAt} />}
            >
              {format.dateTime(approval.createdAt)}
            </Hint>
          </PropertyRow>
        </PropertyCard>
        {approval.ticket ? (
          <SideCard
            title={t('approvals.fields.ticket')}
            framed={false}
            // A draft moves to another ticket, in a dialog as a task's tickets are linked; one withdrawn stays where its
            // history is.
            actions={
              approval.status === 'draft' && approval.can.edit ? (
                <Button
                  variant='ghost'
                  size='xs'
                  className={SIDE_CARD_ACTION}
                  nativeButton={false}
                  render={
                    <Link
                      to={{
                        pathname: 'change-ticket',
                        search: location.search,
                      }}
                    />
                  }
                >
                  <ArrowLeftRightIcon data-icon='inline-start' />
                  {t('approvals.detail.changeTicketShort')}
                </Button>
              ) : undefined
            }
          >
            <LinkedTicket ticket={approval.ticket} nested={nested} />
          </SideCard>
        ) : null}
      </>
    ) : null;
  }

  const allowed = (name: string) =>
    approval?.available.some(
      (transition) => transition.name === name && transition.allowed,
    ) ?? false;
  // Only a description holds it back: the approver is confirmed, or picked, in the submission's own dialog.
  const submitGap =
    approval && !approval.description?.trim()
      ? t('approvals.submitBlocked.description')
      : undefined;

  // Below lg its own page has the phone's bar, where the actions are small and the number already said.
  const phoneBarShown = !nested && !wide;

  function renderSubmit() {
    return submitGap ? (
      <Tooltip>
        <TooltipTrigger render={<span tabIndex={0} />}>
          <Button disabled>
            <SendIcon data-icon='inline-start' />
            {t('approvals.actions.submit')}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{submitGap}</TooltipContent>
      </Tooltip>
    ) : (
      <Button onClick={() => setDialog('submit')}>
        <SendIcon data-icon='inline-start' />
        {t('approvals.actions.submit')}
      </Button>
    );
  }

  function renderDecisions() {
    return (
      <>
        {allowed('approve') ? (
          <Button
            size={phoneBarShown ? 'sm' : 'default'}
            onClick={() => setDialog('approve')}
          >
            <CheckIcon data-icon='inline-start' />
            {t('approvals.actions.approve')}
          </Button>
        ) : null}
        {allowed('reject') ? (
          <Button
            size={phoneBarShown ? 'sm' : 'default'}
            variant='outline'
            onClick={() => setDialog('reject')}
          >
            <XIcon data-icon='inline-start' />
            {t('approvals.actions.reject')}
          </Button>
        ) : null}
      </>
    );
  }

  function renderHeaderActions() {
    if (!approval) return null;
    return (
      <>
        {/* A draft submitted, or one withdrawn submitted again. */}
        {isApplicantState(approval.status) && approval.can.submit
          ? renderSubmit()
          : null}
        {approval.status === 'pending' && approval.can.decide
          ? renderDecisions()
          : null}
        {approval.status === 'pending' && approval.can.withdraw ? (
          <Button
            size={phoneBarShown ? 'sm' : 'default'}
            variant='outline'
            onClick={() => setDialog('withdraw')}
          >
            <Undo2Icon data-icon='inline-start' />
            {t('approvals.actions.withdraw')}
          </Button>
        ) : null}
      </>
    );
  }
  const paged = !nested && approval !== undefined;
  const details = paged && pane === 'details';

  function renderHeaderMenu() {
    return approval ? (
      <>
        {/* No Refresh: the page reads the approval again whenever it changes (`useApprovalsChanged`), as a task's does. */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                // In the phone's bar a quiet icon, as a ticket's and a task's menu there.
                variant={phoneBarShown ? 'ghost' : 'outline'}
                size={phoneBarShown ? 'icon-sm' : 'icon'}
                className={phoneBarShown ? '-mr-1.5' : undefined}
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
                {t('approvals.card.copyLink')}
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
    ) : null;
  }

  function renderActions() {
    // Decisions, then the details toggle before the menu, as on a ticket's page.
    return (
      <>
        {renderHeaderActions()}
        {paged && !wide ? (
          <DetailsToggle
            shown={details}
            onToggle={() =>
              setPane((shown) => (shown === 'details' ? 'body' : 'details'))
            }
          />
        ) : null}
        {renderHeaderMenu()}
      </>
    );
  }
  const actions = renderActions();
  function renderPhoneBar() {
    return paged && !wide && approval ? (
      <RecordPhoneBar
        back={<BackButton />}
        lead={
          <span className='shrink-0 tabular-nums'>
            {format.number(approval.number)}
          </span>
        }
        actions={actions}
        title={format.itemName(approval.item)}
        titleAway={titleAway}
      />
    ) : null;
  }

  const phoneBar = renderPhoneBar();
  function renderHeader() {
    // One line, as a task's: back, its status as a mark, the number then the item, and what can be done with it.
    return (
      <PageHeader
        // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button"); a drawer
        // closes instead.
        back={nested || phoneBar ? undefined : <BackButton />}
        compact
        media={
          approval ? (
            <Tooltip>
              {/* As tall as the title's line below the header's media offset, as a task's mark, so it sits on its middle. */}
              <TooltipTrigger
                render={<span className='flex h-10 shrink-0 items-center' />}
              >
                <ApprovalStatusMark
                  status={approval.status}
                  className='size-5'
                />
              </TooltipTrigger>
              <TooltipContent>
                {t(`approvals.status.${approval.status}`)}
              </TooltipContent>
            </Tooltip>
          ) : undefined
        }
        title={
          <span
            ref={setTitleElement}
            tabIndex={-1}
            className='rounded-sm break-words outline-none focus-visible:ring-2 focus-visible:ring-ring/50'
          >
            {approval ? (
              <>
                {/* Not under the phone's bar, which already says it. */}
                {phoneBarShown ? null : (
                  <span className='mr-2 font-normal text-muted-foreground tabular-nums'>
                    {format.number(approval.number)}
                  </span>
                )}
                {format.itemName(approval.item)}
              </>
            ) : notFound || request.error ? (
              t('approvals.detail.title')
            ) : (
              <Skeleton className='inline-block h-8 w-64 align-middle' />
            )}
          </span>
        }
        titleActions={phoneBar ? undefined : actions}
      />
    );
  }

  const header = renderHeader();
  /**
   * The page's columns, in its own page or, opened from a ticket, in a drawer over the ticket that shows the same page,
   * as a task's (`.agents/rules/shell.md`).
   */
  const columns = (columnsClass: string): ReactElement => (
    <>
      {approval ? (
        // Laid out as a task's page: the parts under a title that stays at the column's head, the side column the
        // page's height against its right edge.
        <div className={columnsClass}>
          {phoneBar}
          <div className={cn(MIDDLE, !nested && !details && PINNED_GROW)}>
            <div
              className={cn(CONVERSATION, !nested && PINNED_GROW, MIDDLE_EDGES)}
            >
              <div
                ref={headRef}
                className={cn(CONVERSATION_HEAD, MIDDLE_EDGES)}
              >
                {header}
              </div>
              {/* What it says and its comment box, which Details replaces below lg. */}
              <div className={cn('contents', details && 'max-lg:hidden')}>
                {body}
                {/* As a task's page: the comment box at the history's foot. */}
                <div
                  className={cn(
                    COMPOSER_FOOT,
                    !nested && COMPOSER_FOOT_PINNED,
                    MIDDLE_EDGES,
                  )}
                >
                  <ApprovalComposer
                    approval={approval}
                    onPosted={(posted) => replaceData({ data: posted })}
                    onRefresh={reloadApproval}
                    onForbidden={reloadApproval}
                    onNotFound={onNotFound}
                  />
                </div>
              </div>
            </div>
          </div>
          <aside className={cn(ASIDE, paged && !details && 'max-lg:hidden')}>
            {renderSide()}
          </aside>
        </div>
      ) : nested ? (
        // The drawer's body leaves the padding to the page's columns from lg up: this takes it back.
        <div className='flex min-w-0 flex-col gap-6 lg:py-8'>
          {header}
          {body}
        </div>
      ) : (
        <>
          {header}
          {body}
        </>
      )}
    </>
  );

  function renderDialogs(approval: ApprovalDetail) {
    return (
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
                  number: `${format.number(approval.number)} ${format.itemName(approval.item)}`,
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
    );
  }

  // The drawer's own page: the view the viewer has it in, Assigned to me or Created by me before All.
  const pageView = approval?.isApprover
    ? 'approver'
    : approval?.isApplicant
      ? 'mine'
      : 'all';

  return (
    <>
      {/* Opened from a ticket it is a drawer over the ticket, showing what the approval's own page shows. */}
      {nested ? (
        <RouteDrawer
          className='sm:max-w-6xl'
          pageTo={`/approvals/${pageView}/${encodeURIComponent(approvalId)}`}
          title={
            approval
              ? `${format.number(approval.number)} · ${format.itemName(approval.item)}`
              : t('approvals.detail.title')
          }
          asPage
        >
          {columns(COLUMNS_IN_DRAWER)}
        </RouteDrawer>
      ) : (
        <RouteChildPage>
          <PageContainer className={PINNED_PAGE}>
            {columns(cn(COLUMNS, PINNED_COLUMNS))}
          </PageContainer>
        </RouteChildPage>
      )}

      {approval ? renderDialogs(approval) : null}
      {/* The edit dialog, and the ticket's page, stack on this page (I9). */}
      {outletContext ? <Outlet context={outletContext} /> : null}
    </>
  );
}

/**
 * The approval's ticket, drawn as a task's page draws its linked tickets: its status as its icon, the number then the
 * title on two lines at most, its company's logo and name and when it last changed under them; the whole row opens the
 * ticket among All tickets, but over a ticket (one level of nesting) it is text.
 */
function LinkedTicket({
  ticket,
  nested,
}: {
  readonly ticket: NonNullable<ApprovalDetail['ticket']>;
  readonly nested: boolean;
}): ReactElement {
  const format = useTicketFormat();
  const number = format.number(ticket.number);
  const status = format.statusLine(ticket.status, ticket.substatus ?? null);
  const updated = ticket.updatedAt ? (
    <RelativeTime
      at={ticket.updatedAt}
      full={format.fullDateTime(ticket.updatedAt)}
      className='shrink-0'
    />
  ) : null;
  return (
    <div className='relative -mx-2 flex items-start gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-hover'>
      {/* Its status named under the pointer; over the link that fills the row, so the pointer reaches it. */}
      <Tooltip>
        <TooltipTrigger
          render={
            <span className='relative z-10 mt-0.5 flex shrink-0 text-muted-foreground' />
          }
        >
          <SubstatusIcon
            status={ticket.status}
            substatusKey={ticket.substatus?.key}
            className='size-4'
          />
          <span className='sr-only'>{status}</span>
        </TooltipTrigger>
        <TooltipContent>{status}</TooltipContent>
      </Tooltip>
      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        {ticket.canOpen && !nested ? (
          <RecordLink
            aria-label={`${number} ${ticket.title}`}
            // Among All tickets, with the list beside it, as a task's linked tickets open.
            to={allTicketsLink(ticket)}
            className='line-clamp-2 break-words after:absolute after:inset-0 hover:no-underline'
          >
            <span className='text-muted-foreground tabular-nums'>{number}</span>{' '}
            {ticket.title}
          </RecordLink>
        ) : (
          <span className='line-clamp-2 font-medium break-words'>
            <span className='text-muted-foreground tabular-nums'>{number}</span>{' '}
            {ticket.title}
          </span>
        )}
        {ticket.company ? (
          // Its logo and the name the team uses (the full name on hover), then when the ticket last changed.
          <span className='flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground'>
            <CompanyLogo
              company={{
                id: ticket.company.id,
                logo: ticket.company.logo ?? null,
              }}
              size='sm'
              // A size below the text's, so the name, not the mark, carries the line.
              className='size-3.5 rounded-sm [&_svg]:size-2'
            />
            <Hint
              text={ticket.company.name ?? undefined}
              render={<span className='truncate' />}
            >
              {ticket.company.shortName || ticket.company.name}
            </Hint>
            {updated ? (
              <>
                <span aria-hidden='true'>·</span>
                {updated}
              </>
            ) : null}
          </span>
        ) : updated ? (
          <span className='text-xs text-muted-foreground'>{updated}</span>
        ) : null}
      </div>
    </div>
  );
}
