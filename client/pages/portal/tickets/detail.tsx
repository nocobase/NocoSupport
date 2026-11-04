import {
  copyText,
  useApiClient,
  useSubmission,
  useToaster,
} from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { PlusIcon } from 'lucide-react';
import {
  type KeyboardEvent,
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
import { LongText } from '#components/long-text';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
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
import { Field, FieldDescription, FieldError } from '#components/ui/field';
import { Kbd } from '#components/ui/kbd';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import {
  isAccessDenied,
  isSharingOff,
  usePortal,
} from '../../../layouts/portal-me.js';
import { PortalStatusBadge } from '../../support/badges.js';
import {
  AddFilesButton,
  AttachFilesField,
  DropHint,
} from '../../support/attachments/attach-files-field.js';
import {
  pasteFiles,
  sendBlockedReason,
  useFileDrop,
} from '../../support/attachments/drop.js';
import { EntryFiles } from '../../support/attachments/entry-files.js';
import { EntryMarkdown } from '../../support/attachments/entry-markdown.js';
import {
  filesOutsideText,
  hasInlineFiles,
} from '../../support/attachments/inline-files.js';
import type { AttachedFile } from '../../support/attachments/types.js';
import {
  freshFiles,
  usePendingFiles,
} from '../../support/attachments/use-pending-files.js';
import { reasonOf, statusOf, unattachableFiles } from '../../support/errors.js';
import { useOlderEntries } from '../../support/tickets/detail/older-entries.js';
import { OlderEntriesButton } from '../../support/tickets/detail/timeline.js';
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
  type TicketFormat,
  useTicketFormat,
} from '../../support/tickets/format.js';
import { RefreshButton } from '../../support/tickets/refresh-button.js';
import { PortalLoadError } from '../load-error.js';
import { PORTAL_PAGE } from '../page.js';
import type {
  PortalListContext,
  PortalMessage,
  PortalTicket,
} from '../types.js';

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
  const { me, accessEnded } = usePortal();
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
        title: t('portal.resolve.done', { title: ticket.title }),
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

  const shared = me?.company.shareTickets === true;
  let body: ReactElement;
  if (notFound || (request.error && !ticket)) {
    body = (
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
    );
  } else if (!ticket) {
    body = (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-3'
      >
        <Skeleton className='h-24 w-full' />
        <Skeleton className='h-24 w-4/5 self-end' />
        <Skeleton className='h-28 w-full' />
      </div>
    );
  } else {
    body = (
      <div className='flex flex-col gap-4'>
        {request.error &&
        !isAccessDenied(request.error) &&
        !isSharingOff(request.error) ? (
          // A reload of the ticket on screen failed: it stays, said to be possibly out of date, with Retry (S4).
          <PortalLoadError error={request.error} onRetry={reloadTicket} />
        ) : null}
        <Conversation ticket={ticket} timeline={timeline} />
        {ticket.customerStatus === 'resolved' ||
        ticket.customerStatus === 'closed' ? (
          // A note, not an alert: it informs and does not interrupt a screen reader (A8).
          <div className='flex flex-col items-start gap-2 rounded-lg border border-dashed p-4 text-sm text-muted-foreground'>
            <p>
              {ticket.customerStatus === 'closed'
                ? ticket.closedReason === 'noReply'
                  ? t('portal.ticket.autoClosedNote')
                  : t('portal.ticket.closedNote')
                : t('portal.ticket.resolvedNote')}
            </p>
            <Button
              variant='outline'
              size='sm'
              nativeButton={false}
              render={
                <Link to={{ pathname: 'new', search: location.search }} />
              }
            >
              <PlusIcon data-icon='inline-start' />
              {t('portal.ticket.newTicket')}
            </Button>
          </div>
        ) : null}
        {unsent !== undefined && !ticket.canReply ? (
          <UnsentReply content={unsent} />
        ) : null}
        {ticket.canReply ? (
          <PortalComposer
            ticket={ticket}
            shared={shared}
            onPosted={onPosted}
            onStale={refreshAll}
            onNotFound={onNotFound}
            onAccessEnded={accessEnded}
            onClosedMeanwhile={setUnsent}
          />
        ) : null}
        <div ref={endRef} />
      </div>
    );
  }

  return (
    <>
      <RouteChildPage>
        <PageContainer className={cn(PORTAL_PAGE, 'max-w-3xl')}>
          <PageHeader
            // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
            back={<BackButton />}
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
            description={
              ticket ? (
                <span className='flex flex-wrap items-center gap-2'>
                  <PortalStatusBadge status={ticket.customerStatus} size='sm' />
                  <span>
                    {t('portal.ticket.meta', {
                      number: format.number(ticket.number),
                      name: ticket.contact.name,
                      time: format.dateTime(ticket.createdAt),
                    })}
                  </span>
                </span>
              ) : undefined
            }
            actions={
              ticket ? (
                <>
                  {ticket.canResolve ? (
                    <Button
                      variant='outline'
                      onClick={() => {
                        setResolveError(undefined);
                        setConfirming('open');
                      }}
                    >
                      {t('portal.resolve.action')}
                    </Button>
                  ) : null}
                  {/* Last of the header's actions (R4). */}
                  <RefreshButton
                    loading={request.loading}
                    onRefresh={refreshAll}
                  />
                </>
              ) : undefined
            }
          />
          {body}
        </PageContainer>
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
                {t('portal.resolve.description')}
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
  // The server marks the signed-in contact's own messages; a colleague of the same name reads by name.
  const customerName = (name: string, fromMe: boolean): string =>
    fromMe ? t('portal.ticket.you') : name;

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
        (ticket.description?.trim() || ticket.descriptionFiles?.length) ? (
          <li ref={firstRef} tabIndex={-1} className='outline-none'>
            <Message
              side='customer'
              author={customerName(ticket.contact.name, ticket.fromMe)}
              at={ticket.createdAt}
              format={format}
              files={ticket.descriptionFiles}
            >
              {ticket.description ?? ''}
            </Message>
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
          timeline.entries.map((message, index) => (
            <li
              key={message.id}
              ref={index === 0 && timeline.hasMore ? firstRef : undefined}
              data-entry-id={message.id}
              tabIndex={-1}
              className='outline-none'
            >
              <Message
                side={message.kind}
                author={
                  message.kind === 'support'
                    ? t('portal.ticket.support', { name: message.author.name })
                    : customerName(message.author.name, message.fromMe)
                }
                at={message.at}
                format={format}
                files={message.files}
              >
                {message.content}
              </Message>
            </li>
          ))
        )}
      </ol>
    </section>
  );
}

