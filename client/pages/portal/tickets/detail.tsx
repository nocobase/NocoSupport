import {
  copyText,
  useApiClient,
  useSubmission,
  useToaster,
} from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { CircleCheckIcon, MergeIcon, TicketPlusIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useId,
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
import { RouteChildPage } from '#components/route-child-page';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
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
import { Field, FieldError } from '#components/ui/field';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import {
  isAccessDenied,
  isSharingOff,
  usePortal,
} from '../../../layouts/portal-me.js';
import { PortalStatusBadge } from '../../support/badges.js';
import { AttachFilesField } from '../../support/attachments/attach-files-field.js';
import {
  DescriptionEditor,
  type DescriptionEditorHandle,
} from '../../support/attachments/lazy-description-editor.js';
import { sendBlockedReason } from '../../support/attachments/drop.js';
import { withoutFiles } from '../../support/attachments/inline-files.js';
import {
  freshFiles,
  usePendingFiles,
} from '../../support/attachments/use-pending-files.js';
import { reasonOf, statusOf, unattachableFiles } from '../../support/errors.js';
import { useOlderEntries } from '../../support/tickets/detail/older-entries.js';
import {
  ASIDE,
  COLUMNS,
  COMPOSER_FOOT,
  CONVERSATION,
  CONVERSATION_HEAD,
  MIDDLE,
  MIDDLE_EDGES,
} from '../../support/tickets/detail/layout.js';
import {
  MessageCard,
  OlderEntriesButton,
} from '../../support/tickets/detail/timeline.js';
import { usePropertyLabels } from '../../support/use-property-labels.js';
import { UnknownOutcome } from '../../support/unknown-outcome.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../../support/use-pending-outcome.js';
import {
  type TimelineState,
  useEntryTimeline,
} from '../../support/tickets/detail/timeline-data.js';
import {
  readDraft,
  readDraftExtras,
  writeDraft,
  writeDraftExtras,
} from '../../support/tickets/drafts.js';
import {
  sendModifierKey,
  useTicketFormat,
} from '../../support/tickets/format.js';
import { PortalLoadError } from '../load-error.js';
import { PORTAL_PAGE } from '../page.js';
import type {
  PortalListContext,
  PortalMessage,
  PortalTicket,
} from '../types.js';

const DETAIL_REFRESH_MS = 60_000;
const MAX = 30000;
/** The server keeps an unsent upload this long; a restored draft drops older files. */
const RETENTION_HOURS = 24;

interface ReplyInput {
  readonly content: string;
  /** Sent with it (attachments design §3.5). */
  readonly fileIds?: readonly string[];
}
type NoRefs = Readonly<Record<string, never>>;
const NO_REFS: NoRefs = {};
const keepRefs = (refs: NoRefs): NoRefs => refs;

/**
 * Route `:ticketId` under a portal list tab: one ticket's conversation with support, covering the list (portal
 * design §3.4). The customer replies here and confirms when the problem is solved.
 */
export default function PortalTicketPage(): ReactElement {
  const { ticketId = '' } = useParams();
  return <PortalTicketContent key={ticketId} ticketId={ticketId} />;
}

/**
 * How long a reply still reopens the ticket, in days and hours and in words a customer reads, where the staff's duration
 * abbreviates. Rounded down, so the time promised is never more than what is left.
 */
function ReopensOnReplyNote({
  until,
}: {
  readonly until: string;
}): ReactElement {
  const { t } = useTranslation();
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [now] = useState(() => Date.now());
  const minutes = Math.max(1, Math.floor((Date.parse(until) - now) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remaining =
    minutes < 60
      ? t('services.duration.minutes', { count: minutes })
      : [
          days ? t('services.duration.days', { count: days }) : '',
          hours ? t('services.duration.hours', { count: hours }) : '',
        ]
          .filter(Boolean)
          .join(' ');
  return <>{t('portal.ticket.reopensOnReplyNote', { remaining })}</>;
}

function PortalTicketContent({
  ticketId,
}: {
  readonly ticketId: string;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  const format = useTicketFormat();
  const { accessEnded } = usePortal();
  const parent = useOutletContext<Partial<PortalListContext> | undefined>();
  const reloadList = parent?.reload;

  const request = useListData<{ data: PortalTicket }>(
    `portal/tickets/${encodeURIComponent(ticketId)}`,
  );
  const { reload: reloadTicket, replaceData } = request;
  const [gone, setGone] = useState(false);
  const notFound = gone || statusOf(request.error) === 404;
  const ticket = notFound ? undefined : request.data?.data;
  const timeline = useEntryTimeline<PortalMessage, NoRefs>(
    `portal/tickets/${encodeURIComponent(ticketId)}/messages`,
    NO_REFS,
    keepRefs,
  );
  const { reloadNewest, append } = timeline;

  const onNotFound = useCallback(() => {
    setGone(true);
    reloadList?.();
  }, [reloadList]);
  // Opened, and whenever something new reaches the open page: what is on screen has been read. If it fails, the list
  // keeps the mark and the next time tries again.
  const openId = request.data?.data.id;
  const seenActivity = request.data?.data.lastActivityAt;
  useEffect(() => {
    if (!openId || !seenActivity) return;
    void api
      .request({
        path: `portal/tickets/${encodeURIComponent(openId)}/read`,
        method: 'POST',
      })
      .then(
        () => reloadList?.(),
        () => undefined,
      );
  }, [api, openId, seenActivity, reloadList]);
  useEffect(() => {
    if (statusOf(request.error) === 404) reloadList?.();
  }, [request.error, reloadList]);
  // Refused altogether, or the company stopped sharing while this ticket was opened from My company's (§3.4).
  useEffect(() => {
    const error = request.error ?? timeline.error;
    if (isAccessDenied(error)) accessEnded();
    else if (isSharingOff(error)) {
      toaster.show({ type: 'info', title: t('portal.list.sharingOff') });
      void navigate(
        {
          pathname: `/portal/tickets/mine/${encodeURIComponent(ticketId)}`,
          search: location.search,
        },
        { replace: true },
      );
    }
  }, [
    request.error,
    timeline.error,
    accessEnded,
    toaster,
    t,
    navigate,
    ticketId,
    location.search,
  ]);

  const refreshAll = useCallback(() => {
    reloadTicket();
    reloadNewest();
  }, [reloadTicket, reloadNewest]);
  // Replies show up by themselves, so the page has no Refresh (guideline R4): every minute while it is looked at.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshAll();
    }, DETAIL_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refreshAll]);
  // Customers switch apps on their phones: coming back to the tab is when they expect new replies (§3.4, §12).
  useEffect(() => {
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') refreshAll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refreshAll]);

  const [titleElement, setTitleElement] = useState<HTMLSpanElement | null>(
    null,
  );
  const focusTitle = useCallback(() => {
    requestAnimationFrame(() => titleElement?.focus());
  }, [titleElement]);
  const focusOnLoad =
    (location.state as { focusTitle?: boolean } | null)?.focusTitle === true;
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!focusOnLoad || focusedRef.current || !ticket || !titleElement) return;
    focusedRef.current = true;
    titleElement.focus();
  }, [focusOnLoad, ticket, titleElement]);
  const notFoundRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (gone) notFoundRef.current?.focus();
  }, [gone]);

  const endRef = useRef<HTMLDivElement>(null);
  // A reply refused because the ticket closed meanwhile: kept here, as the composer goes once replies are off.
  const [unsent, setUnsent] = useState<string>();
  const onPosted = useCallback(
    (message: PortalMessage, saved: PortalTicket) => {
      replaceData({ data: saved });
      append([message]);
      reloadNewest();
      reloadList?.();
      requestAnimationFrame(() =>
        endRef.current?.scrollIntoView?.({ block: 'nearest' }),
      );
    },
    [replaceData, append, reloadNewest, reloadList],
  );

  // Mark as resolved (§3.4): asked first; failures inside the confirmation.
  const [confirming, setConfirming] = useState<'open' | 'busy' | null>(null);
  const [resolveError, setResolveError] = useState<string>();
  const submission = useSubmission({ scope: `portal:resolve:${ticketId}` });
  async function resolve(): Promise<void> {
    if (!ticket) return;
    setConfirming('busy');
    setResolveError(undefined);
    try {
      const result = await submission.run({ ticketId }, (key) =>
        api.request<{ data: PortalTicket }>({
          path: `portal/tickets/${encodeURIComponent(ticket.id)}/resolve`,
          method: 'POST',
          headers: { 'Idempotency-Key': key },
        }),
      );
      setConfirming(null);
      if (!result) return;
      replaceData({ data: result.data });
      reloadNewest();
      reloadList?.();
      toaster.show({
        type: 'success',
        title: t('portal.resolve.done', {
          number: format.number(ticket.number),
          title: ticket.title,
        }),
      });
      focusTitle();
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status === 409) {
        setConfirming(null);
        refreshAll();
        toaster.show({ type: 'info', title: t('portal.resolve.changed') });
      } else if (status === 404) {
        setConfirming(null);
        onNotFound();
      } else if (isAccessDenied(error)) {
        setConfirming(null);
        accessEnded();
      } else {
        setConfirming('open');
        setResolveError(t('portal.resolve.failed'));
      }
    }
  }

  const outletContext = useMemo<PortalListContext>(
    () => ({ reload: () => reloadList?.() }),
    [reloadList],
  );

  const propertyLabels = usePropertyLabels();
  const header = (
    <PageHeader
      // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
      back={<BackButton />}
      compact
      // As on the staff's page, above the title: the number, and beside it what a customer comes to see, where it stands.
      overline={
        ticket ? (
          <>
            <span className='tabular-nums'>{format.number(ticket.number)}</span>
            <PortalStatusBadge status={ticket.customerStatus} />
          </>
        ) : undefined
      }
      title={
        <span
          ref={setTitleElement}
          tabIndex={-1}
          className='break-words outline-none'
        >
          {ticket ? (
            ticket.title
          ) : notFound || request.error ? (
            t('portal.ticket.title')
          ) : (
            <Skeleton className='inline-block h-8 w-56 align-middle' />
          )}
        </span>
      }
      // On the line above the title, as on the staff's page: the title keeps the whole width, on a phone too.
      titleActions={
        ticket ? (
          <>
            {ticket.canResolve ? (
              <Button
                variant='outline'
                size='sm'
                onClick={() => {
                  setResolveError(undefined);
                  setConfirming('open');
                }}
              >
                <CircleCheckIcon
                  data-icon='inline-start'
                  className='text-(--status-success)'
                />
                {t('portal.resolve.action')}
              </Button>
            ) : null}
          </>
        ) : undefined
      }
    />
  );

  let body: ReactElement;
  if (notFound || (request.error && !ticket)) {
    body = (
      <>
        {header}
        <PortalLoadError
          ref={notFoundRef}
          error={notFound ? undefined : request.error}
          notFound={notFound}
          onRetry={reloadTicket}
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
              {t('portal.back')}
            </Button>
          }
        />
      </>
    );
  } else if (!ticket) {
    body = (
      <div className={COLUMNS}>
        <div className={MIDDLE}>
          <div className={cn(CONVERSATION, MIDDLE_EDGES)}>
            <div className={cn(CONVERSATION_HEAD, MIDDLE_EDGES)}>{header}</div>
            <div
              role='status'
              aria-label={t('status.loading')}
              className='flex flex-col gap-3'
            >
              <Skeleton className='h-24 w-full' />
              <Skeleton className='h-24 w-4/5' />
              <Skeleton className='h-28 w-full' />
            </div>
          </div>
        </div>
        <div className={cn(ASIDE, 'lg:mr-0 lg:bg-transparent')}>
          <Skeleton className='h-40 w-full' />
        </div>
      </div>
    );
  } else {
    body = (
      // The staff's page, with what a customer sees: the conversation scrolls under the title, over the reply box, and
      // the ticket's particulars stand beside it.
      <div className={COLUMNS}>
        <div className={MIDDLE}>
          <div className={cn(CONVERSATION, MIDDLE_EDGES)}>
            <div className={cn(CONVERSATION_HEAD, MIDDLE_EDGES)}>{header}</div>
            {request.error &&
            !isAccessDenied(request.error) &&
            !isSharingOff(request.error) ? (
              // A reload of the ticket on screen failed: it stays, said to be possibly out of date, with Retry (S4).
              <PortalLoadError error={request.error} onRetry={reloadTicket} />
            ) : null}
            <Conversation ticket={ticket} timeline={timeline} />
            {ticket.customerStatus === 'resolved' ||
            ticket.customerStatus === 'closed' ? (
              // A note, not an alert: it informs and does not interrupt a screen reader (A8). A merged ticket's is amber,
              // with the merge mark, as the team sees it: the conversation goes on elsewhere, which matters more than a
              // ticket that ended.
              <div
                className={cn(
                  'flex flex-col items-start gap-2 rounded-lg p-4 text-sm',
                  ticket.mergedInto
                    ? 'bg-(--status-warning-background) text-foreground'
                    : 'border border-dashed text-muted-foreground',
                )}
              >
                <p
                  className={
                    ticket.mergedInto ? 'flex items-start gap-2' : undefined
                  }
                >
                  {ticket.mergedInto ? (
                    <MergeIcon
                      aria-hidden='true'
                      className='mt-0.5 size-4 shrink-0 text-(--status-warning)'
                    />
                  ) : null}
                  {ticket.mergedInto ? (
                    // Merged into another of theirs: the conversation goes on there, which is where to write. The
                    // number is the way there, as on the team's notice, not a button of its own.
                    ticket.mergedInto.visible === false ? (
                      // One the customer cannot open here, from mail or a chat: said, and followed up there.
                      t('portal.ticket.mergedElsewhere', {
                        number: ticket.mergedInto.number,
                      })
                    ) : (
                      <span>
                        {t('portal.ticket.mergedNoteBefore')}
                        <Link
                          to={{
                            pathname: `../${encodeURIComponent(ticket.mergedInto.id)}`,
                            search: location.search,
                          }}
                          relative='path'
                          className='font-medium text-primary hover:text-primary/80'
                        >
                          #{ticket.mergedInto.number}
                        </Link>
                        {t('portal.ticket.mergedNoteAfter')}
                      </span>
                    )
                  ) : ticket.reopensUntil ? (
                    <ReopensOnReplyNote until={ticket.reopensUntil} />
                  ) : ticket.closedReason === 'noReply' ? (
                    t('portal.ticket.autoClosedNote')
                  ) : (
                    t('portal.ticket.closedNote')
                  )}
                </p>
                {/* A reply brings this one back: a new ticket is for when it no longer can. A merged one points to
                    the ticket it went into in its words instead. */}
                {ticket.mergedInto || ticket.reopensOnReply ? null : (
                  <Button
                    variant='outline'
                    size='sm'
                    nativeButton={false}
                    render={
                      <Link to={{ pathname: 'new', search: location.search }} />
                    }
                  >
                    <TicketPlusIcon data-icon='inline-start' />
                    {t('portal.ticket.newTicket')}
                  </Button>
                )}
              </div>
            ) : null}
            {unsent !== undefined && !ticket.canReply ? (
              <UnsentReply content={unsent} />
            ) : null}
            {ticket.canReply ? (
              <div className={cn(COMPOSER_FOOT, MIDDLE_EDGES)}>
                <PortalComposer
                  ticket={ticket}
                  onPosted={onPosted}
                  onStale={refreshAll}
                  onNotFound={onNotFound}
                  onAccessEnded={accessEnded}
                  onClosedMeanwhile={setUnsent}
                />
              </div>
            ) : null}
            <div ref={endRef} />
          </div>
        </div>
        <aside className={cn(ASIDE, 'lg:mr-0 lg:bg-transparent')}>
          <PropertyCard
            title={t('portal.ticket.details')}
            variant='inline'
            framed={false}
            labels={propertyLabels}
          >
            <DetailRow label={t('portal.ticket.submittedBy')}>
              {ticket.contact.name}
            </DetailRow>
            <DetailRow label={t('portal.ticket.submittedAt')}>
              {format.dateTime(ticket.createdAt)}
            </DetailRow>
            <DetailRow label={t('portal.ticket.lastActivity')}>
              {format.dateTime(ticket.lastActivityAt)}
            </DetailRow>
          </PropertyCard>
        </aside>
      </div>
    );
  }

  return (
    <>
      {/* Against the window, below the header: the portal scrolls as a document, so a layer as tall as the list under it
          would scroll away with a long list and leave blank page below its own full height. */}
      <RouteChildPage className='fixed top-16'>
        {/* Centred as the portal's home is, wider by the column of particulars beside the conversation. */}
        <PageContainer className={PORTAL_PAGE}>{body}</PageContainer>
      </RouteChildPage>
      {ticket ? (
        <AlertDialog
          open={confirming !== null}
          onOpenChange={(open) => {
            if (!open && confirming !== 'busy') setConfirming(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t('portal.resolve.title', { title: ticket.title })}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t('portal.resolve.description', {
                  count: ticket.reopenWithinDays,
                })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {resolveError ? (
              <p role='alert' className='text-sm text-destructive'>
                {resolveError}
              </p>
            ) : null}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={confirming === 'busy'}>
                {t('portal.resolve.cancel')}
              </AlertDialogCancel>
              <Button
                disabled={confirming === 'busy'}
                focusableWhenDisabled
                onClick={() => void resolve()}
              >
                {confirming === 'busy' ? (
                  <Spinner data-icon='inline-start' />
                ) : null}
                {t('portal.resolve.confirm')}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
      {/* New ticket opens over this ticket; closing returns here (§3.3). */}
      <Outlet context={outletContext} />
    </>
  );
}

function Conversation({
  ticket,
  timeline,
}: {
  readonly ticket: PortalTicket;
  readonly timeline: TimelineState<PortalMessage, NoRefs>;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const listRef = useRef<HTMLOListElement>(null);
  const firstRef = useRef<HTMLLIElement>(null);
  const loadOlder = useOlderEntries(timeline, listRef, firstRef);
  // A ticket made from a mail keeps it as its description and as its first message, which carries the mail's files:
  // the message alone is shown then.
  const first = timeline.entries?.[0];
  const description = ticket.description?.trim();
  const repeatsDescription =
    first?.kind === 'customer' &&
    Boolean(description) &&
    first.content.trim() === description;

  return (
    <section
      aria-label={t('portal.ticket.conversation')}
      className='flex flex-col gap-3'
    >
      <OlderEntriesButton
        timeline={timeline}
        onLoad={loadOlder}
        labels={{
          older: t('portal.ticket.older'),
          failed: t('portal.ticket.olderFailed'),
          retry: t('portal.retry'),
        }}
      />
      <ol ref={listRef} className='flex flex-col gap-3'>
        {!timeline.hasMore &&
        !repeatsDescription &&
        (ticket.description?.trim() || ticket.descriptionFiles?.length) ? (
          <li
            ref={firstRef}
            tabIndex={-1}
            className='flex flex-col outline-none'
          >
            <MessageCard
              icon={null}
              label={ticket.contact.name}
              meta={[]}
              at={ticket.createdAt}
              format={format}
              speaker={{
                side: 'customer',
                id: ticket.contact.name,
                name: ticket.contact.name,
              }}
              files={ticket.descriptionFiles}
            >
              {ticket.description ?? ''}
            </MessageCard>
          </li>
        ) : null}
        {timeline.error ? (
          <li>
            <PortalLoadError error={timeline.error} onRetry={timeline.retry} />
          </li>
        ) : timeline.entries === undefined ? (
          <li role='status' aria-label={t('status.loading')}>
            <Skeleton className='h-20 w-full' />
          </li>
        ) : (
          timeline.entries.map((message, index) => {
            const author = message.byAgent
              ? t('portal.ticket.agent')
              : message.kind === 'support'
                ? t('portal.ticket.support', { name: message.author.name })
                : message.author.name;
            return (
              <li
                key={message.id}
                ref={index === 0 && timeline.hasMore ? firstRef : undefined}
                data-entry-id={message.id}
                tabIndex={-1}
                className='flex flex-col outline-none'
              >
                <MessageCard
                  icon={null}
                  label={author}
                  meta={[]}
                  at={message.at}
                  format={format}
                  speaker={{
                    side: message.kind === 'support' ? 'staff' : 'customer',
                    // The name is all the portal is told of who wrote it, and it colours the avatar alike each time.
                    id: message.author.name || author,
                    name: author,
                    avatarName: message.author.name || author,
                  }}
                  files={message.files}
                >
                  {message.content}
                </MessageCard>
              </li>
            );
          })
        )}
      </ol>
    </section>
  );
}

/** One of the ticket's particulars, read only. */
function DetailRow({
  label,
  children,
}: {
  readonly label: string;
  readonly children: string;
}): ReactElement {
  return (
    <PropertyRow label={label} copyable={false}>
      <span className='block py-1 break-words'>{children}</span>
    </PropertyRow>
  );
}

/**
 * The reply a 409 refused when the ticket closed meanwhile (D8): said, shown and copyable next to the closed note,
 * and focused, since the composer that held it is gone.
 */
function UnsentReply({ content }: { readonly content: string }): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <Alert ref={ref} tabIndex={-1} variant='destructive'>
      <AlertDescription className='flex flex-col gap-3'>
        <p>{t('portal.composer.closedMeanwhile')}</p>
        <div className='flex flex-col gap-1'>
          <span className='text-xs text-muted-foreground'>
            {t('portal.composer.unsentLabel')}
          </span>
          <p className='rounded-md bg-muted p-3 text-sm whitespace-pre-wrap break-words text-foreground'>
            {content}
          </p>
        </div>
        <div>
          <Button
            variant='outline'
            size='sm'
            onClick={() =>
              void copyText(content).then((copied) =>
                toaster.show(
                  copied
                    ? { type: 'success', title: t('support.copied') }
                    : { type: 'error', title: t('support.copyFailed') },
                ),
              )
            }
          >
            {t('portal.composer.copyUnsent')}
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}

/** The reply box (§3.4): ⌘/Ctrl Enter, IME-safe, a draft per ticket kept while the app stays open. */
function PortalComposer({
  ticket,
  onPosted,
  onStale,
  onNotFound,
  onAccessEnded,
  onClosedMeanwhile,
}: {
  readonly ticket: PortalTicket;
  readonly onPosted: (message: PortalMessage, ticket: PortalTicket) => void;
  readonly onStale: () => void;
  /** A 409: the reply was not sent. The page keeps it, since the composer goes away if the ticket really closed. */
  readonly onClosedMeanwhile: (content: string) => void;
  readonly onNotFound: () => void;
  readonly onAccessEnded: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { session } = useAuthentication();
  const userId = session?.user.id;
  const draftKey = `portal:${ticket.id}`;
  const [sending, setSending] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<
    'failed' | 'closed' | 'sessionExpired'
  >();
  const editorRef = useRef<DescriptionEditorHandle>(null);
  // Back in the box for the next words, once the send has ended: it is read-only until then.
  const focusAfterSendRef = useRef(false);
  useEffect(() => {
    if (sending || !focusAfterSendRef.current) return;
    focusAfterSendRef.current = false;
    editorRef.current?.focus();
  }, [sending]);
  // A resolve (by the customer or support) starts afresh: an earlier send's alert no longer applies (S11).
  const [seenStatus, setSeenStatus] = useState(ticket.customerStatus);
  if (seenStatus !== ticket.customerStatus) {
    setSeenStatus(ticket.customerStatus);
    if (ticket.customerStatus === 'resolved') setFailure(undefined);
  }
  const outcome = usePendingOutcome<ReplyInput>(
    `${userId}:portal:message:${ticket.id}`,
  );
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [restored] = useState(() =>
    freshFiles(readDraftExtras(userId, draftKey).files ?? [], RETENTION_HOURS),
  );
  // A reply's files are listed under its words, as the conversation shows them, never written into them; a draft's
  // come back there too, taken out of its text should it still name them.
  const [text, setText] = useState(() =>
    withoutFiles(readDraft(userId, draftKey), restored.kept).trim(),
  );
  const pending = usePendingFiles({
    kind: 'portal',
    initial: restored.kept,
    onSessionExpired: () => setFailure('sessionExpired'),
    onChange: (files) => writeDraftExtras(userId, draftKey, { files }),
  });
  const { setLocked } = pending;
  useEffect(() => {
    setLocked(outcome.unknown);
  }, [outcome.unknown, setLocked]);
  const blockedReason = sendBlockedReason(pending, t);
  // "Write something or attach a file" goes once a file is added (the files are the message then).
  const shownError =
    fieldError === t('attachments.contentOrFiles') && pending.items.length > 0
      ? undefined
      : fieldError;
  const editorId = useId();

  useEffect(() => {
    writeDraft(userId, draftKey, text);
  }, [userId, draftKey, text]);

  function contentError(
    value: string,
    withFiles = pending.items.length > 0,
  ): string | undefined {
    if (!value.trim())
      return withFiles ? undefined : t('attachments.contentOrFiles');
    if (value.length > MAX) return t('portal.new.tooLong', { max: MAX });
    return undefined;
  }

  /** `again` repeats a reply whose result is unknown, exactly as it was sent (same operation key). */
  async function send(again?: ReplyInput): Promise<void> {
    if (sending) return;
    if (!again && pending.blocking) return;
    const invalid = again ? undefined : contentError(text);
    if (invalid) {
      setChecking(true);
      setFieldError(invalid);
      editorRef.current?.focus();
      return;
    }
    setFieldError(undefined);
    setFailure(undefined);
    setSending(true);
    // Every file listed under the words, with or without them.
    const sentFiles = pending.ids;
    const json: ReplyInput = again ?? {
      content: text.trim(),
      ...(sentFiles.length > 0 ? { fileIds: sentFiles } : {}),
    };
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{
          data: { message: PortalMessage; ticket: PortalTicket };
        }>({
          path: `portal/tickets/${encodeURIComponent(ticket.id)}/messages`,
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (!result) return;
      setChecking(false);
      // Sent again after an unknown result: text edited meanwhile stays for its own send.
      if (!again || text.trim() === json.content) {
        setText('');
        writeDraft(userId, draftKey, '');
      }
      pending.clear();
      writeDraftExtras(userId, draftKey, { files: [] });
      // The appended message is the result; no toast (design §12).
      onPosted(result.data.message, result.data.ticket);
      focusAfterSendRef.current = true;
    } catch (error: unknown) {
      const status = statusOf(error);
      if (reasonOf(error) === 'FILE_NOT_ATTACHABLE')
        pending.markNotAttachable(unattachableFiles(error));
      else if (reasonOf(error) === 'TOO_MANY_ATTACHMENTS')
        setFieldError(
          t('attachments.tooManyOnSend', {
            max: pending.policy?.maxFiles ?? pending.items.length,
          }),
        );
      else if (status === 400) {
        // The text as it is here explains the refusal, or the plain failure does (not "enter a reply" under text).
        const local = contentError(text);
        if (local) {
          setChecking(true);
          setFieldError(local);
        } else setFailure('failed');
      } else if (status === 404) onNotFound();
      else if (status === 409) {
        // Closed meanwhile: the text stays in the draft; the page then shows the closed note.
        setFailure('closed');
        onClosedMeanwhile(json.content);
        onStale();
      } else if (isAccessDenied(error)) onAccessEnded();
      else if (status === 401) setFailure('sessionExpired');
      else setFailure('failed');
    } finally {
      setSending(false);
    }
  }

  /** The conversation as the server has it: is the reply there (a customer message, same words)? */
  async function check(
    original: OriginalAttempt<ReplyInput> | undefined,
  ): Promise<'found' | 'notFound'> {
    onStale();
    if (!original) return 'notFound';
    const { data } = await api.request<{ data: PortalMessage[] }>({
      path: `portal/tickets/${encodeURIComponent(ticket.id)}/messages`,
      query: { limit: '50' },
    });
    const sent = original.input.fileIds ?? [];
    const found = data.some(
      (message) =>
        message.kind === 'customer' &&
        message.fromMe &&
        recordedSince(message.at, original) &&
        (sent.length > 0
          ? sent.every((id) => message.files?.some((file) => file.id === id))
          : message.content === original.input.content),
    );
    if (found && text.trim() === original.input.content) {
      setText('');
      writeDraft(userId, draftKey, '');
    }
    if (found) {
      pending.clear();
      writeDraftExtras(userId, draftKey, { files: [] });
    }
    return found ? 'found' : 'notFound';
  }

  return (
    // Always there at the page's foot, a customer having only this to do here; one line until something is written.
    <section
      aria-label={t('portal.composer.label')}
      className='flex shrink-0 flex-col gap-3 rounded-lg border bg-card p-3 shadow-md shadow-foreground/5 sm:max-lg:sticky sm:max-lg:bottom-4'
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void send(input)}
        check={check}
        onReleased={() => editorRef.current?.focus()}
      />
      {failure === 'sessionExpired' ? (
        <SessionExpiredAlert inline />
      ) : failure && !(failure === 'failed' && outcome.unknown) ? (
        <Alert variant='destructive'>
          <AlertDescription>
            {failure === 'closed'
              ? t('portal.composer.closedMeanwhile')
              : t('portal.composer.failed')}
          </AlertDescription>
        </Alert>
      ) : null}
      <Field data-invalid={shownError ? true : undefined}>
        <DescriptionEditor
          ref={editorRef}
          id={editorId}
          label={t('portal.composer.label')}
          placeholder={t('portal.composer.placeholder')}
          value={text}
          onChange={(next) => {
            setText(next);
            if (checking) setFieldError(contentError(next));
            // A new edit is a new attempt: the last send's alert no longer applies (S11).
            if (failure === 'failed' || failure === 'closed')
              setFailure(undefined);
          }}
          pending={pending}
          invalid={Boolean(shownError)}
          disabled={sending}
          onSubmit={() => void send()}
          filesBelow
          compact
          oneLine
        />
        {shownError ? <FieldError>{shownError}</FieldError> : null}
      </Field>
      {restored.expired > 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('attachments.expiredDropped', { count: restored.expired })}
        </p>
      ) : null}
      {/* The files the reply sends, each removable. */}
      <AttachFilesField pending={pending} hideButton />
      <div className='flex flex-wrap items-center justify-end gap-2'>
        {blockedReason ? (
          <span className='text-sm text-muted-foreground'>{blockedReason}</span>
        ) : null}
        <Button
          disabled={sending || blockedReason !== null}
          focusableWhenDisabled
          aria-label={t('portal.composer.send')}
          onClick={() => void send()}
        >
          {sending ? <Spinner data-icon='inline-start' /> : null}
          {t('portal.composer.send')}
          <kbd
            aria-hidden='true'
            className='rounded-sm bg-primary-foreground/15 px-1 font-sans text-xs'
          >
            {sendModifierKey()} ↵
          </kbd>
        </Button>
      </div>
    </section>
  );
}
