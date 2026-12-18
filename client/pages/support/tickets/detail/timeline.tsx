import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  BotIcon,
  CopyIcon,
  FlagIcon,
  FlagOffIcon,
  LinkIcon,
  MessageSquareIcon,
  MoreHorizontalIcon,
  NotebookPenIcon,
  PencilIcon,
  RefreshCwIcon,
  ReplyIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  Fragment,
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router';

import { copyFormatted } from '#components/copy-formatted';
import { LongText } from '#components/long-text';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';

import { TitleChange } from '../../title-change.js';
import { EntryFiles } from '../../attachments/entry-files.js';
import { EntryMarkdown } from '../../attachments/entry-markdown.js';
import {
  filesOutsideText,
  hasInlineFiles,
} from '../../attachments/inline-files.js';
import { InitialAvatar } from '../../initial-avatar.js';
import { DeleteDialog } from '../../delete-dialog.js';
import { RelativeTime } from '../../relative-time.js';
import type { AttachedFile } from '../../attachments/types.js';
import { LoadError } from '../../load-error.js';
import { useTicketFormat, type TicketFormat } from '../format.js';
import {
  type Entry,
  type EntryRefs,
  isOneOfValues,
  TICKET_SOURCES,
  type TicketDetail,
} from '../types.js';
import { TicketChannel } from '../channel.js';
import { useTriages, withTriages } from './agent-triage-data.js';
import { useAgentWordsTranslation } from './use-agent-words-translation.js';
import { useMediaQuery } from '#hooks/use-media-query';
import {
  OriginalBlock,
  TranslateControl,
  TranslateIn,
  TranslationBlock,
} from './translation.js';
import {
  type InvestigationFreshness,
  useInvestigationFreshness,
} from './investigation-freshness.js';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import {
  OPENING,
  type Translation,
  useTicketTranslationState,
} from './translation-data.js';
import { TriageActivity, TriageRecord } from './agent-triage.js';
import { fieldChangeParts } from './field-change.js';
import { mergeFieldChanges } from './activity-merge.js';
import { AgentSource, AutoReplyMark, ProcessName } from './agent-source.js';
import type { AgentProcessTarget } from './agent-source-data.js';
import { NoteEditor } from './note-editor.js';
import { PlatformMark } from '../../tasks/task-source.js';
import { usePlatformCopy } from '../../tasks/platform-copy.js';
import { type OlderTimeline, useOlderEntries } from './older-entries.js';
import { activitySentences, type TimelineState } from './timeline-data.js';
import {
  AcknowledgementLines,
  DeliveryProblem,
  DeliveryStatus,
} from '../../mail/delivery-line.js';
import { ImAcknowledgementRows } from '../../im-channel/acknowledgement-lines.js';
import { ImRepliedThereMark, ImSentMark } from '../../im-channel/reply-mark.js';
import {
  type ImThreadFacts,
  useImThread,
} from '../../im-channel/use-im-acknowledgements.js';
import {
  FullBodyNotice,
  MissingBodyNotice,
  QuoteHiddenNotice,
  RefusedFilesNotice,
} from '../../mail/full-body.js';
import { MailEnvelopeLine } from '../../mail/envelope-line.js';
import { useTicketMail } from '../../mail/ticket-mail.js';
import { Hint } from '#components/hint';

/** How a link names a message in the page's address: `#entry-<id>`. */
const ENTRY_HASH = 'entry-';

/** The ticket's timeline: its description, then every entry, oldest first (design §3.4). */
/** The number of the merged ticket a customer's message was written on, if it was; none, or one. */
function repliedOnOf(entry: { readonly changes?: Entry['changes'] }): number[] {
  const number = entry.changes?.find(
    (change) => change.field === 'repliedOnNumber',
  )?.to;
  return typeof number === 'number' ? [number] : [];
}