/** One message: who wrote it in words first; the side and the border only help (A2). F7: `sm:ml-12` / `sm:mr-12`. */
function Message({
  side,
  author,
  at,
  format,
  children,
  files,
}: {
  readonly side: 'customer' | 'support';
  readonly author: string;
  readonly at: string;
  readonly format: TicketFormat;
  readonly children: string;
  readonly files?: readonly AttachedFile[];
}): ReactElement {
  return (
    <article
      className={cn(
        'flex flex-col gap-2 rounded-lg border p-4',
        side === 'support'
          ? 'border-primary/20 bg-card sm:ml-12'
          : 'bg-muted sm:mr-12',
      )}
    >
      <header className='flex flex-wrap items-center gap-x-2 gap-y-1 text-sm'>
        <span className='font-medium'>{author}</span>
        <time
          dateTime={at}
          title={format.fullDateTime(at)}
          className='ml-auto text-xs text-muted-foreground'
        >
          {format.dateTime(at)}
        </time>
      </header>
      {children.trim() ? (
        // Files in the text are not cut off with it: it stands whole around them.
        hasInlineFiles(children) ? (
          <EntryMarkdown files={files}>{children}</EntryMarkdown>
        ) : (
          <LongText lines={5}>
            <EntryMarkdown files={files}>{children}</EntryMarkdown>
          </LongText>
        )
      ) : null}
      {/* What the text shows is not listed again. */}
      <EntryFiles files={filesOutsideText(files, children)} />
    </article>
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
  shared,
  onPosted,
  onStale,
  onNotFound,
  onAccessEnded,
  onClosedMeanwhile,
}: {
  readonly ticket: PortalTicket;
  readonly shared: boolean;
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
  const [text, setText] = useState(() => readDraft(userId, draftKey));
  const [sending, setSending] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<
    'failed' | 'closed' | 'sessionExpired'
  >();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // A resolve (by the customer or support) starts afresh: an earlier send's alert no longer applies (S11).
  const [seenStatus, setSeenStatus] = useState(ticket.customerStatus);
  if (seenStatus !== ticket.customerStatus) {
    setSeenStatus(ticket.customerStatus);
    if (ticket.customerStatus === 'resolved') setFailure(undefined);
  }
  const outcome = usePendingOutcome<ReplyInput>(
    `${userId}:portal:message:${ticket.id}`,
  );
  const [restored] = useState(() =>
    freshFiles(readDraftExtras(userId, draftKey).files ?? [], RETENTION_HOURS),
  );
  const pending = usePendingFiles({
    kind: 'portal',
    initial: restored.kept,
    onSessionExpired: () => setFailure('sessionExpired'),
    onChange: (files) => writeDraftExtras(userId, draftKey, { files }),
  });
  const drop = useFileDrop(pending);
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
  const addId = useId();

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
      textareaRef.current?.focus();
      return;
    }
    setFieldError(undefined);
    setFailure(undefined);
    setSending(true);
    const json: ReplyInput = again ?? {
      content: text.trim(),
      ...(pending.ids.length > 0 ? { fileIds: [...pending.ids] } : {}),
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
      textareaRef.current?.focus();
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

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (
      event.key === 'Enter' &&
      (event.metaKey || event.ctrlKey) &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void send();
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
    <section
      aria-label={t('portal.composer.label')}
      data-dragging={drop.dragging ? true : undefined}
      className='flex flex-col gap-3 rounded-lg border bg-card p-4 data-dragging:border-dashed data-dragging:border-primary sm:sticky sm:bottom-4'
      {...drop.handlers}
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void send(input)}
        check={check}
        onReleased={() => textareaRef.current?.focus()}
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
        <Textarea
          ref={textareaRef}
          value={text}
          readOnly={sending}
          aria-label={t('portal.composer.label')}
          aria-invalid={shownError ? true : undefined}
          placeholder={t('portal.composer.placeholder')}
          className='max-h-64 min-h-24'
          onChange={(event) => {
            setText(event.target.value);
            if (checking) setFieldError(contentError(event.target.value));
            // A new edit is a new attempt: the last send's alert no longer applies (S11).
            if (failure === 'failed' || failure === 'closed')
              setFailure(undefined);
          }}
          onKeyDown={onKeyDown}
          onPaste={pasteFiles(pending)}
        />
        <FieldDescription>
          {t('portal.composer.hint')}
          {shared ? ` ${t('portal.composer.hintShared')}` : ''}
        </FieldDescription>
        {shownError ? <FieldError>{shownError}</FieldError> : null}
      </Field>
      <DropHint dragging={drop.dragging} />
      {restored.expired > 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('attachments.expiredDropped', { count: restored.expired })}
        </p>
      ) : null}
      <AttachFilesField pending={pending} hideButton addButtonId={addId} />
      {blockedReason ? (
        <p className='text-sm text-muted-foreground'>{blockedReason}</p>
      ) : null}
      {/* Phone first: Attach files and Send share one row (attachments design §3.5). */}
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <span className='flex items-center gap-2'>
          <AddFilesButton id={addId} pending={pending} />
          <span className='hidden text-xs text-muted-foreground sm:inline'>
            <Kbd>
              {t('portal.composer.shortcut', { key: sendModifierKey() })}
            </Kbd>
          </span>
        </span>
        <Button
          disabled={sending || blockedReason !== null}
          focusableWhenDisabled
          onClick={() => void send()}
        >
          {sending ? <Spinner data-icon='inline-start' /> : null}
          {t('portal.composer.send')}
        </Button>
      </div>
    </section>
  );
}
