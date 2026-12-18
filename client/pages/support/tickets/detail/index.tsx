import { TicketInsightsContext, usePageInsights } from './ticket-insights.js';
import { TicketImChannel } from '../../im-channel/group-name.js';
import { IM_SOURCES } from '../../im-channel/use-im-acknowledgements.js';
import { ImReplyWindow } from '../../im-channel/reply-window.js';
import { TemplateDialog } from '../../whatsapp/template-dialog.js';
import { TicketMailNotice } from '../../mail/delivery-line.js';
import {
  TicketMailContext,
  useTicketMailState,
} from '../../mail/ticket-mail.js';
import {
  MailRecipientsContext,
  useMailRecipientsState,
} from '../../mail/recipients.js';
import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  LinkIcon,
  MergeIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  MoreHorizontalIcon,
  ScanSearchIcon,
  LanguagesIcon,
  PencilIcon,
  RefreshCwIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Link,
  Outlet,
  useHref,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';

import { BackButton } from '#components/back-button';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Skeleton } from '#components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { useListData } from '#hooks/use-list-data';
import { useMediaQuery } from '#hooks/use-media-query';
import { useTitleAway } from '#hooks/use-title-away';

import {
  TICKET_APPROVALS_TITLE_ID,
  TicketApprovalsCard,
} from '../../approvals/ticket-card.js';
import { DeleteDialog } from '../../delete-dialog.js';
import { statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { DetailSkeleton } from '../../skeletons.js';
import { TicketChannel } from '../channel.js';
import { useTicketFormat } from '../format.js';
import {
  TICKET_LIFECYCLE,
  useTicketLifecycle,
  useTicketOptions,
} from '../options.js';
import type {
  Entry,
  TicketDetail,
  TicketPageOutletContext,
  TicketsOutletContext,
} from '../types.js';
import {
  TICKET_TASKS_TITLE_ID,
  TicketTasksCard,
} from '../../tasks/ticket-card.js';
import { TicketAssistantPanel } from './assistant-panel.js';
import {
  AskAssistantButton,
  TicketAssistantBox,
  useAssistantPreview,
} from './ticket-assistant.js';
import { CustomerCard, PropertiesCard, SlaCard } from './cards.js';
import { ClaimButton } from './claim-button.js';
import {
  ASIDE,
  COLUMNS,
  COMPOSER_FOOT,
  COMPOSER_FOOT_PINNED,
  CONVERSATION,
  CONVERSATION_HEAD,
  MIDDLE,
  MIDDLE_EDGES,
  MIDDLE_EDGES_BESIDE_QUEUE,
  PINNED_COLUMNS,
  PINNED_GROW,
  PINNED_PAGE,
  OVER_PAGE_OUTLET,
  QUEUE,
  QUEUE_COLUMNS,
  QUEUE_COLUMNS_NO_SIDE,
} from './layout.js';
import { Composer } from './composer.js';
import { TicketSlaBadge } from './sla-badge.js';
import { TicketStatusButton } from './status-field.js';
import { TicketStepper } from './stepper.js';
import { DetailsToggle, RecordPhoneBar } from '../../record-phone-bar.js';
import { QueueError, QueueSkeleton, TicketQueue } from './queue.js';
import { Timeline } from './timeline.js';
import {
  TicketTitleMenu,
  TicketTitlePencil,
  TicketTitleText,
} from './title-edit.js';
import { useTimeline } from './timeline-data.js';
import { AgentWordsTranslationContext } from './agent-words-context.js';
import {
  OPENING,
  TITLE,
  useTicketTranslationState,
} from './translation-data.js';
import {
  createTranslationReads,
  TranslationReadsContext,
} from './translation-reads.js';
import { TranslateControl, TranslateIn } from './translation.js';
import { useLanguageName } from '../../languages.js';
import { useTicketsChanged } from '../../live.js';
import { Hint } from '#components/hint';
import { useInvestigationFreshness } from './investigation-freshness.js';

/** How often the open ticket is read again, so the SLA's remaining times keep up (design §3.4). */
const DETAIL_REFRESH_MS = 60_000;

/**
 * Route `:ticketId` under every view that lists tickets (a tickets tab, My tickets, a company's Tickets tab, a
 * contact's drawer): the ticket's own page, covering that view (design §3.4). It leaves by the back button, which
 * follows the parent it was opened from.
 */
export default function TicketPage({
  customerDrawers = false,
}: {
  /** The route has the company and contact drawers under it (`customer-drawers.tsx`), so the names open them. */
  readonly customerDrawers?: boolean;
}): ReactElement {
  const { ticketId = '' } = useParams();
  const parent = useOutletContext<Partial<TicketsOutletContext> | undefined>();
  const queue = parent?.queue;
  // Opened from a list of tickets, whose tools it hands over from the start: the list's column is laid out at once, with
  // placeholder rows until its tickets are read, so the ticket does not move aside when they arrive.
  const besideList = queue !== undefined || parent?.queueTools !== undefined;
  // Beside the list, the side column shows from xl up and is folded away below it, where three columns left the
  // conversation narrow; the bar's Details toggle shows or folds it either way, for every ticket opened from the list.
  const xl = useMediaQuery('(min-width: 80rem)');
  const [sideChoice, setSideChoice] = useState<boolean | null>(null);
  const sideOpen = sideChoice ?? xl;
  const side = besideList
    ? { open: sideOpen, toggle: () => setSideChoice(!sideOpen) }
    : undefined;
  // A row of the list changed an owner: the list reads again, and so does this ticket if it was the one.
  const [ownerRevision, setOwnerRevision] = useState(0);
  const reloadList = parent?.reload;
  const onOwnerChanged = useCallback(
    (id: string) => {
      reloadList?.();
      if (id === ticketId) setOwnerRevision((revision) => revision + 1);
    },
    [reloadList, ticketId],
  );
  return (
    <RouteChildPage>
      <PageContainer className={PINNED_PAGE}>
        {/* Two rows from lg up: the ticket's bar across the top (`bar` in TicketPageContent), and its columns under it;
            the list's tickets beside both. Without the bar, as while the ticket loads, the first row is empty. */}
        <div
          className={cn(
            besideList
              ? sideOpen
                ? QUEUE_COLUMNS
                : QUEUE_COLUMNS_NO_SIDE
              : COLUMNS,
            PINNED_COLUMNS,
            'lg:grid-rows-[auto_minmax(0,1fr)] lg:gap-y-0',
          )}
        >
          {/* Outside the key: another ticket opens beside the same list, which keeps its place and the focus. */}
          {besideList ? (
            <div
              className={cn(
                QUEUE,
                'min-[74rem]:col-start-1 min-[74rem]:row-span-2 min-[74rem]:row-start-1',
              )}
            >
              {queue ? (
                <TicketQueue
                  tickets={queue}
                  currentId={ticketId}
                  onOwnerChanged={onOwnerChanged}
                />
              ) : parent?.queueError !== undefined && reloadList ? (
                <QueueError error={parent.queueError} onRetry={reloadList} />
              ) : (
                <QueueSkeleton />
              )}
            </div>
          ) : null}
          <TicketPageContent
            key={ticketId}
            ticketId={ticketId}
            customerDrawers={customerDrawers}
            ownerRevision={ownerRevision}
            side={side}
          />
        </div>
      </PageContainer>
    </RouteChildPage>
  );
}

/** The ticket's columns and whatever stacks on them, in the grid `TicketPage` lays out. */
function useTicketPage({
  ticketId,
  customerDrawers,
  ownerRevision,
  side,
}: {
  readonly ticketId: string;
  readonly customerDrawers: boolean;
  readonly ownerRevision: number;
  /** Beside the list: whether the side column shows, and showing or folding it (`TicketPage`). */
  readonly side?: { readonly open: boolean; readonly toggle: () => void };
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const toaster = useToaster();
  const api = useApiClient();
  // The ticket's own address, without a drawer opened over it or the list's filters: what a colleague is sent to.
  const ticketHref = useHref('.');
  const navigate = useNavigate();
  const format = useTicketFormat();
  const parent = useOutletContext<Partial<TicketsOutletContext> | undefined>();
  const reloadList = parent?.reload;
  // Opened over a task page: its Tasks card's titles read as plain text (one level of nesting, tasks design §3.1).
  const nested = parent?.nested === true;
  // Beside a list of tickets, read or still being read (`TicketPage`).
  const queue = parent?.queue !== undefined || parent?.queueTools !== undefined;
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [customerOnly, setCustomerOnly] = useState(false);
  // Below lg the timeline or the side column, one at a time, the Details button at the top switching between them,
  // rather than one column under the other.
  const [pane, setPane] = useState<'timeline' | 'details'>('timeline');
  // From lg up, where the side column stands beside the conversation: the bar across both (`bar`).
  const wide = useMediaQuery('(min-width: 1024px)');
  // From 74rem up, where the list stands beside the ticket (`QUEUE`) and the side column may be folded away.
  const besideList = useMediaQuery('(min-width: 74rem)') && Boolean(side);
  const sideFolded = besideList && side?.open === false;
  // Below md, where the toolbar heads the page: the ticket's marks move up into it, and the status shows as its icon.
  const phone = useMediaQuery('(max-width: 767px)');
  // On a phone, whether the title has scrolled up under the toolbar, which then shows its first line.
  const headRef = useRef<HTMLDivElement>(null);
  const clearFocusTask = useCallback(() => setFocusTaskId(null), []);
  const [focusApprovalId, setFocusApprovalId] = useState<string | null>(null);
  const clearFocusApproval = useCallback(() => setFocusApprovalId(null), []);
  // A task or an approval brought into view (a dialog over the ticket created or linked it) is in the side column: its
  // tab opens.
  const focusTask = useCallback((id: string | null) => {
    setFocusTaskId(id);
    if (id) setPane('details');
  }, []);
  const focusApproval = useCallback((id: string | null) => {
    setFocusApprovalId(id);
    if (id) setPane('details');
  }, []);

  const request = useListData<{ data: TicketDetail }>(
    `tickets/${encodeURIComponent(ticketId)}`,
  );
  const { reload: reloadTicket, replaceData } = request;
  const [gone, setGone] = useState(false);
  const notFound = gone || statusOf(request.error) === 404;
  const ticket = notFound ? undefined : request.data?.data;
  const insights = usePageInsights(ticketId, Boolean(ticket));
  const timeline = useTimeline(ticketId);
  const { reloadNewest, append } = timeline;
  // The title translated when a colleague asked for it, by itself as each message is, under the title as the customer
  // wrote it; translations from before carried it with the description. Read again with the timeline, as its
  // translations are.
  // The page's reads of the ticket's translations, shared by the title, the timeline and the reply box: one request for
  // what they open with, whichever reads first.
  const translationReads = useMemo(
    () => createTranslationReads(api, ticketId),
    [api, ticketId],
  );
  // The title they are read for, known as soon as the ticket is, before any part reads (layout effects run first): a
  // rename while the timeline is still on its way leaves behind what the reply box read before it.
  const shownTitle = ticket?.title;
  useLayoutEffect(() => {
    if (shownTitle !== undefined) translationReads.retitle(shownTitle);
  }, [translationReads, shownTitle]);
  const titleTranslations = useTicketTranslationState(
    ticketId,
    timeline.entries,
    translationReads,
    shownTitle,
  );
  const titlePiece = titleTranslations.items.get(TITLE);
  const opening = titleTranslations.items.get(OPENING);
  const titleSource = titlePiece?.text ? titlePiece : opening;
  // What the agents wrote can be translated to read where translating is on and the viewer handles the ticket; which of
  // it is kept translated into which language, for the menu to mark.
  const agentWordsEnabled =
    titleTranslations.meta?.enabled === true && ticket?.can.handle === true;
  const keptText = useListData<{
    data: { textHash: string; targetLanguage: string }[];
  }>(`tickets/${encodeURIComponent(ticketId)}/textTranslations`, {
    active: agentWordsEnabled,
  });
  const keptTextTranslations = useMemo(() => {
    const kept = new Map<string, string[]>();
    for (const row of keptText.data?.data ?? [])
      kept.set(row.textHash, [
        ...(kept.get(row.textHash) ?? []),
        row.targetLanguage,
      ]);
    return kept;
  }, [keptText.data]);
  const translatedTitle = titlePiece?.text ?? opening?.title;
  // Nothing is translated until asked, the title no more than a message.
  const titleTranslatable =
    ticket?.can.handle === true &&
    titleTranslations.meta?.enabled === true &&
    Boolean(ticket.title.trim());
  const titleFrom = titleSource?.language ?? null;
  const titleInto = titleSource?.targetLanguage ?? null;
  const languageName = useLanguageName();
  const shownOwnerRevisionRef = useRef(ownerRevision);
  useEffect(() => {
    if (shownOwnerRevisionRef.current === ownerRevision) return;
    shownOwnerRevisionRef.current = ownerRevision;
    reloadTicket();
    reloadNewest();
  }, [ownerRevision, reloadTicket, reloadNewest]);
  // Opened from a list, the tags and sub-statuses it read; read here only when nothing behind has them.
  const ownTicketOptions = useTicketOptions(!parent?.ticketOptions);
  const ticketOptions = parent?.ticketOptions ?? ownTicketOptions;
  const lifecycle = useTicketLifecycle(TICKET_LIFECYCLE, ticketId);

  useEffect(() => {
    if (statusOf(request.error) === 404) reloadList?.();
  }, [request.error, reloadList]);

  const refreshAll = useCallback(() => {
    reloadTicket();
    reloadNewest();
    reloadList?.();
  }, [reloadTicket, reloadNewest, reloadList]);
  // A task linked, unlinked, created or changed over this page: its timeline records it (tasks design §3.7).
  const tasksChanged = useCallback(() => {
    reloadTicket();
    reloadNewest();
    reloadList?.();
  }, [reloadTicket, reloadNewest, reloadList]);
  // An approval opened over this ticket was deleted: its card's title takes the focus (approvals design §3.7).
  const focusApprovalsTitle = useCallback(() => {
    const focus = (): void =>
      document.getElementById(TICKET_APPROVALS_TITLE_ID)?.focus();
    requestAnimationFrame(focus);
    window.setTimeout(() => {
      if (document.activeElement === document.body) focus();
    }, 400);
  }, []);
  const focusTasksTitle = useCallback(() => {
    const focus = (): void =>
      document.getElementById(TICKET_TASKS_TITLE_ID)?.focus();
    requestAnimationFrame(focus);
    window.setTimeout(() => {
      if (document.activeElement === document.body) focus();
    }, 400);
  }, []);
  // What the panel read of the investigation: the More menu offers the first look.
  const investigation = useInvestigationFreshness(ticketId);
  // The side column waits for the first reads of its cards that read their own data — the assistant panel, the tasks
  // and the approvals (or a moment at most) — so nothing in it jumps when one arrives.
  const [asideTimedOut, setAsideTimedOut] = useState(false);
  const [asideSettled, setAsideSettled] = useState({
    assistant: false,
    tasks: false,
    approvals: false,
  });
  const asideReady =
    asideTimedOut || Object.values(asideSettled).every(Boolean);
  const showAside = useCallback(() => setAsideTimedOut(true), []);
  const assistantSettled = useCallback(
    () => setAsideSettled((old) => ({ ...old, assistant: true })),
    [],
  );
  const tasksSettled = useCallback(
    () => setAsideSettled((old) => ({ ...old, tasks: true })),
    [],
  );
  const approvalsSettled = useCallback(
    () => setAsideSettled((old) => ({ ...old, approvals: true })),
    [],
  );
  // The assistant's conversation, at the conversation's foot beside Reply and Note while the agents and the assistant
  // are on (as the assistant panel reads it).
  const [assistantOn, setAssistantOn] = useState(false);
  const [asking, setAsking] = useState(false);
  // Why the chat's platform takes no reply now, which the reply window above the composer reads and Reply says.
  const [replyShut, setReplyShut] = useState<string | null>(null);
  // Its list, read while it is closed, so it opens at its size.
  const assistantPreview = useAssistantPreview(
    ticketId,
    assistantOn && !asking,
  );
  const ticketLoaded = request.data !== undefined;
  useEffect(() => {
    if (!ticketLoaded || asideReady) return;
    const timer = window.setTimeout(showAside, 1500);
    return () => window.clearTimeout(timer);
  }, [ticketLoaded, asideReady, showAside]);
  // A ticket opens at its newest entry, with the summary and its next step under it over the reply box, as a
  // conversation does (since 2026-11-30, when the summary moved to the timeline's foot): once its timeline and the
  // panel that puts the summary there have been read. One opened at a message's link goes to that message instead.
  const openedAtEndRef = useRef<string | null>(null);
  const timelineLoaded = timeline.entries !== undefined;
  useEffect(() => {
    if (
      !ticketLoaded ||
      !timelineLoaded ||
      !asideReady ||
      openedAtEndRef.current === ticketId
    )
      return;
    openedAtEndRef.current = ticketId;
    if (location.hash.startsWith('#entry-')) return;
    requestAnimationFrame(() => {
      conversationEndRef.current?.scrollIntoView?.({ block: 'end' });
    });
  }, [ticketLoaded, timelineLoaded, asideReady, ticketId, location.hash]);

  const onSaved = useCallback(
    (saved: TicketDetail) => {
      replaceData({ data: saved });
      // Each change writes its activity entry (C-16).
      reloadNewest();
      reloadList?.();
    },
    [replaceData, reloadNewest, reloadList],
  );
  const onNotFound = useCallback(() => {
    setGone(true);
    reloadList?.();
  }, [reloadList]);

  // Someone else moved the ticket on: the polled lifecycle view is ahead of the page (design §3.4).
  const polledVersion = lifecycle.view?.version ?? null;
  const shownVersion = ticket?.version;
  useEffect(() => {
    if (
      polledVersion !== null &&
      shownVersion !== undefined &&
      polledVersion > shownVersion
    )
      refreshAll();
  }, [polledVersion, shownVersion, refreshAll]);
  useEffect(() => {
    // What others write and do shows up by itself, so the page has no Refresh (guideline R4): every minute while it is
    // looked at, and on coming back to it.
    const refresh = (): void => {
      if (document.visibilityState !== 'visible') return;
      reloadTicket();
      reloadNewest();
    };
    const timer = window.setInterval(refresh, DETAIL_REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reloadTicket, reloadNewest]);
  // And at once when this ticket is changed, by anyone or by mail coming in; the minute above catches what is not said.
  useTicketsChanged((ids) => {
    if (ids.length > 0 && !ids.includes(ticketId)) return;
    reloadTicket();
    reloadNewest();
  });

  const [editingTitle, setEditingTitle] = useState(false);
  // The title's translation, folded away as a message's can be.
  const [titleTranslationOpen, setTitleTranslationOpen] = useState(true);
  const [titleElement, setTitleElement] = useState<HTMLSpanElement | null>(
    null,
  );
  // Called as an overlay over the page closes: the dialog hands focus back to its trigger once its exit has run, and
  // that trigger (a menu item) is gone by then, so the title is focused again if focus fell to the page.
  const focusTitle = useCallback(() => {
    requestAnimationFrame(() => titleElement?.focus());
    window.setTimeout(() => {
      if (document.activeElement === document.body) titleElement?.focus();
    }, 400);
  }, [titleElement]);
  // Opened right after it was created: the title takes the focus (design I-3).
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

  const titleAway = useTitleAway(headRef, !wide && ticket !== undefined);
  const conversationEndRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  // Where the panel puts the ticket's summary, at the timeline's foot.
  const [summarySlot, setSummarySlot] = useState<HTMLDivElement | null>(null);
  const onPosted = useCallback(
    (entries: readonly Entry[], saved: TicketDetail) => {
      replaceData({ data: saved });
      append(entries);
      reloadNewest();
      reloadList?.();
      requestAnimationFrame(() => {
        conversationEndRef.current?.scrollIntoView?.({ block: 'nearest' });
        endRef.current?.scrollIntoView?.({ block: 'nearest' });
      });
    },
    [replaceData, append, reloadNewest, reloadList],
  );

  const outletContext = useMemo<TicketPageOutletContext | undefined>(
    () =>
      ticket
        ? {
            ticket,
            onSaved,
            onNotFound,
            focusTitle,
            reload: tasksChanged,
            // The company or contact drawer's record was deleted: back on the ticket's title.
            afterDelete: focusTitle,
            focusAfterDelete: focusTasksTitle,
            nested: true,
            fromTicket: {
              id: ticket.id,
              number: ticket.number,
              title: ticket.title,
              substatus: ticket.substatus,
              owner: ticket.owner,
            },
            focusTask,
            focusApproval,
            focusAfterApprovalDelete: focusApprovalsTitle,
          }
        : undefined,
    [
      ticket,
      onSaved,
      onNotFound,
      focusTitle,
      tasksChanged,
      focusTasksTitle,
      focusTask,
      focusApproval,
      focusApprovalsTitle,
    ],
  );

  const pausedDefault = ticketOptions.options?.substatuses.paused.find(
    (item) => item.isDefault,
  );
  const closedStatus = ticketOptions.options?.substatuses.done.find(
    (item) => item.key === 'closed',
  );

  const canDelete = ticket?.can.delete === true;
  // Only a ticket entered by hand has a description of the team's; any other's title is changed in place.
  // A ticket merged into another is worked on there: its title, properties and claim are read only.
  const merged = Boolean(ticket?.mergedIntoId);
  const canEdit =
    ticket?.can.handle === true && ticket.source === 'manual' && !merged;
  // A ticket with mail shows how each reply's mail went beside the reply, and may be merged into another (mail design).
  const hasMail = Boolean(
    ticket &&
    (ticket.hasMailThread ||
      ticket.source === 'email' ||
      ticket.source === 'form'),
  );
  const ticketMail = useTicketMailState(ticket?.id ?? ticketId, {
    enabled: hasMail,
    canHandle: ticket?.can.handle === true,
    revision: `${request.revision}:${ticket?.version ?? ''}`,
  });
  // Whom replies by mail go to and are copied to: the composer says it above a reply, the customer card changes the Cc.
  const mailRecipients = useMailRecipientsState(ticket?.id ?? ticketId, {
    enabled: Boolean(ticket?.hasMailThread),
    canEdit: ticket?.can.handle === true,
    revision: `${request.revision}:${ticket?.version ?? ''}`,
  });
  const mergeGrant = useCan({
    resource: { type: 'settings', id: 'support.mailOperations' },
    action: 'merge',
  });
  const canMerge =
    hasMail &&
    ticket?.can.handle === true &&
    mergeGrant.can &&
    ticketMail !== null &&
    !ticketMail.mergedIntoId;
  // The ticket's own actions: beside its title, or on a phone in the toolbar above it.
  const edges = queue ? MIDDLE_EDGES_BESIDE_QUEUE : MIDDLE_EDGES;
  return {
    ticketId,
    customerDrawers,
    side,
    edges,
    t,
    location,
    toaster,
    ticketHref,
    navigate,
    format,
    reloadList,
    nested,
    queue,
    focusTaskId,
    deleteOpen,
    setDeleteOpen,
    customerOnly,
    setCustomerOnly,
    pane,
    setPane,
    wide,
    besideList,
    sideFolded,
    phone,
    headRef,
    clearFocusTask,
    focusApprovalId,
    clearFocusApproval,
    request,
    reloadTicket,
    notFound,
    ticket,
    insights,
    timeline,
    translationReads,
    titleTranslations,
    titlePiece,
    agentWordsEnabled,
    keptText,
    keptTextTranslations,
    translatedTitle,
    titleTranslatable,
    titleFrom,
    titleInto,
    languageName,
    ticketOptions,
    lifecycle,
    refreshAll,
    tasksChanged,
    investigation,
    asideReady,
    assistantSettled,
    tasksSettled,
    approvalsSettled,
    assistantOn,
    setAssistantOn,
    asking,
    setAsking,
    replyShut,
    setReplyShut,
    assistantPreview,
    onSaved,
    onNotFound,
    editingTitle,
    setEditingTitle,
    titleTranslationOpen,
    setTitleTranslationOpen,
    setTitleElement,
    notFoundRef,
    titleAway,
    conversationEndRef,
    endRef,
    summarySlot,
    setSummarySlot,
    onPosted,
    outletContext,
    pausedDefault,
    closedStatus,
    canDelete,
    merged,
    canEdit,
    ticketMail,
    mailRecipients,
    canMerge,
  };
}
function TicketPageContent(props: {
  readonly ticketId: string;
  readonly customerDrawers: boolean;
  readonly ownerRevision: number;
  /** Beside the list: whether the side column shows, and showing or folding it (`TicketPage`). */
  readonly side?: { readonly open: boolean; readonly toggle: () => void };
}) {
  const model = useTicketPage(props);
  const {
    ticketId,
    edges,
    t,
    location,
    navigate,
    format,
    reloadList,
    deleteOpen,
    setDeleteOpen,
    sideFolded,
    request,
    reloadTicket,
    notFound,
    ticket,
    insights,
    translationReads,
    agentWordsEnabled,
    keptText,
    keptTextTranslations,
    notFoundRef,
    outletContext,
    mailRecipients,
  } = model;
  const header = <TicketHeading model={model} />;

  let body: ReactElement;
  if (notFound || (request.error && !ticket)) {
    const failure = (
      <LoadError
        ref={notFoundRef}
        error={notFound ? undefined : request.error}
        notFound={notFound}
        notFoundMessage={t('tickets.error.notFound')}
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
            {t('navigation.back')}
          </Button>
        }
      />
    );
    // A failed read has the header alone above the error; a ticket that is gone has nothing to head. The padding is what
    // the fixed page's columns take back from the page.
    body = (
      <div className='flex min-w-0 flex-col gap-6 lg:col-span-2 lg:row-start-2 lg:min-h-0 lg:py-8'>
        {notFound ? null : header}
        {failure}
      </div>
    );
  } else if (!ticket) {
    body = (
      <>
        <div className={cn(MIDDLE, 'lg:row-start-2')}>
          <div className={cn(CONVERSATION, edges)}>
            <div className={cn(CONVERSATION_HEAD, edges)}>{header}</div>
            <div
              role='status'
              aria-label={t('status.loading')}
              className='flex flex-col gap-3'
            >
              <Skeleton className='h-24 w-full' />
              <Skeleton className='h-5 w-2/3' />
              <Skeleton className='h-24 w-full' />
            </div>
          </div>
        </div>
        <div className={cn(ASIDE, 'lg:row-start-2', sideFolded && 'lg:hidden')}>
          <DetailSkeleton />
        </div>
      </>
    );
  } else {
    body = (
      // As a company's page: the header heads the left column, so the side column starts at the top of the page.
      <MailRecipientsContext value={mailRecipients}>
        <TicketBar model={model} />
        <TicketConversation model={model} />
        {/* Below the conversation on a narrow screen, beside it from lg up (design §3.4). */}
        <TicketAside model={model} />
      </MailRecipientsContext>
    );
  }

  return (
    <>
      {/* What the agents wrote can be translated to read where translating is on and the viewer handles the ticket. */}
      <AgentWordsTranslationContext
        value={{
          ticketId,
          enabled: agentWordsEnabled,
          kept: keptTextTranslations,
          refresh: keptText.reload,
        }}
      >
        <TranslationReadsContext value={translationReads}>
          <TicketInsightsContext value={insights}>{body}</TicketInsightsContext>
        </TranslationReadsContext>
      </AgentWordsTranslationContext>
      <DeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        target={
          ticket
            ? {
                name: ticket.title,
                path: `tickets/${encodeURIComponent(ticket.id)}`,
              }
            : null
        }
        title={(name) => t('tickets.delete.title', { name })}
        description={t('tickets.delete.description')}
        success={(name) =>
          t('tickets.delete.success', {
            number: ticket ? format.number(ticket.number) : '',
            name,
          })
        }
        refusals={{
          TICKET_NOT_MANUAL: t('tickets.delete.notManual'),
          TICKET_HAS_APPROVALS: t('tickets.delete.hasApprovals'),
        }}
        onDeleted={() => {
          setDeleteOpen(false);
          // Back to the list it stood in, which reads again and may open the next ticket in its place.
          reloadList?.();
          void navigate(
            { pathname: '..', search: location.search },
            { relative: 'route', replace: true },
          );
        }}
        onUncertain={reloadTicket}
      />
      {/* The edit dialog, the task dialogs and a linked task's page stack on this page (I9), a layer over all of it. */}
      {outletContext ? (
        <div className={OVER_PAGE_OUTLET}>
          <Outlet context={outletContext} />
        </div>
      ) : null}
    </>
  );
}

function TicketHeaderActions({
  model,
}: {
  model: ReturnType<typeof useTicketPage>;
}) {
  const {
    side,
    t,
    location,
    toaster,
    ticketHref,
    navigate,
    setDeleteOpen,
    customerOnly,
    setCustomerOnly,
    pane,
    setPane,
    wide,
    besideList,
    phone,
    ticket,

    ticketOptions,
    lifecycle,
    refreshAll,
    investigation,
    canDelete,
    merged,
    canEdit,
    canMerge,
  } = model;
  if (!ticket) return null;
  return (
    <>
      {/* The ticket's status, first: changed here on every width, as the side column has no status row. */}
      <TicketStatusButton
        ticket={ticket}
        options={ticketOptions.options}
        editable={ticket.can.handle && !merged}
        client={lifecycle.client}
        onChanged={refreshAll}
        iconOnly={phone}
      />
      {/* A way of reading the timeline: a toggle of its own where there is room, a check in the menu on a phone. Its
          mark folds the timeline, as speech bubbles read as the way into a conversation. While on, the timeline says so
          above it, with the way back. */}
      {phone ? null : (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant='ghost'
                size='icon-sm'
                aria-pressed={customerOnly}
                aria-label={t('tickets.timeline.customerOnly')}
                className='aria-pressed:bg-primary/10 aria-pressed:text-primary'
                onClick={() => setCustomerOnly((on) => !on)}
              />
            }
          >
            {/* Folding the timeline to the customer's words, and open again: what pressing it does next. */}
            {customerOnly ? <ChevronsUpDownIcon /> : <ChevronsDownUpIcon />}
          </TooltipTrigger>
          <TooltipContent>
            {customerOnly
              ? t('tickets.timeline.showAll')
              : t('tickets.timeline.customerOnly')}
          </TooltipContent>
        </Tooltip>
      )}
      {/* Below lg, where the side column does not stand beside the conversation: what it holds, in the conversation's
          place, and back again. */}
      {/* Beside the list, the same button shows or folds the side column. */}
      {wide ? (
        besideList && side ? (
          <DetailsToggle shown={side.open} onToggle={side.toggle} />
        ) : null
      ) : (
        <DetailsToggle
          shown={pane === 'details'}
          onToggle={() =>
            setPane((shown) => (shown === 'details' ? 'timeline' : 'details'))
          }
        />
      )}
      {/* What it holds, and it is not there when it would hold nothing. */}
      {/* Always there: anyone who can see the ticket can pass on its link. */}
      {ticket ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant='ghost'
                size='icon-sm'
                className='-mr-1.5'
                aria-label={t('support.actions.moreActions')}
              />
            }
          >
            <MoreHorizontalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' className='w-auto min-w-40'>
            {phone ? (
              <DropdownMenuGroup>
                <DropdownMenuCheckboxItem
                  checked={customerOnly}
                  onCheckedChange={(checked) => setCustomerOnly(checked)}
                  // The timeline changes under the menu: it closes, so the choice is seen at once.
                  closeOnClick
                >
                  <ChevronsDownUpIcon />
                  {t('tickets.timeline.customerOnly')}
                </DropdownMenuCheckboxItem>
              </DropdownMenuGroup>
            ) : null}
            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={() => {
                  void copyText(
                    new URL(ticketHref, window.location.origin).href,
                  ).then((copied) =>
                    toaster.show(
                      copied
                        ? {
                            type: 'success',
                            title: t('tickets.linkCopied'),
                          }
                        : {
                            type: 'error',
                            title: t('support.copyFailed'),
                          },
                    ),
                  );
                }}
              >
                <LinkIcon />
                {t('tickets.copyLink')}
              </DropdownMenuItem>
              {/* Looking into a ticket nobody looked into yet: once one has, looking again is on its note. */}
              {investigation?.on &&
              !investigation.noteEntryId &&
              !investigation.pending ? (
                <DropdownMenuItem onClick={investigation.investigate}>
                  <ScanSearchIcon />
                  {t('ticketAgent.investigateTicket')}
                </DropdownMenuItem>
              ) : null}
              {/* Only a ticket entered by hand has a description of the team's, changed here; any other's title is
                    changed in place, by a double-click or the pencil after it. */}
              {canEdit ? (
                <DropdownMenuItem
                  onClick={() =>
                    void navigate({
                      pathname: 'edit',
                      search: location.search,
                    })
                  }
                >
                  <PencilIcon />
                  {t('support.actions.edit')}
                </DropdownMenuItem>
              ) : null}
              {canMerge ? (
                <DropdownMenuItem
                  onClick={() =>
                    void navigate({
                      pathname: 'merge',
                      search: location.search,
                    })
                  }
                >
                  <MergeIcon />
                  {t('mail.merge')}
                </DropdownMenuItem>
              ) : null}
              {canDelete ? (
                <DropdownMenuItem
                  variant='destructive'
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2Icon />
                  {t('support.actions.delete')}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </>
  );
}

function TicketBar({ model }: { model: ReturnType<typeof useTicketPage> }) {
  const {
    format,
    queue,
    wide,
    sideFolded,
    phone,
    ticket,
    titleAway,
    mailRecipients,
  } = model;
  if (!ticket) return null; // The ticket's number, its channel, its company and its SLA: above its title, or from lg up in the bar across the page.
  const ticketActions = <TicketHeaderActions model={model} />;
  const marks = ticket ? (
    <>
      {/* The number first, the channel's mark close after it, so the two read as one: which ticket, and where it came in. */}
      <span className='flex shrink-0 items-center gap-1.5'>
        <span className='tabular-nums'>{format.number(ticket.number)}</span>
        {IM_SOURCES.has(ticket.source) ? (
          <TicketImChannel ticketId={ticket.id} source={ticket.source} />
        ) : (
          <TicketChannel
            source={ticket.source}
            large
            // Under the pointer, the support mailbox a ticket by mail was written to, which replies go from.
            place={mailRecipients?.data.mailbox?.address}
          />
        )}
      </span>
      {/* The company after a dot, as a list row has it: the short name, the full one on hover. Only the name gives way
          to a narrow column, so the SLA after it always shows whole. */}
      {ticket.company ? (
        <Hint
          text={ticket.company.name}
          render={<span className='flex min-w-0 items-center gap-1.5' />}
        >
          <span aria-hidden className='text-muted-foreground/60'>
            ·
          </span>
          <span className='min-w-0 truncate'>
            {ticket.company.shortName || ticket.company.name}
          </span>
        </Hint>
      ) : null}
      {ticket.sla.status !== 'none' ? (
        <span className='inline-flex shrink-0'>
          <TicketSlaBadge sla={ticket.sla} done={ticket.status === 'done'} />
        </span>
      ) : null}
    </>
  ) : undefined;
  // Back to the page the person came from (`.agents/rules/shell.md`, "Back button"). Not while the list's tickets stand
  // beside it (from 74rem up, see QUEUE): the list is already in view.
  const backButton = (
    <span className={queue ? 'min-[74rem]:hidden' : undefined}>
      <BackButton />
    </span>
  );
  // From lg up a bar runs across the conversation and the side column, as tall as the list's bar beside it: the way back,
  // the ticket's marks on the left and its actions on the right, so the conversation's column keeps its width for the
  // title. The title then scrolls with the conversation rather than staying above it.
  const bar =
    wide && ticket ? (
      <div
        className={cn(
          'flex min-w-0 items-center gap-2 border-b bg-background py-1.5 lg:col-span-2 lg:row-start-1 lg:-mr-8 lg:-ml-8 lg:pr-4 lg:pl-8',
          queue && 'min-[74rem]:-ml-6 min-[74rem]:pl-6',
          sideFolded && 'lg:col-span-1',
        )}
      >
        {/* The arrow's glyph, not its button, in line with the title below; then, where the list is not beside the
            ticket, its previous and next tickets, as below lg. */}
        <span
          className={cn(
            '-ml-2 flex shrink-0 items-center gap-1',
            queue && 'min-[74rem]:hidden',
          )}
        >
          <BackButton />
          <TicketStepper ticketId={ticket.id} />
        </span>
        <div className='flex h-8 min-w-0 items-center gap-2 text-sm text-muted-foreground'>
          {marks}
        </div>
        <div className='ml-auto flex shrink-0 items-center gap-1'>
          {ticketActions}
        </div>
      </div>
    ) : null;

  // Below lg, the top of the page, held there as it scrolls (`RecordPhoneBar`). On a phone the ticket's place in the
  // list is left to assistive technology: the marks take its room.
  const phoneBar =
    !wide && ticket ? (
      <RecordPhoneBar
        back={backButton}
        steps={<TicketStepper ticketId={ticket.id} position={!phone} />}
        lead={marks}
        actions={ticketActions}
        title={ticket.title}
        titleAway={titleAway}
      />
    ) : null;
  return (
    <>
      {bar}
      {phoneBar}
    </>
  );
}

function TranslatedHeading({
  model,
}: {
  model: ReturnType<typeof useTicketPage>;
}) {
  const {
    t,
    ticket,
    titleTranslations,
    titlePiece,
    translatedTitle,
    titleFrom,
    titleInto,
    languageName,
    titleTranslationOpen,
    setTitleTranslationOpen,
  } = model;
  if (!ticket) return null;
  return (
    // Laid out as a message's translation is: where it came from and into which language, translating it again
    // and folding it away on a line of their own, the translation under them. Set apart by the same dashed rule.
    <span className='mt-1 flex flex-col gap-1.5 border-t border-dashed border-foreground/15 pt-2'>
      <span className='flex items-center gap-1.5 text-xs text-muted-foreground'>
        <LanguagesIcon aria-hidden className='size-3.5 shrink-0' />
        <span className='min-w-0 truncate'>
          {titleFrom && titleInto
            ? t('tickets.translation.fromInto', {
                language: languageName(titleFrom),
                target: languageName(titleInto),
              })
            : titleInto
              ? t('tickets.translation.into', {
                  target: languageName(titleInto),
                })
              : t('tickets.translation.label')}
        </span>
        {ticket.can.handle === true && titlePiece?.text && titleInto ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-xs'
                  aria-label={t('tickets.translation.retry')}
                  className='text-muted-foreground'
                  onClick={() =>
                    void titleTranslations.translate(TITLE, titleInto, true)
                  }
                />
              }
            >
              <RefreshCwIcon />
            </TooltipTrigger>
            <TooltipContent>{t('tickets.translation.retry')}</TooltipContent>
          </Tooltip>
        ) : null}
        <Button
          type='button'
          variant='link'
          size='sm'
          className='ml-auto h-auto shrink-0 p-0 text-xs font-normal text-muted-foreground no-underline hover:text-foreground hover:no-underline'
          aria-expanded={titleTranslationOpen}
          onClick={() => setTitleTranslationOpen((open) => !open)}
        >
          {titleTranslationOpen
            ? t('tickets.translation.hide')
            : t('tickets.translation.show')}
        </Button>
      </span>
      {titleTranslationOpen ? (
        <span className='block text-sm break-words text-foreground'>
          {translatedTitle}
        </span>
      ) : null}
    </span>
  );
}

function TitleActions({ model }: { model: ReturnType<typeof useTicketPage> }) {
  const {
    phone,
    ticket,
    titleTranslations,
    titleTranslatable,
    editingTitle,
    setEditingTitle,
    merged,
  } = model;
  if (!ticket) return null;
  return (
    <>
      {phone &&
      !editingTitle &&
      (titleTranslatable || (ticket.can.handle && !merged)) ? (
        // On a phone, one More menu at the right end of the title's first line, as a message's stands at its
        // top right, holding the ways to translate and edit it. Its box is one of the title's lines high (`1lh`,
        // the title's line height, so no font size of its own here), the button centred in it.
        <span className='flex h-[1lh] shrink-0 items-center font-normal [&>button]:size-6 [&>button_svg]:size-3.5!'>
          <TicketTitleMenu
            translate={
              titleTranslatable ? (
                <TranslateIn place='menu'>
                  <TranslateControl
                    translated={titleTranslations.translated.get(TITLE)}
                    onTranslate={(language) =>
                      void titleTranslations.translate(TITLE, language)
                    }
                  />
                </TranslateIn>
              ) : undefined
            }
            onEdit={
              ticket.can.handle && !merged
                ? () => setEditingTitle(true)
                : undefined
            }
          />
        </span>
      ) : titleTranslatable && !editingTitle ? (
        // The translate control, then the pencil, after the title's last word. With a mouse they take no room
        // until the header is pointed at (or one of them is focused or has its menu open), so the title fills its
        // lines as it would without them; shown, they stand beside its last word where they fit, else on a line
        // of their own under it, pushing what follows down. Always there on a touch screen.
        // Centred on the title's text, not its line: `align-middle` puts the icons' middle at the middle of the
        // title's lowercase letters (half its x-height above the baseline), and the slight lift meets Chinese
        // characters, which stand a little higher; a line's middle sat above the words of a Latin title, its
        // descenders' room below them.
        <>
          {/* The room between the last word and the icons, a box of its own: on the same line it parts them, and
                    when the icons go onto a line of their own it stays at the end of the last, so they start the new
                    one at the title's left edge (`-ml`: the icon, not its button's padding). */}
          <span
            aria-hidden
            className={cn(
              'inline-block w-4',
              'md:pointer-fine:hidden md:pointer-fine:[header:hover_&]:inline-block md:pointer-fine:[header:focus-within_&]:inline-block',
              'md:pointer-fine:[header:has([data-popup-open])_&]:inline-block',
            )}
          />
          <span
            className={cn(
              '-ml-1.25 inline-flex -translate-y-[0.05em] items-center gap-1 align-middle font-normal',
              'md:pointer-fine:hidden md:pointer-fine:[header:hover_&]:inline-flex md:pointer-fine:focus-within:inline-flex',
              'md:pointer-fine:has-[[data-popup-open]]:inline-flex',
            )}
          >
            <span className='flex text-sm [&_button]:size-6 [&_svg]:size-3.5!'>
              <TranslateControl
                translated={titleTranslations.translated.get(TITLE)}
                onTranslate={(language) =>
                  void titleTranslations.translate(TITLE, language)
                }
              />
            </span>
            {ticket.can.handle && !merged ? (
              <TicketTitlePencil inline onEdit={() => setEditingTitle(true)} />
            ) : null}
          </span>
        </>
      ) : ticket.can.handle && !merged && !editingTitle ? (
        <TicketTitlePencil onEdit={() => setEditingTitle(true)} />
      ) : null}
    </>
  );
}

function TicketHeading({ model }: { model: ReturnType<typeof useTicketPage> }) {
  const {
    t,
    queue,
    wide,
    phone,
    request,
    notFound,
    ticket,
    titlePiece,
    translatedTitle,
    onSaved,
    onNotFound,
    editingTitle,
    setEditingTitle,
    setTitleElement,
  } = model;
  const backButton = (
    <span className={queue ? 'min-[74rem]:hidden' : undefined}>
      <BackButton />
    </span>
  );
  return (
    <PageHeader
      // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button"). Not while the
      // list's tickets stand beside it (from xl up, see QUEUE): the list is already in view.
      back={wide || ticket ? undefined : backButton}

      compact
      // The title's translation is part of the ticket, read whole on a phone too.
      fullDescription
      description={
        ticket && titlePiece?.state === 'pending' ? (
          // On its way: said under the title, where there is room, not beside it.
          <span
            role='status'
            className='mt-1 flex items-center gap-1 text-xs text-muted-foreground'
          >
            <Spinner className='size-3 shrink-0' />
            {t('tickets.translation.pending')}
          </span>
        ) : ticket && translatedTitle ? (
          <TranslatedHeading model={model} />
        ) : undefined
      }

      title={
        ticket ? (
          // Edited in place, as a task's title is, through the pencil after it.
          <span
            className={
              editingTitle
                ? 'flex items-start'
                : phone
                  ? // The words fill the lines beside the More menu, which keeps to the end of the first.
                    'flex items-start gap-2 [&>span:first-child]:min-w-0 [&>span:first-child]:flex-1'
                  : undefined
            }
          >
            <TicketTitleText
              ref={setTitleElement}
              ticket={ticket}
              editing={editingTitle}
              onEditingChange={setEditingTitle}
              onSaved={onSaved}
              onNotFound={onNotFound}
            />
            <TitleActions model={model} />
          </span>
        ) : (
          <span
            ref={setTitleElement}
            tabIndex={-1}
            className='break-words outline-none'
          >
            {notFound || request.error ? (
              t('tickets.detail.title')
            ) : (
              // While the ticket loads its title is a skeleton, not a placeholder word (S1).
              <Skeleton className='inline-block h-8 w-64 align-middle' />
            )}
          </span>
        )
      }
    />
  );
}

function TicketAside({ model }: { model: ReturnType<typeof useTicketPage> }) {
  const {
    customerDrawers,
    nested,
    focusTaskId,
    pane,
    sideFolded,
    clearFocusTask,
    focusApprovalId,
    clearFocusApproval,
    request,
    ticket,

    ticketOptions,
    refreshAll,
    tasksChanged,
    asideReady,
    assistantSettled,
    tasksSettled,
    approvalsSettled,
    setAssistantOn,
    onSaved,
    onNotFound,
    summarySlot,
    merged,
  } = model;
  if (!ticket) return null;
  return (
    <aside
      className={cn(
        ASIDE,
        'lg:row-start-2',
        pane === 'timeline' && 'max-lg:hidden',
        sideFolded && 'lg:hidden',
      )}
    >
      {/* The agents' card reads its own data after the ticket, and would push what is below it down when it
              arrives: the column shows as a skeleton until it has answered, then whole. Its cards are mounted
              meanwhile, so that read is under way. */}
      {asideReady ? null : <DetailSkeleton />}
      <div className={asideReady ? 'contents' : 'hidden'}>
        <PropertiesCard
          ticket={ticket}
          onSaved={onSaved}
          onNotFound={onNotFound}
          onChanged={refreshAll}
          options={ticketOptions.options}
          optionsError={Boolean(ticketOptions.error)}
          onRetryOptions={ticketOptions.reload}
        />
        <CustomerCard
          ticket={ticket}
          onSaved={onSaved}
          onNotFound={onNotFound}
          drawers={customerDrawers}
        />
        {/* The tickets reporting the same problem, after the customer's card (decided 2026-11-30): the summary it
                read is at the timeline's foot, which this panel puts there too. */}
        <TicketAssistantPanel
          ticket={ticket}
          revision={request.revision}
          onSettled={assistantSettled}
          onAssistantChange={setAssistantOn}
          summaryTarget={summarySlot}
        />
        <TicketTasksCard
          ticketId={ticket.id}
          // Merged into another: tasks and approvals are added on that one.
          canHandle={ticket.can.handle && !merged}
          nested={nested}
          // The ticket's reads (Refresh, polling, a write) move it, and the card reads its tasks again.
          revision={request.revision}
          focusTaskId={focusTaskId}
          onFocused={clearFocusTask}
          onChanged={tasksChanged}
          onSettled={tasksSettled}
        />
        <TicketApprovalsCard
          ticketId={ticket.id}
          // Merged into another: tasks and approvals are added on that one.
          canHandle={ticket.can.handle && !merged}
          nested={nested}
          revision={request.revision}
          focusApprovalId={focusApprovalId}
          onFocused={clearFocusApproval}
          onSettled={approvalsSettled}
        />
        <SlaCard ticket={ticket} />
      </div>
    </aside>
  );
}

function TicketConversation({
  model,
}: {
  model: ReturnType<typeof useTicketPage>;
}) {
  const {
    edges,
    t,
    customerOnly,
    setCustomerOnly,
    pane,
    wide,
    headRef,
    request,
    reloadTicket,
    ticket,
    timeline,
    refreshAll,
    asideReady,
    assistantOn,
    asking,
    setAsking,
    replyShut,
    setReplyShut,
    assistantPreview,
    onSaved,
    onNotFound,
    conversationEndRef,
    endRef,
    setSummarySlot,
    onPosted,
    pausedDefault,
    closedStatus,
    merged,
    ticketMail,
  } = model;
  if (!ticket) return null;
  return (
    <div
      className={cn(
        MIDDLE,
        'lg:row-start-2',
        pane === 'timeline' && PINNED_GROW,
      )}
    >
      <div className={cn(CONVERSATION, PINNED_GROW, edges)}>
        {/* Under the bar the title scrolls with the conversation: two rows standing still were too many. */}
        <div
          ref={headRef}
          className={cn(
            CONVERSATION_HEAD,
            edges,
            wide && 'lg:static lg:before:hidden',
          )}
        >
          <TicketHeading model={model} />
        </div>
        <div className={cn('contents', pane === 'details' && 'max-lg:hidden')}>
          {customerOnly ? (
            <p className='flex items-center gap-1 text-xs text-muted-foreground'>
              {t('tickets.timeline.customerOnly')}
              <span aria-hidden>·</span>
              <Button
                variant='link'
                size='xs'
                className='h-auto px-0'
                onClick={() => setCustomerOnly(false)}
              >
                {t('tickets.timeline.showAll')}
              </Button>
            </p>
          ) : null}
          <TicketMailContext value={ticketMail}>
            <TicketMailNotice />
            <Timeline
              ticket={ticket}
              timeline={timeline}
              customerOnly={customerOnly}
              // The summary's place, after the newest entry and over the reply box: the panel puts it there.
              footer={<div ref={setSummarySlot} className='empty:hidden' />}
            />
          </TicketMailContext>
        </div>
        <div
          className={cn(
            COMPOSER_FOOT,
            COMPOSER_FOOT_PINNED,
            edges,
            pane === 'details' && 'max-lg:hidden',
          )}
        >
          {ticket.can.handle ? (
            <ImReplyWindow
              ticketId={ticket.id}
              source={ticket.source}
              revision={`${request.revision}:${ticket.version}`}
              onShut={setReplyShut}
            />
          ) : null}
          {ticket.can.handle ? (
            <Composer
              ticket={ticket}
              pausedDefault={pausedDefault}
              closedStatus={closedStatus}
              onPosted={onPosted}
              onStale={refreshAll}
              onForbidden={reloadTicket}
              onNotFound={onNotFound}
              replyShut={replyShut}
              replyInstead={
                ticket.source === 'whatsapp' && replyShut ? (
                  <TemplateDialog
                    ticketId={ticket.id}
                    hint={replyShut}
                    onSent={onPosted}
                  />
                ) : undefined
              }
              actionsPending={!asideReady}
              assistant={
                assistantOn
                  ? {
                      open: asking,
                      onOpenChange: setAsking,
                      button: (open, toggle, compact) => (
                        <AskAssistantButton
                          open={open}
                          onClick={toggle}
                          compact={compact}
                        />
                      ),
                      box: (close) => (
                        <TicketAssistantBox
                          ticketId={ticket.id}
                          canHandle
                          onChanged={refreshAll}
                          onClose={close}
                          preview={assistantPreview}
                        />
                      ),
                    }
                  : undefined
              }
            />
          ) : (
            <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed bg-card p-4 text-sm text-muted-foreground'>
              <p>
                {ticket.can.claim && !merged
                  ? t('tickets.claim.readOnly')
                  : t('tickets.detail.readOnly')}
              </p>
              {ticket.can.claim && !merged ? (
                <ClaimButton
                  ticket={ticket}
                  onClaimed={onSaved}
                  onStale={refreshAll}
                />
              ) : null}
            </div>
          )}
          {/* Whoever cannot write here may still ask the assistant: its box above its button. */}
          {!ticket.can.handle && assistantOn ? (
            <div className='flex flex-col items-center gap-3'>
              {asking ? (
                <div className='w-full'>
                  <TicketAssistantBox
                    ticketId={ticket.id}
                    onChanged={refreshAll}
                    onClose={() => setAsking(false)}
                    preview={assistantPreview}
                  />
                </div>
              ) : null}
              <AskAssistantButton
                open={asking}
                onClick={() => setAsking(!asking)}
              />
            </div>
          ) : null}
        </div>
        {/* After the foot, at the very end of the scrolling: scrolling here shows the newest entry above it. */}
        {/* Under Details there is nothing to scroll to: it would only add the column's gap under the tabs. */}
        <div
          ref={conversationEndRef}
          className={cn('-mt-4', pane === 'details' && 'max-lg:hidden')}
        />
      </div>
      {/* On a narrow screen the page scrolls as one: scrolling this into view shows the newest entry and the composer. */}
      {/* Its gap taken back: nothing shows under the foot. */}
      <div
        ref={endRef}
        className={cn('-mt-4 lg:mt-0', pane === 'details' && 'max-lg:hidden')}
      />
    </div>
  );
}