function groupTriage(shown: readonly Entry[]) {
  // What each triage set: its entries, a change of tags and one of priority, under the first of them.
  const triageSets = new Map<Entry, Entry[]>();
  const triageRest = new Set<Entry>();
  const triageFirst = new Map<string, Entry>();
  for (const entry of shown) {
    if (
      entry.type !== 'activity' ||
      entry.actorType !== 'agent' ||
      entry.agentCapability !== 'triage' ||
      !entry.agentRunId
    )
      continue;
    const first = triageFirst.get(entry.agentRunId);
    if (first) {
      triageSets.get(first)!.push(entry);
      triageRest.add(entry);
    } else {
      triageFirst.set(entry.agentRunId, entry);
      triageSets.set(entry, [entry]);
    }
  }
  return { triageSets, triageRest };
}
function timelineOpening(
  ticket: TicketDetail,
  entries: readonly Entry[],
  hasMore: boolean,
  customerOnly: boolean,
) {
  // A ticket made from a mail keeps the mail twice: as its description, and as its first message, which carries the
  // mail's attachments and its place in the thread. The message alone is shown then.
  const firstMessage = entries.find((entry) => entry.type !== 'activity');
  const repeatsDescription =
    firstMessage?.type === 'customerMessage' &&
    Boolean(ticket.description?.trim()) &&
    firstMessage.content?.trim() === ticket.description?.trim();
  const opensWithDescription =
    !hasMore &&
    !repeatsDescription &&
    Boolean(ticket.description?.trim() || ticket.descriptionFiles?.length);
  // A customer's own submission is already told by their description, with their name and the time. A colleague's stays:
  // the description reads as the customer's, so that line is the only one saying who wrote it down.
  const isCreated = (entry: Entry) =>
    entry.type === 'activity' && entry.action === 'created';
  const withCustomer = (entry: Entry) =>
    entry.type === 'customerMessage' ||
    entry.type === 'reply' ||
    (entry.type === 'note' &&
      entry.action !== 'issueComment' &&
      !hasReplyChannel(ticket));
  // So is one that opens with the customer's own message, such as their mail: the message says who and when.
  const toldByCustomer =
    opensWithDescription || firstMessage?.type === 'customerMessage';
  // A person's changes of one field one right after another read as one (`mergeFieldChanges`).
  const shown = mergeFieldChanges(
    (toldByCustomer
      ? entries.filter(
          (entry) => !(isCreated(entry) && entry.actorType === 'customer'),
        )
      : entries
    ).filter((entry) => !customerOnly || withCustomer(entry)),
  );
  // They share a moment, and the ticket has to exist before it can say anything: its creation comes first.
  const opening = opensWithDescription ? shown.filter(isCreated) : [];
  // Where it goes: after the description when the ticket opens with it, else after the customer's first message,
  // else after the creation.
  const acknowledgedAfter = opensWithDescription
    ? null
    : (shown.find((entry) => entry.type === 'customerMessage') ??
      shown.find(isCreated));
  // How the ticket's opening words came, shown as its description: the way the ticket came, when it came from a customer.
  const openingChannel =
    opensWithDescription && ticket.source !== 'manual' ? ticket.source : null;
  return {
    opening,
    shown,
    opensWithDescription,
    acknowledgedAfter,
    openingChannel,
  };
}
export function Timeline({
  ticket,
  timeline,
  customerOnly = false,
  footer,
}: {
  readonly ticket: TicketDetail;
  readonly timeline: TimelineState;
  /** Only what passed between the team and the customer. */
  readonly customerOnly?: boolean;
  /** After the newest entry, whatever is shown: the place the ticket's summary is put (`TicketAssistantPanel`). */
  readonly footer?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const { entries, refs } = timeline;
  // Read again with the timeline: a write, a refresh or a new message moves `entries`.
  const triages = useTriages(ticket.id, entries);
  // What the customer wrote in another language than the team's, translated; read again with the timeline too.
  const {
    items: translations,
    translated,
    meta: translationMeta,
    translate,
  } = useTicketTranslationState(ticket.id, entries, undefined, ticket.title);
  // Asking for a translation is a colleague's who handles the ticket, as translating a reply is.
  const canTranslate = ticket.can.handle === true;
  // Nothing is translated until asked, while translating is on. The way to ask stands beside the message's More button
  // while nothing is translated, opening the languages to choose from.
  const translatable = (words: string | null | undefined): boolean =>
    canTranslate && translationMeta?.enabled === true && Boolean(words?.trim());
  const firstRef = useRef<HTMLLIElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const loadOlder = useOlderEntries(timeline, listRef, firstRef);

  // A message's copied link: goes to it, reading earlier pages until it is there, and marks it for a moment.
  const { hash } = useLocation();
  const linked = hash.startsWith(`#${ENTRY_HASH}`)
    ? hash.slice(ENTRY_HASH.length + 1)
    : null;
  const [marked, setMarked] = useState<string>();
  const reachedRef = useRef<string>(undefined);
  const { hasMore, olderLoading, loadOlder: readOlder } = timeline;
  useEffect(() => {
    if (!linked || !entries || reachedRef.current === linked) return;
    const item = listRef.current?.querySelector<HTMLElement>(
      `[data-entry-id="${CSS.escape(linked)}"]`,
    );
    if (!item) {
      if (hasMore && !olderLoading) readOlder();
      return;
    }
    reachedRef.current = linked;
    item.scrollIntoView?.({ block: 'center' });
    item.focus({ preventScroll: true });
    setMarked(linked);
  }, [linked, entries, hasMore, olderLoading, readOlder]);
  // Apart from the effect above: a read of the timeline meanwhile must not leave the mark up for good.
  useEffect(() => {
    if (!marked) return;
    const timer = window.setTimeout(() => setMarked(undefined), 2400);
    return () => window.clearTimeout(timer);
  }, [marked]);

  // The confirmations the customer was sent, read before anything returns early.
  const mailAcknowledged = Boolean(useTicketMail()?.acknowledgements.length);
  const im = useImThread(ticket.id, ticket.source, ticket.version);
  const imAcks = im.acks;

  if (timeline.error)
    return <LoadError error={timeline.error} onRetry={timeline.retry} />;
  if (!entries)
    return (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-3'
      >
        <Skeleton className='h-24 w-full' />
        <Skeleton className='h-5 w-2/3' />
        <Skeleton className='h-24 w-full' />
      </div>
    );

  const contactName = ticket.contact?.name ?? t('tickets.timeline.customer');
  const {
    opening,
    shown,
    opensWithDescription,
    acknowledgedAfter,
    openingChannel,
  } = timelineOpening(ticket, entries, timeline.hasMore, customerOnly);
  // The confirmation the customer was sent answers what they asked: it follows their opening words, by mail or in
  // their group, rather than the ticket's creation.
  const acknowledgement =
    mailAcknowledged || imAcks.length ? (
      <li
        key='acknowledgement'
        data-activity=''
        // On its own after a message: no line runs up into the message above.
        className='flex flex-col gap-1.5 [&>:first-child_[data-activity-rail]]:hidden'
      >
        <AcknowledgementLines />
        <ImAcknowledgementRows
          acks={imAcks}
          source={ticket.source}
          onRetry={ticket.can.handle ? (id) => void im.retry(id) : undefined}
        />
      </li>
    ) : null;

  const { triageSets, triageRest } = groupTriage(shown);

  const entryItem = (entry: Entry) => (
    <li
      key={entry.id}
      data-entry-id={entry.id}
      // A deleted note is told as one line with a dot, as what happened is: it joins the line of those around it.
      data-activity={
        entry.type === 'activity' || entry.deletedAt ? '' : undefined
      }
      tabIndex={-1}
      className={cn(
        'flex flex-col rounded-lg outline-none transition-shadow duration-500',
        marked === entry.id &&
          'ring-2 ring-ring/50 ring-offset-2 ring-offset-background',
      )}
    >
      <EntryItem
        entry={entry}
        refs={refs}
        ticket={ticket}
        contactName={contactName}
        format={format}
        im={im}
        translation={translations.get(entry.id)}
        translated={translated.get(entry.id)}
        translatable={
          entry.type === 'customerMessage' && translatable(entry.content)
        }
        onTranslate={
          canTranslate
            ? (language, again) => void translate(entry.id, language, again)
            : undefined
        }
        onEntryEdited={timeline.replaceEntry}
      />
    </li>
  );
  return (
    <section
      aria-label={t('tickets.timeline.label')}
      // Clear of the composer's glass at the column's foot, scrolled to the end.
      className='flex flex-col gap-3 lg:pb-8'
    >
      <OlderEntriesButton timeline={timeline} onLoad={loadOlder} />
      {/* Things that happened in a row read as one block, closer together than the messages are, one line joining their dots; one on its own has only its dot. */}
      <ol
        ref={listRef}
        className='flex flex-col gap-3 [&>[data-activity]+[data-activity]]:-mt-1.5 [&>[data-activity]+[data-activity]_[data-activity-rail]]:-top-1.5 [&>[data-activity]:has(+[data-activity])_[data-activity-rail]]:bottom-0'
      >
        {opening.map(entryItem)}
        {opensWithDescription ? (
          <li
            ref={firstRef}
            tabIndex={-1}
            className='flex flex-col outline-none'
          >
            <MessageCard
              icon={<MessageSquareIcon />}
              label={t('tickets.timeline.description')}
              meta={[]}
              at={ticket.createdAt}
              format={format}
              channel={
                openingChannel ? (
                  <CustomerChannelMark
                    channel={openingChannel}
                    ticket={ticket}
                  />
                ) : undefined
              }
              // What the web form said, over its words, as a mail's envelope is; and how widely the problem reaches, as a
              // customer in the portal or a system through the API said submitting it.
              byline={
                ticket.form || asksImpact(ticket) ? (
                  <FormEnvelopeLine form={ticket.form} ticket={ticket} />
                ) : undefined
              }
              speaker={{
                side: 'customer',
                id: ticket.contact?.id ?? ticket.id,
                name: contactName,
              }}
              files={ticket.descriptionFiles}
              actions={
                translatable(ticket.description) ? (
                  <TranslateControl
                    pending={firstPending(translations.get(OPENING))}
                    translated={translated.get(OPENING)}
                    onTranslate={(language) =>
                      void translate(OPENING, language)
                    }
                  />
                ) : undefined
              }
              footer={
                <>
                  {im.refusedFiles.get(OPENING)?.length ? (
                    <RefusedFilesNotice files={im.refusedFiles.get(OPENING)!} />
                  ) : null}
                  <TranslationBlock
                    translation={
                      firstPending(translations.get(OPENING))
                        ? undefined
                        : translations.get(OPENING)
                    }
                    translated={translated.get(OPENING)}
                    files={ticket.descriptionFiles}
                    languagesAbove={translatable(ticket.description)}
                    onTranslate={
                      canTranslate
                        ? (language, again) =>
                            void translate(OPENING, language, again)
                        : undefined
                    }
                  />
                </>
              }
            >
              {ticket.description ?? ''}
            </MessageCard>
          </li>
        ) : null}
        {opensWithDescription ? acknowledgement : null}
        {withTriages(
          // What a triage set reads as one line, where its first change stands: the rest of its entries follow it there.
          shown.filter(
            (entry) => !opening.includes(entry) && !triageRest.has(entry),
          ),
          // A triage that set something is told by that line; the others have a line of their own.
          customerOnly ? [] : triages.filter((triage) => !triage.applied),
          // An earlier page not read yet holds what came before the first entry shown.
          timeline.hasMore ? entries[0]?.at : undefined,
        ).map((item) =>
          'runId' in item ? (
            <li key={`triage-${item.runId}`} data-activity=''>
              <TriageActivity triage={item} format={format} />
            </li>
          ) : triageSets.has(item) ? (
            <li key={item.id} data-entry-id={item.id} data-activity=''>
              <TriageRecord
                entries={triageSets.get(item)!}
                refs={refs}
                format={format}
              />
            </li>
          ) : item === acknowledgedAfter ? (
            <Fragment key={item.id}>
              {entryItem(item)}
              {acknowledgement}
            </Fragment>
          ) : (
            entryItem(item)
          ),
        )}
      </ol>
      {footer}
    </section>
  );
}

interface EntryItemProps {
  readonly entry: Entry;
  readonly refs: EntryRefs;
  readonly ticket: TicketDetail;
  readonly contactName: string;
  readonly format: TicketFormat;
  /** What the ticket's group says of its messages: how replies went there, who answered there, files left out. */
  readonly im: ImThreadFacts;
  /** A customer's message in another language than the team's, translated. */
  readonly translation?: Translation;
  /** Whether translating the customer's message is offered beside its More button, while none is in view. */
  readonly translatable?: boolean;
  /** Every language the customer's message was translated into, kept for everyone. */
  readonly translated?: readonly string[];
  /** Translates the customer's message, for the first time or again, into the team's language or one chosen, for who may. */
  readonly onTranslate?: (language?: string, again?: boolean) => void;
  readonly onEntryEdited: (entry: Entry) => void;
}
function EntryItem(props: EntryItemProps): ReactElement {
  const { entry, refs, contactName, format, ticket, onEntryEdited } = props;
  const { t } = useTranslation();
  const name =
    entry.actor?.name ??
    (entry.actorId ? refs.users[entry.actorId]?.name : undefined) ??
    (entry.actorType === 'system'
      ? t('tickets.timeline.system')
      : entry.actorType === 'agent'
        ? // Named by what did it, the capability as Agent settings names it, where that says more than "Agent".
          t(`tickets.timeline.agents.${entry.agentCapability ?? ''}`, {
            defaultValue: t('tickets.timeline.agent'),
          })
        : // A customer's message that came in by mail has no account behind it: it is the ticket's contact's.
          entry.actorType === 'customer'
          ? contactName
          : t('tickets.timeline.someone'));
  // A customer writing in the portal reads as one, in words (portal design §3.8).
  const customer = entry.actorType === 'customer';
  const actorName = customer
    ? t('tickets.activity.customerActor', { name })
    : name;

  if (entry.type === 'activity')
    return <ActivityEntry {...props} actorName={actorName} />;
  if (entry.type === 'customerMessage')
    return <CustomerEntry {...props} name={name} actorName={actorName} />;
  if (entry.type === 'reply') return <ReplyEntry {...props} name={name} />;
  if (entry.action === 'issueComment')
    return <IssueCommentEntry entry={entry} format={format} />;
  return (
    <NoteEntry
      entry={entry}
      name={name}
      ticketId={ticket.id}
      canHandle={ticket.can.handle}
      format={format}
      onEdited={onEntryEdited}
    />
  );
}

function ActivityEntry({
  entry,
  refs,
  format,
  actorName,
}: EntryItemProps & { actorName: string }) {
  const { t } = useTranslation();
  const customer = entry.actorType === 'customer';
  const resolvedByCustomer =
    customer &&
    entry.action === 'statusChanged' &&
    entry.changes?.some(
      (item) => item.field === 'status' && item.to === 'done',
    );
  const sentences = resolvedByCustomer
    ? [t('tickets.activity.customerResolved', { actor: actorName })]
    : activitySentences(entry, refs, actorName, t, format);
  const badges = resolvedByCustomer
    ? null
    : fieldChangeParts(entry, refs, actorName, t, format);
  const via = entry.agentExecutionId
    ? t('ticketAgent.viaAssistant')
    : // The agent's own change is named by its actor; a person's, taken from its proposal, says so.
      entry.viaAgent && entry.actorType !== 'agent'
      ? t('tickets.activity.viaAgent')
      : '';
  const row = (
    // What happened to the ticket, between the messages rather than said by either side: its dot down the avatars'
    // column, its words under the speakers' names, its time after them as a message's is.
    <div className='flex items-start gap-2 text-xs text-muted-foreground'>
      <span className='relative w-8 shrink-0 self-stretch' aria-hidden='true'>
        <span
          data-activity-rail=''
          className='absolute top-[0.5lh] bottom-[calc(100%-0.5lh)] inset-x-0 mx-auto w-px bg-muted-foreground/30'
        />
        <span className='relative flex h-[1lh] items-center justify-center'>
          {/* The background hides the line just around the dot. */}
          <span className='rounded-full bg-background p-1'>
            <span className='block size-1.5 rounded-full bg-muted-foreground/60' />
          </span>
        </span>
      </span>
      {/* The time runs on after the words rather than holding a column, so a long line on a narrow screen wraps
            as text instead of being squeezed beside it. */}
      <div className='min-w-0 flex-1 px-3'>
        {/* A change of tags or priority draws them as their badges, in a row that wraps; any other is words. */}
        <p
          className={cn(
            'break-words',
            badges && 'flex flex-wrap items-center gap-x-1.5 gap-y-0.5',
          )}
        >
          {badges ?? (
            <TitleChange action={entry.action} changes={entry.changes}>
              {sentences.join(t('tickets.activity.separator'))}
            </TitleChange>
          )}
          {via ? <span>{badges ? via : ` ${via}`}</span> : null}
          <RelativeTime
            at={entry.at}
            full={format.fullDateTime(entry.at)}
            className={cn('whitespace-nowrap', !badges && 'ml-2.5')}
          />
        </p>
        {/* What started it, on its own line so a wrapped sentence above keeps its edge. */}
        {processTarget(entry) ? (
          <AgentSource
            className='flex'
            source={entry}
            target={processTarget(entry)}
          />
        ) : null}
      </div>
    </div>
  );
  // The acknowledgement a ticket from mail was sent, right after its creation.
  return entry.action === 'created' ? (
    // The creation's line runs down to the acknowledgement's icon.
    <div className='flex flex-col gap-1.5 [&:has(>:nth-child(2))>:first-child_[data-activity-rail]]:bottom-0'>
      {row}
    </div>
  ) : (
    row
  );
}

function CustomerEntry({
  entry,
  ticket,
  contactName,
  format,
  im,
  translation,
  translated,
  translatable = false,
  onTranslate,
  name,
  actorName,
}: EntryItemProps & { name: string; actorName: string }) {
  const { t } = useTranslation();
  const customer = entry.actorType === 'customer';
  const ticketMail = useTicketMail();
  // A customer's mail too long to show whole: its beginning, and the whole on its own.
  const fullBody = ticketMail?.cutBodies.get(entry.id);
  // One made into a ticket by hand without its body.
  const bodyMissing = ticketMail?.missingBodies.has(entry.id) ?? false;
  // A customer's mail: whom it came from and was copied to.
  const envelope = ticketMail?.envelopes.get(entry.id);
  // Its mail's or its group message's attachments the upload policy left out.
  const refusedFiles =
    ticketMail?.refusedFiles.get(entry.id) ?? im.refusedFiles.get(entry.id);
  // A reply shown without the earlier mail it quoted: where its whole mail is read.
  const quoteHiddenUrl = ticketMail?.quoteHidden.get(entry.id);
  return (
    <MessageCard
      icon={<MessageSquareIcon />}
      label={t('tickets.timeline.customerMessage')}
      // Where the ticket came from is its Source on the side; a message only says when someone else wrote it down.
      meta={[
        ...(entry.actorType === 'person'
          ? [t('tickets.timeline.recordedBy', { name: actorName })]
          : []),
        // Written on a ticket merged into this one, in its mail thread or chat: said by that ticket's number.
        ...repliedOnOf(entry).map((number) =>
          t('tickets.timeline.repliedOn', { number }),
        ),
      ]}
      at={entry.at}
      format={format}
      entryId={entry.id}
      actions={
        translatable && onTranslate ? (
          <TranslateControl
            pending={firstPending(translation)}
            translated={translated}
            onTranslate={(language) => onTranslate(language)}
          />
        ) : undefined
      }
      speaker={{
        side: 'customer',
        // The contact's own colour whichever way the message came; another customer of the company by their account.
        id:
          (customer && name !== contactName
            ? entry.actorId
            : ticket.contact?.id) ?? entry.id,
        name: customer ? name : contactName,
      }}
      files={entry.files}
      channel={
        // Every customer's message says how it came, whichever ways the ticket's came.
        entry.channel ? (
          <CustomerChannelMark channel={entry.channel} ticket={ticket} />
        ) : undefined
      }
      byline={envelope ? <MailEnvelopeLine envelope={envelope} /> : undefined}
      footer={
        (translation && !firstPending(translation)) ||
        fullBody ||
        bodyMissing ||
        quoteHiddenUrl ||
        refusedFiles?.length ? (
          <>
            {/* What is said of the original mail first, beside it; its translation after. */}
            {quoteHiddenUrl ? <QuoteHiddenNotice url={quoteHiddenUrl} /> : null}
            {fullBody ? (
              <FullBodyNotice body={fullBody} />
            ) : bodyMissing ? (
              <MissingBodyNotice />
            ) : null}
            {refusedFiles?.length ? (
              <RefusedFilesNotice files={refusedFiles} />
            ) : null}
            <TranslationBlock
              translation={firstPending(translation) ? undefined : translation}
              files={entry.files}
              translated={translated}
              languagesAbove={translatable}
              onTranslate={onTranslate}
            />
          </>
        ) : undefined
      }
    >
      {entry.content ?? ''}
    </MessageCard>
  );
}
function useReplyFlag({ entry, ticket, onEntryEdited }: EntryItemProps) {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  // A reply the automatic reply sent by itself, marked wrong from its More menu by whoever may work on the ticket, and
  // the mark taken back the same way: the reply stays with the customer, and while marked it counts against sending
  // directly. Once marked, it says so beside its name.
  const marking =
    entry.agentRunId && ticket.can.handle && entry.agentFlag
      ? async (): Promise<void> => {
          const flagging = entry.agentFlag === 'open';
          try {
            const { data } = await api.request<{
              data: { flagged?: boolean; unflagged?: boolean };
            }>({
              path: `tickets/${ticket.id}/agentReplies/${encodeURIComponent(entry.agentRunId ?? '')}/flag`,
              method: flagging ? 'POST' : 'DELETE',
            });
            const done = flagging ? data.flagged : data.unflagged;
            onEntryEdited({
              ...entry,
              agentFlag: done
                ? flagging
                  ? 'flagged'
                  : 'open'
                : entry.agentFlag,
            });
            toaster.show({
              type: 'success',
              title: t(
                flagging
                  ? 'tickets.timeline.flagged'
                  : 'tickets.timeline.unflagged',
              ),
            });
          } catch {
            toaster.show({ type: 'error', title: t('ticketAgent.flagFailed') });
          }
        }
      : undefined;

  return marking;
}
function replyStatus(
  { entry, ticket, im }: EntryItemProps,
  ticketMail: ReturnType<typeof useTicketMail>,
) {
  const delivery = ticketMail?.byEntry.get(entry.id);
  const imDelivery = im.replies.get(entry.id);
  const repliedThere = im.colleagues.has(entry.id);
  const status = delivery ? (
    <DeliveryStatus delivery={delivery} />
  ) : imDelivery ? (
    <ImSentMark
      source={ticket.source}
      delivery={imDelivery}
      bot={im.bot}
      onRetry={
        ticket.can.handle ? () => void im.retry(imDelivery.id) : undefined
      }
    />
  ) : repliedThere ? (
    <ImRepliedThereMark source={ticket.source} />
  ) : ticket.portalVisible ? (
    // Nothing is sent: the customer reads it in the portal, which its mark says, as their own messages' does.
    <TicketChannel source='portal' />
  ) : undefined;
  return status;
}
function replyAttribution(entry: Entry) {
  const autoReply = entry.agentCapability === 'reply';
  const agentMark: 'sent' | 'drafted' | undefined = autoReply
    ? undefined
    : entry.actorType === 'agent'
      ? 'sent'
      : entry.viaAgent
        ? 'drafted'
        : undefined;
  const automated = autoReply
    ? {
        runId: entry.agentRunId,
        used:
          entry.actorType === 'agent'
            ? undefined
            : entry.agentEdited
              ? ('edited' as const)
              : ('asDrafted' as const),
      }
    : undefined;
  return { autoReply, agentMark, automated } as const;
}
function ReplyEntry(props: EntryItemProps & { name: string }) {
  const { entry, ticket, format, im, name } = props;
  const marking = useReplyFlag(props);
  const { t } = useTranslation();
  const ticketMail = useTicketMail();
  // A reply in the customer's language, for a colleague to read in theirs, whoever wrote it. One translated before
  // sending has its original's language in the menu, marked as such, which opens the original with no model call.
  const [originalOpen, setOriginalOpen] = useState(false);
  const original = entry.original;
  const agentWords = useAgentWordsTranslation(
    entry.content ?? '',
    original
      ? {
          language: original.language,
          show: () => setOriginalOpen(true),
          hide: () => setOriginalOpen(false),
        }
      : undefined,
  );
  // How this reply's mail went, when it went by mail.
  const delivery = ticketMail?.byEntry.get(entry.id);
  // Its mail's or its group message's attachments the upload policy left out.
  const refusedFiles =
    ticketMail?.refusedFiles.get(entry.id) ?? im.refusedFiles.get(entry.id);
  // How this reply went into the customer's group or chat, when it went there.

  // A reply a colleague wrote in the customer's group itself, named as the channel names them.
  const repliedThere = im.colleagues.has(entry.id);
  // A reply the customer agent prepared, sent by itself or by a colleague from its draft.
  const { autoReply, agentMark, automated } = replyAttribution(entry);
  const status = replyStatus(props, ticketMail);

  const meta: string[] = [];
  if (!hasReplyChannel(ticket)) meta.push(t('tickets.timeline.replyManual'));
  if (entry.agentFlag === 'flagged')
    meta.push(t('tickets.timeline.flaggedMark'));
  return (
    <MessageCard
      icon={<ReplyIcon />}
      label={t('tickets.timeline.reply')}
      // A reply reaches the customer unless it says otherwise.
      meta={meta}
      at={entry.at}
      format={format}
      entryId={entry.id}
      speaker={{
        side: 'staff',
        id: entry.actorId ?? entry.id,
        // The customer agent's own reply goes under the name Agent settings give it, with its mark for an avatar.
        name:
          (repliedThere ? im.colleagues.get(entry.id) : null) ??
          (autoReply && entry.actorType === 'agent'
            ? entry.agentName || t('tickets.timeline.agent')
            : name),
        agent: entry.actorType === 'agent',
      }}
      files={entry.files}
      status={status}
      actions={agentWords.control}
      onFlag={
        marking
          ? {
              flagged: entry.agentFlag === 'flagged',
              toggle: () => void marking(),
            }
          : undefined
      }
      // The customer agent's reply says so, its process a click away, and how a colleague sent what it drafted. Any
      // other agent's reply says an agent sent it or a person sent what one drafted, with what started the agent.
      autoReply={automated}
      agentMark={agentMark}
      agentSource={
        !autoReply && processTarget(entry) ? (
          <AgentSource source={entry} target={processTarget(entry)} />
        ) : undefined
      }
      // Whom the mail went to and was copied to, as it was sent.
      byline={
        delivery?.to?.length ? (
          <MailEnvelopeLine
            envelope={{ from: null, to: delivery.to, cc: delivery.cc ?? [] }}
          />
        ) : undefined
      }
      footer={
        delivery ||
        (entry.original && originalOpen) ||
        refusedFiles?.length ||
        agentWords.block ? (
          <>
            {delivery ? <DeliveryProblem delivery={delivery} /> : null}
            {refusedFiles?.length ? (
              <RefusedFilesNotice files={refusedFiles} />
            ) : null}
            {agentWords.block}
            {/* Not there at all until its language is chosen in the menu; hiding it takes it away again. */}
            {entry.original && originalOpen ? (
              <OriginalBlock
                original={entry.original}
                files={entry.files}
                open
                onOpenChange={setOriginalOpen}
              />
            ) : null}
          </>
        ) : undefined
      }
    >
      {entry.content ?? ''}
    </MessageCard>
  );
}
function hasReplyChannel(ticket: TicketDetail) {
  return (
    ticket.portalVisible ||
    ticket.hasMailThread ||
    ticket.source === 'api' ||
    ticket.source === 'feishu' ||
    ticket.source === 'slack' ||
    ticket.source === 'whatsapp' ||
    ticket.source === 'discord' ||
    ticket.source === 'teams' ||
    ticket.source === 'wechat'
  );
}

/** Where a comment copied from a linked task's issue was written, as its entry keeps it. */
function issueCommentOf(entry: Entry): {
  readonly platform: string;
  readonly label: string;
  readonly url: string | null;
  readonly author: string | null;
} {
  const to = (entry.changes?.find((change) => change.field === 'issueComment')
    ?.to ?? {}) as Record<string, unknown>;
  const text = (value: unknown) =>
    typeof value === 'string' && value ? value : null;
  return {
    platform: text(to.platform) ?? 'github',
    label: text(to.label) ?? '',
    url: text(to.url),
    author: text(to.author),
  };
}

/**
 * A comment someone wrote on the issue a linked task follows, kept as an internal note: said by its author there,
 * marked with the platform, and a link to read it where it was written. It is the platform's, so no one here edits it.
 */
function IssueCommentEntry({
  entry,
  format,
}: {
  readonly entry: Entry;
  readonly format: TicketFormat;
}): ReactElement {
  const { t } = useTranslation();
  const source = issueCommentOf(entry);
  const copy = usePlatformCopy(source.platform);
  const name =
    source.author ??
    t('tickets.timeline.issueCommenter', { platform: copy.name });
  return (
    <MessageCard
      icon={<PlatformMark platform={source.platform} />}
      label={t('tickets.timeline.issueComment', { label: source.label })}
      meta={[t('tickets.timeline.issueComment', { label: source.label })]}
      at={entry.at}
      format={format}
      speaker={{ side: 'note', id: `issue:${name}`, name }}
      entryId={entry.id}
      status={
        source.url ? (
          <a
            href={source.url}
            target='_blank'
            rel='noreferrer'
            className='inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline [&_svg]:size-3.5'
          >
            <PlatformMark platform={source.platform} />
            {copy.openOn}
          </a>
        ) : undefined
      }
    >
      {entry.content ?? ''}
    </MessageCard>
  );
}

/**
 * The process an entry came from, when an agent had a part in it: the ticket assistant's answer that wrote it, or the
 * queued run whose suggestion or draft a person used. A note from before answers were linked has only its conversation;
 * an investigation's note opens its process from its name (`MessageCard`'s `processRunId`).
 */
function processTarget(entry: Entry): AgentProcessTarget | null {
  if (entry.agentExecutionId) return { executionId: entry.agentExecutionId };
  if (entry.agentRunId && entry.type !== 'note')
    return { runId: entry.agentRunId };
  return null;
}

/**
 * The note's mark with a sparkle in place of its pen (lucide's notebook-pen without the pen), for a note an agent wrote;
 * drawn as lucide draws, so it takes the size and colour the timeline gives a note's icon.
 */
function AgentNoteIcon(): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth={2}
      strokeLinecap='round'
      strokeLinejoin='round'
      aria-hidden='true'
    >
      <path d='M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4' />
      <path d='M2 6h4' />
      <path d='M2 10h4' />
      <path d='M2 14h4' />
      <path d='M2 18h4' />
      <path d='M16.5 1.5 18.2 5.8 22.5 7.5 18.2 9.2 16.5 13.5 14.8 9.2 10.5 7.5 14.8 5.8Z' />
      <path d='M22 1v2.5' />
      <path d='M20.75 2.25h2.5' />
    </svg>
  );
}

/** An internal note, which its author can correct in place: the one thing in the timeline that can change. */
function NoteEntry({
  entry,
  name,
  ticketId,
  canHandle,
  format,
  onEdited,
}: {
  readonly entry: Entry;
  readonly name: string;
  readonly ticketId: string;
  readonly canHandle: boolean;
  readonly format: TicketFormat;
  readonly onEdited: (entry: Entry) => void;
}): ReactElement {
  const { t } = useTranslation();
  const { session } = useAuthentication();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const mine =
    canHandle &&
    entry.actorType === 'person' &&
    entry.actorId === session?.user.id;
  // Whoever may handle the ticket deletes an agent's note; a person's only its author.
  const deletable = mine || (canHandle && entry.actorType === 'agent');
  // An agent's note, or one the ticket assistant wrote on someone's question: the note's mark with a sparkle where a
  // person's has its pen, told apart at a glance in the same colour.
  const byAgent =
    entry.actorType === 'agent' || Boolean(entry.agentExecutionId);
  // The latest investigation's note: looking into the ticket again stands on it, beside translating it, while
  // investigating is on (what the panel read of it).
  const investigation = useInvestigationFreshness(ticketId);
  const latestLook =
    investigation?.on === true &&
    investigation.noteEntryId === entry.id &&
    !entry.deletedAt
      ? investigation
      : null;
  // A note, an agent's or a colleague's, for a colleague to read in their own language.
  const agentWords = useAgentWordsTranslation(
    entry.deletedAt ? '' : (entry.content ?? ''),
  );
  if (entry.deletedAt)
    return <DeletedNote entry={entry} name={name} format={format} />;
  return (
    <>
      <MessageCard
        icon={byAgent ? <AgentNoteIcon /> : <NotebookPenIcon />}
        label={t('tickets.timeline.note')}
        meta={[t('tickets.timeline.note')]}
        at={entry.at}
        format={format}
        speaker={{ side: 'note', id: entry.actorId ?? entry.id, name }}
        files={entry.files}
        editedAt={entry.editedAt}
        agentMark={entry.agentExecutionId ? 'assistant' : undefined}
        actions={editing ? undefined : agentWords.control}
        // Looked into again from the latest investigation's note, after its time, as a summary is written again.
        status={latestLook ? <InvestigateAgain look={latestLook} /> : undefined}
        footer={editing ? undefined : (agentWords.block ?? undefined)}
        agentSource={
          processTarget(entry) ? (
            <AgentSource source={entry} target={processTarget(entry)} />
          ) : undefined
        }
        // An investigation's note opens its process from its name, as triage's line does: which sources it read, and
        // why it left the others.
        processRunId={
          entry.agentCapability === 'investigation' && entry.agentRunId
            ? entry.agentRunId
            : undefined
        }
        entryId={entry.id}
        onEdit={mine ? () => setEditing(true) : undefined}
        onDelete={deletable ? () => setDeleting(true) : undefined}
        body={
          editing ? (
            <NoteEditor
              ticketId={ticketId}
              entry={entry}
              onCancel={() => setEditing(false)}
              onSaved={(saved) => {
                onEdited(saved);
                setEditing(false);
              }}
            />
          ) : undefined
        }
      >
        {entry.content ?? ''}
      </MessageCard>
      <DeleteDialog
        open={deleting}
        onOpenChange={setDeleting}
        target={{
          name: t('tickets.timeline.note'),
          path: `tickets/${encodeURIComponent(ticketId)}/entries/${encodeURIComponent(entry.id)}`,
          operationKey: true,
        }}
        title={() => t('tickets.noteDelete.title')}
        description={t('tickets.noteDelete.description')}
        success={() => t('tickets.noteDelete.done')}
        onDeleted={() => {
          setDeleting(false);
          // In its place, as the server now has it, until the timeline is read again.
          onEdited({
            ...entry,
            content: null,
            files: [],
            deletedAt: new Date().toISOString(),
            deletedBy: session
              ? { id: session.user.id, name: session.user.name }
              : null,
          });
        }}
        // The timeline reads again when the ticket changes; nothing more to do for an answer that did not come.
        onUncertain={() => undefined}
      />
    </>
  );
}

/**
 * Where a deleted note stood: one line between the messages, as a change to the ticket is, saying who deleted it and
 * when. What it said is gone.
 */
function DeletedNote({
  entry,
  name,
  format,
}: {
  readonly entry: Entry;
  readonly name: string;
  readonly format: TicketFormat;
}): ReactElement {
  const { t } = useTranslation();
  const at = entry.deletedAt ?? entry.at;
  return (
    <div className='flex items-start gap-2 text-xs text-muted-foreground'>
      <span className='relative w-8 shrink-0 self-stretch' aria-hidden='true'>
        <span
          data-activity-rail=''
          className='absolute top-[0.5lh] bottom-[calc(100%-0.5lh)] inset-x-0 mx-auto w-px bg-muted-foreground/30'
        />
        <span className='relative flex h-[1lh] items-center justify-center'>
          <span className='rounded-full bg-background p-1'>
            <span className='block size-1.5 rounded-full bg-muted-foreground/60' />
          </span>
        </span>
      </span>
      <p className='min-w-0 flex-1 px-3 break-words'>
        {t('tickets.noteDelete.line', {
          name: entry.deletedBy?.name ?? name,
        })}{' '}
        <RelativeTime
          at={at}
          full={format.fullDateTime(at)}
          className='whitespace-nowrap'
        />
      </p>
    </div>
  );
}

/** Load earlier entries; a failed load puts the error and its Retry in the button's place (design §3.4). */
export function OlderEntriesButton({
  timeline,
  onLoad,
  labels,
}: {
  readonly timeline: OlderTimeline;
  readonly onLoad: () => void;
  /** Other words for the same control, such as the customer portal's (portal design §4). */
  readonly labels?: {
    readonly older: string;
    readonly failed: string;
    readonly retry: string;
  };
}): ReactElement | null {
  const { t } = useTranslation();
  if (!timeline.hasMore) return null;
  return (
    <div className='flex flex-wrap items-center gap-2'>
      {timeline.olderError && !timeline.olderLoading ? (
        <span role='alert' className='text-sm text-destructive'>
          {labels?.failed ?? t('tickets.timeline.olderFailed')}
        </span>
      ) : null}
      <Button
        variant='outline'
        size='sm'
        // Keeps focus on the button while it loads, so a failure's Retry is where the person already is.
        focusableWhenDisabled
        disabled={timeline.olderLoading}
        onClick={onLoad}
      >
        {timeline.olderLoading ? <Spinner data-icon='inline-start' /> : null}
        {timeline.olderError && !timeline.olderLoading
          ? (labels?.retry ?? t('status.retry'))
          : (labels?.older ?? t('tickets.timeline.older'))}
      </Button>
    </div>
  );
}

/**
 * Looking into the ticket again, after the time of the latest investigation's note, as a summary is written again:
 * queued as a new ticket's look is, writing a new note under the conversation. Turning while one is on its way.
 */
function InvestigateAgain({
  look,
}: {
  readonly look: InvestigationFreshness;
}): ReactElement {
  const { t } = useTranslation();
  const label = t(
    look.pending
      ? 'ticketAgent.investigation.pending'
      : 'ticketAgent.investigateAgain',
  );
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant='ghost'
            size='icon-xs'
            // As tall as the line it stands in: the header is no taller for it.
            className={cn(
              '-my-1 text-muted-foreground',
              look.pending &&
                'cursor-default hover:bg-transparent hover:text-muted-foreground dark:hover:bg-transparent active:not-aria-[haspopup]:translate-y-0',
            )}
            aria-label={label}
            aria-disabled={look.pending || undefined}
            onClick={() => {
              if (!look.pending) look.investigate();
            }}
          />
        }
      >
        {look.pending ? <Spinner /> : <RefreshCwIcon />}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** A message's More menu: a link to it, its words, and changing it for whoever may. */
function MessageMenu({
  translate,
  entryId,
  onEdit,
  onDelete,
  onCopy,
  onFlag,
}: {
  /** On a phone, the way to translate it, as the menu's first item (`TranslateIn`). */
  readonly translate?: ReactNode;
  readonly entryId?: string;
  readonly onEdit?: () => void;
  readonly onDelete?: () => void;
  /** Copies its words, formatted; none when it is only files. */
  readonly onCopy?: () => Promise<boolean>;
  /** Marks a reply the automatic reply sent by itself as wrong, or takes the mark back. */
  readonly onFlag?: { readonly flagged: boolean; readonly toggle: () => void };
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  // What was copied, by name: the message's words, or the link to it.
  const told = (copied: boolean, title = t('support.copied')): void => {
    toaster.show(
      copied
        ? { type: 'success', title }
        : { type: 'error', title: t('support.copyFailed') },
    );
  };
  const copy = (value: string): void => {
    void copyText(value).then((copied) =>
      told(copied, t('tickets.timeline.linkCopied')),
    );
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant='ghost'
            size='icon-sm'
            aria-label={t('tickets.timeline.more')}
            title={t('tickets.timeline.more')}
            // Always shown, quiet beside the message, so what it holds (such as Translate) is found without pointing.
            className='text-muted-foreground'
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-auto min-w-36'>
        <DropdownMenuGroup>
          {translate}
          <DropdownMenuItem
            onClick={() => {
              const { origin, pathname, search } = window.location;
              copy(
                `${origin}${pathname}${search}${entryId ? `#${ENTRY_HASH}${entryId}` : ''}`,
              );
            }}
          >
            <LinkIcon />
            {t('tickets.timeline.copyLink')}
          </DropdownMenuItem>
          {onCopy ? (
            <DropdownMenuItem
              onClick={() => void onCopy().then((copied) => told(copied))}
            >
              <CopyIcon />
              {t('tickets.timeline.copyMessage')}
            </DropdownMenuItem>
          ) : null}
          {onFlag ? (
            <DropdownMenuItem onClick={onFlag.toggle}>
              {onFlag.flagged ? <FlagOffIcon /> : <FlagIcon />}
              {t(
                onFlag.flagged
                  ? 'tickets.timeline.unflag'
                  : 'tickets.timeline.flag',
              )}
            </DropdownMenuItem>
          ) : null}
          {onEdit ? (
            <DropdownMenuItem onClick={onEdit}>
              <PencilIcon />
              {t('tickets.noteEdit.action')}
            </DropdownMenuItem>
          ) : null}
          {onDelete ? (
            <DropdownMenuItem variant='destructive' onClick={onDelete}>
              <Trash2Icon />
              {t('tickets.noteDelete.action')}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Asked for the first time, nothing to show yet: said beside the More button, where it was asked for. */
const firstPending = (translation: Translation | undefined): boolean =>
  translation?.state === 'pending' && !translation.text;

// The ticket's conversation, every speaker's avatar down the left and the words the column's width. The customer and the
// team each have a bubble of their own colour. A note is not said to the customer, so it has none, nor a bubble's padding
// that would set it further from its neighbours: its icon and amber line say what it is.
const BUBBLES = {
  customer: 'rounded-lg rounded-tl-sm bg-primary/10 py-2',
  staff: 'rounded-lg rounded-tl-sm bg-sidebar py-2',
  note: '',
} as const;

export function MessageCard({
  channel,
  icon,
  label,
  meta,
  at,
  format,
  className,
  speaker,
  children,
  files,
  editedAt,
  agentMark,
  autoReply,
  agentSource,
  processRunId,
  entryId,
  onEdit,
  onDelete,
  onFlag,
  body,
  status,
  byline,
  footer,
  actions,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly meta: readonly string[];
  readonly at: string;
  readonly format: TicketFormat;
  readonly className?: string;
  /** Who says it, as a bubble on their side beside their avatar; without it, a card across the column (a task's timeline). */
  readonly speaker?: {
    readonly side: keyof typeof BUBBLES;
    readonly id: string;
    readonly name: string;
    /** Whose initial the avatar shows, where the name above says more than the person's name. */
    readonly avatarName?: string;
    /** An agent's own words: its mark for an avatar, not an initial. */
    readonly agent?: boolean;
  };
  readonly children: string;
  /** Sent with it, under the text (attachments design §3.3). */
  readonly files?: readonly AttachedFile[];
  /** When its author last corrected it. */
  readonly editedAt?: string | null;
  /** A reply an agent drafted for a person, or sent itself; a note the ticket assistant wrote on someone's question. */
  readonly agentMark?: 'drafted' | 'sent' | 'assistant';
  /** A reply the customer agent prepared: its mark, which opens its process, and whether it ran on trial. */
  readonly autoReply?: {
    readonly runId: string | null | undefined;
    readonly used?: 'asDrafted' | 'edited';
  };
  /** After the mark: what started the agent, and its process a click away. */
  readonly agentSource?: ReactNode;
  /** The run that wrote it, whose process its name then opens. */
  readonly processRunId?: string;
  /** In the conversation: what its link points at; without one, the ticket. */
  readonly entryId?: string;
  /** Offered in its menu to whoever may change it. */
  readonly onEdit?: () => void;
  /** Offered in its menu to whoever may delete it: a note of their own, or an agent's. */
  readonly onDelete?: () => void;
  /** For a reply the automatic reply sent by itself: marking it wrong, or taking the mark back, from its More menu. */
  readonly onFlag?: { readonly flagged: boolean; readonly toggle: () => void };
  /** Shown in place of its text, as while it is being edited. */
  readonly body?: ReactNode;
  /** After its time: as how a reply's mail went. */
  readonly status?: ReactNode;
  /** Where a customer's message came from, after its time. */
  readonly channel?: ReactNode;
  /** Under its name, before its text: as whom a customer's mail came from and was copied to. */
  readonly byline?: ReactNode;
  /** Under it, after its files: as what went wrong with a reply's mail. */
  readonly footer?: ReactNode;
  /** Beside its More button, before it: as the way to have it translated. */
  readonly actions?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const textRef = useRef<HTMLDivElement>(null);
  // On a phone the More menu holds the way to translate too, rather than an icon of its own beside it.
  const phone = useMediaQuery('(max-width: 767px)');
  const card = (
    <article
      aria-label={speaker ? label : undefined}
      className={cn(
        'group/entry flex min-w-0 flex-col',
        speaker
          ? cn('flex-1 gap-1.5 px-3', BUBBLES[speaker.side])
          : 'gap-2 rounded-lg border bg-card p-4',
        className,
      )}
    >
      {/* What heads it wraps on its own, and its translate and More buttons stay at the end of its first line beside
          that: in the same wrapping row they fell to a line of their own over the text when the row was long, as a
          failed send's status and its Retry make it. */}
      <header className='flex items-start gap-2 text-sm'>
        <div className='flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1'>
          {/* A bubble is headed by who said it, as in any chat, its side and colour saying what kind it is; a note's
            icon stands where the avatar would. */}
          <span className='inline-flex items-center gap-1.5 font-medium [&_svg]:size-4'>
            {speaker ? null : icon}
            {/* An agent's name opens how it did what it did, as the words auto reply do. */}
            <ProcessName runId={processRunId}>
              {speaker ? speaker.name : label}
            </ProcessName>
          </span>
          {/* Between the name and the time: how the customer agent's reply went out, read with the name before it. */}
          {autoReply ? (
            <AutoReplyMark runId={autoReply.runId} used={autoReply.used} />
          ) : null}
          {meta.map((item) => (
            <span
              key={item}
              className={cn(
                'text-xs',
                speaker?.side === 'note'
                  ? 'text-(--status-warning)'
                  : 'text-muted-foreground',
              )}
            >
              {item}
            </span>
          ))}
          <RelativeTime
            at={at}
            full={format.fullDateTime(at)}
            className={cn(
              'text-xs text-muted-foreground',
              // After the name in the conversation; a card has the column to set it apart in.
              !speaker && 'ml-auto',
            )}
          />
          {channel}
          {status}
          {agentMark ? (
            <span className='text-xs text-muted-foreground'>
              {agentMark === 'sent'
                ? t('tickets.activity.sentByAgent')
                : agentMark === 'assistant'
                  ? t('ticketAgent.viaAssistant')
                  : t('tickets.activity.draftedByAgent')}
            </span>
          ) : null}
          {agentSource}
          {editedAt ? (
            <Hint
              text={format.fullDateTime(editedAt)}
              render={<span className='text-xs text-muted-foreground' />}
            >
              {t('tickets.noteEdit.edited')}
            </Hint>
          ) : null}
        </div>
        {speaker && !body ? (
          // With a mouse, shown while the message is pointed at, focused into, has a menu open or is translating; on a
          // touch screen, which cannot point, always. As tall as the first line, the buttons standing out of it, so
          // the header is no taller for them.
          <span
            className={cn(
              'flex h-[1lh] shrink-0 items-center transition-opacity',
              'md:pointer-fine:opacity-0 md:pointer-fine:group-hover/entry:opacity-100 md:pointer-fine:focus-within:opacity-100',
              'md:pointer-fine:has-[[data-popup-open]]:opacity-100 md:pointer-fine:has-[[role=status]]:opacity-100',
            )}
          >
            {phone && actions ? (
              <TranslateIn place='status'>{actions}</TranslateIn>
            ) : (
              actions
            )}
            <MessageMenu
              translate={
                phone && actions ? (
                  <TranslateIn place='menu'>{actions}</TranslateIn>
                ) : undefined
              }
              entryId={entryId}
              onEdit={onEdit}
              onDelete={onDelete}
              onFlag={onFlag}
              onCopy={
                children.trim()
                  ? () =>
                      textRef.current
                        ? copyFormatted(textRef.current, children)
                        : copyText(children)
                  : undefined
              }
            />
          </span>
        ) : null}
      </header>
      {byline}
      {body ??
        (children.trim() ? (
          <div ref={textRef} className='min-w-0'>
            {/* Files in the text are not cut off with it: it stands whole around them. */}
            {hasInlineFiles(children) ? (
              <EntryMarkdown files={files}>{children}</EntryMarkdown>
            ) : (
              <LongText lines={5}>
                <EntryMarkdown files={files}>{children}</EntryMarkdown>
              </LongText>
            )}
          </div>
        ) : null)}
      {/* What the text shows is not listed again. */}
      <EntryFiles files={filesOutsideText(files, children)} />
      {footer}
    </article>
  );
  if (!speaker) return card;
  return (
    <div className='flex items-start gap-2'>
      {/* Centred on the name's line, not the message's top. A note has its icon there rather than an avatar: it is said
          to the team, not in the conversation. */}
      <div
        className={cn(
          'flex h-[1lh] w-8 shrink-0 items-center justify-center text-sm',
          speaker.side !== 'note' && 'mt-2',
        )}
      >
        {speaker.side === 'note' ? (
          <span className='text-(--status-warning) [&_svg]:size-4'>{icon}</span>
        ) : speaker.agent ? (
          <AgentAvatar />
        ) : (
          <InitialAvatar
            id={speaker.id}
            name={speaker.avatarName ?? speaker.name}
          />
        )}
      </div>
      {card}
    </div>
  );
}

/** An agent's avatar: its mark on a round tint of the theme's colour, where a person has their initial. */
function AgentAvatar(): ReactElement {
  return (
    <span
      aria-hidden
      className='grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary'
    >
      <BotIcon className='size-4' />
    </span>
  );
}

/**
 * How a customer's message came: its channel's mark alone, as the ticket's own at its top; under the pointer the
 * channel's name, and where in it they wrote (the group, the mailbox) when it is the ticket's own channel.
 */
function CustomerChannelMark({
  channel,
  ticket,
}: {
  readonly channel: string;
  readonly ticket: Pick<TicketDetail, 'source' | 'channelPlace'>;
}): ReactElement | null {
  if (!isOneOfValues(TICKET_SOURCES, channel)) return null;
  return (
    <TicketChannel
      source={channel}
      // A message a merged ticket brought in came through its own place, which this ticket does not know.
      place={channel === ticket.source ? ticket.channelPlace : null}
    />
  );
}

/**
 * What the web form said, over its opening message, as a mail's envelope is: the name, address and company the person
 * filled in, as they wrote them, whatever the ticket's contact has become since.
 */
/** Whether the ticket's submission asked how widely the problem reaches: in the portal, or through the API. */
const asksImpact = (ticket: TicketDetail): boolean =>
  ticket.source === 'portal' || ticket.source === 'api';

function FormEnvelopeLine({
  form,
  ticket,
}: {
  readonly form: TicketDetail['form'];
  readonly ticket: TicketDetail;
}): ReactElement {
  const { t } = useTranslation();
  const rows: readonly (readonly [string, string])[] = [
    ...(form
      ? [
          [t('tickets.timeline.form.name'), form.name] as const,
          [t('tickets.timeline.form.email'), form.email] as const,
          ...(form.company
            ? [[t('tickets.timeline.form.company'), form.company] as const]
            : []),
        ]
      : []),
    // Not sure included, as the customer answered it.
    ...(asksImpact(ticket)
      ? [
          [
            t('tickets.fields.impact'),
            ticket.impact
              ? t(`tickets.impact.${ticket.impact}`)
              : t('portal.new.impactNone'),
          ] as const,
        ]
      : []),
  ];
  return (
    <dl className='grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs leading-5 text-muted-foreground'>
      {rows.map(([label, value]) => (
        <Fragment key={label}>
          <dt>{label}</dt>
          <dd className='min-w-0 text-foreground/80 wrap-anywhere'>{value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
