import {
  ApiClientError,
  useApiClient,
  useSubmission,
  useToaster,
} from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { htmlToPlainText } from '@nocobase/app-plugin-mail/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import {
  EyeOffIcon,
  MessageSquarePlusIcon,
  RefreshCwIcon,
  TicketPlusIcon,
} from 'lucide-react';
import { Fragment, useRef, useState } from 'react';
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';
import { cn } from 'cn';
import { FeedbackForm } from '#components/feedback-form';
import { RecordLink } from '#components/record-link';
import { RouteDrawer } from '#components/route-drawer';
import { useRouteOverlay } from '#components/use-route-overlay';
import { Button } from '#components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '#components/ui/toggle-group';
import { Input } from '#components/ui/input';
import { Field, FieldLabel, FieldLegend, FieldSet } from '#components/ui/field';
import { RadioGroup, RadioGroupItem } from '#components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { SentenceGap } from '#components/sentence-gap';
import { useListData } from '#hooks/use-list-data';
import { EntryFiles } from '../attachments/entry-files.js';
import { EntryMarkdown } from '../attachments/entry-markdown.js';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';
import { companyMark, personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import { SELECT_CONTENT } from '../tickets/filter-select.js';
import type { CompanyLogo, Named } from '../types.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { ContactDetail, ReadOnlyField } from '../contact-fields.js';
import { MailFailure } from './shared.js';
import type { PendingDetail, RetryResult } from './types.js';
import { mailText, mailTitle } from './body.js';
import { MailReasonBadge } from './reason-badge.js';
import { senderRules } from './ignored-senders.js';
import { FullBodyNotice, RefusedFilesNotice } from './full-body.js';
// Labels beside their values, the same columns for the facts and the claim form so everything lines up, each label
// on its value's first line; one column on a phone. The facts are read, so their rows are as tall as their text; the
// form's are at least as tall as a field (FORM_ROWS).
const GRID =
  'grid grid-cols-1 items-baseline gap-x-4 gap-y-3 sm:grid-cols-[6rem_minmax(0,1fr)]';
// The form's labels are as tall as a field and centre their words on it, from the top of the row: aligned by
// baselines, a company's logo or a contact's mark in a picker set its label lower than the rest, and a label with no
// baseline of its own (the contact's, over the choice) sat higher.
const FORM_ROWS =
  'sm:auto-rows-[minmax(2rem,auto)] sm:items-start sm:[&>label]:flex sm:[&>label]:min-h-8 sm:[&>label]:items-center sm:[&>span]:min-h-8';
// The owner select's value for nobody.
const NOBODY = '__nobody__';

type ClaimInput = {
  title?: string;
  ownerId?: string | null;
  contactId?: string;
  companyId?: string;
  name?: string;
  phone?: string;
  jobTitle?: string;
  thread?: 'join' | 'new';
  ticketId?: string;
};
// Mail whose thread names a ticket it could not go into: claimed, it becomes a ticket of its own, unless the person
// adds it to that ticket instead (`join`, for a sender not yet one of the ticket's contacts).
const THREAD_REASONS = new Set([
  'MAIL_THREAD_FORBIDDEN',
  'MAIL_THREAD_NOT_FOUND',
  'MAIL_THREAD_CONFLICT',
  'MAIL_TICKET_CLOSED',
]);
/** Someone on a mail: their name, and their address after it, quieter; the address alone when no name came. */
function MailPerson({
  person,
}: {
  readonly person: { readonly name?: string; readonly address: string };
}) {
  const name = person.name?.trim();
  return name && name !== person.address ? (
    <span>
      {name} <span className='text-muted-foreground'>{person.address}</span>
    </span>
  ) : (
    <span>{person.address}</span>
  );
}
/**
 * A ticket the mail names, as a task's linked tickets show theirs: the number quieter, then the title, opening the
 * ticket among All tickets.
 */
function TicketReference({
  ticket,
}: {
  readonly ticket: { id: string; number: number; title: string };
}) {
  return (
    // The title blue under the pointer rather than underlined; the number stays quiet.
    <RecordLink
      className='break-words transition-colors hover:text-primary hover:no-underline'
      to={`/tickets/everything/${encodeURIComponent(ticket.id)}`}
    >
      <span className='font-normal text-muted-foreground tabular-nums'>
        #{ticket.number}
      </span>{' '}
      {ticket.title}
    </RecordLink>
  );
}
/** A contact as the picker lists it, with what the claim may add to it. */
type ContactChoice = Named & {
  email: string | null;
  phone: string | null;
  jobTitle?: string | null;
};

export default function PendingMailDetail() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const busyRef = useRef(false);
  const request = useListData<{ data: PendingDetail }>(
    `pendingMail/${encodeURIComponent(id)}`,
  );
  // The mail as a retry left it, read again in place of the first read while the drawer stays open.
  const [fresh, setFresh] = useState<PendingDetail>();
  const item = fresh?.id === id ? fresh : request.data?.data;
  return (
    <RouteDrawer
      title={item?.snapshot.message.subject || t('mail.noSubject')}
      className='sm:max-w-2xl'
      beforeClose={() => !busyRef.current}
    >
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : request.loading || !item ? (
        <FormSkeleton />
      ) : (
        <PendingBody
          item={item}
          onBusy={(v) => {
            busyRef.current = v;
          }}
          onUpdated={setFresh}
        />
      )}
    </RouteDrawer>
  );
}
function usePendingMail({
  item,
  onBusy,
  onUpdated,
}: {
  item: PendingDetail;
  onBusy: (v: boolean) => void;
  onUpdated: (item: PendingDetail) => void;
}) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const navigate = useNavigate();
  const location = useLocation();
  const parent = useOutletContext<{ reload(): void }>();
  const canClaim = useCan({
    resource: { type: 'settings', id: 'support.pendingMail' },
    action: 'claim',
  });
  const canIgnore = useCan({
    resource: { type: 'settings', id: 'support.pendingMail' },
    action: 'ignore',
  });
  // A sender who is already a contact starts the form chosen: their company and themselves.
  const known = item.senderContact;
  // Ignoring a stranger's mail may ignore that sender from now on; a contact's never. The detail carries the sender
  // only in its snapshot: the list's `from` is not part of it.
  const ignorable = known
    ? null
    : senderRules(item.snapshot.message.from?.address);
  const [ignoreSender, setIgnoreSender] = useState<
    'none' | 'address' | 'domain'
  >('none');
  const [company, setCompany] = useState<
    (Named & { logo?: CompanyLogo | null }) | null
  >(known?.company ?? null);
  const [contact, setContact] = useState<ContactChoice | null>(
    known
      ? {
          id: known.id,
          name: known.name,
          email: known.email,
          phone: known.phone,
          jobTitle: known.jobTitle,
        }
      : null,
  );
  // A sender no contact has: most often someone new, so the form starts on making them one.
  const [create, setCreate] = useState(
    !known && item.reason === 'MAIL_SENDER_UNKNOWN',
  );
  const [name, setName] = useState(item.snapshot.message.from?.name ?? '');
  // A new contact's, or what a chosen contact does not have yet.
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const sender = item.snapshot.message.from?.address ?? '';
  // A chosen contact with another address cannot take this one here: it is how they are reached and sign in.
  const otherAddress =
    !create &&
    Boolean(contact?.email) &&
    contact!.email!.toLowerCase() !== sender.toLowerCase();
  // The new ticket's title: the subject without reply prefixes and ticket number, or what the ticket would be called without one, for the person to rename.
  const [title, setTitle] = useState(
    () => mailTitle(item.snapshot.message.subject) || t('mail.noSubject'),
  );
  // The new ticket's owner, nobody unless chosen; someone else only for who may assign tickets, as when creating one.
  const [owner, setOwner] = useState<Named | null>(null);
  const assign = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'assign',
  });
  const { session } = useAuthentication();
  const me = session
    ? { id: session.user.id, name: session.user.name ?? '' }
    : null;
  const [error, setError] = useState<unknown>();
  const [ignoring, setIgnoring] = useState(false);
  const [busy, setBusy] = useState(false);
  // A reply shows what is new in it, as its ticket will; the earlier mail it quotes a click away.
  const [quoteShown, setQuoteShown] = useState(false);
  const submission = useSubmission();
  const outcome = usePendingOutcome<ClaimInput>(`claim-mail:${item.id}`);
  // The ticket a reply could not go into because its sender is not one of the ticket's contacts: it may join it.
  // The tickets the mail may be added to: the one it replies to when its sender is not one of that ticket's contacts or
  // that ticket is past its reopening period (joining reopens it), or those its thread names when they disagree. It
  // goes to the first unless the person chooses another, or a ticket of its own (only that needs a title); a reply past
  // the period starts on a ticket of its own, as the period means.
  const reopening = item.reason === 'MAIL_TICKET_CLOSED';
  const joinables =
    (item.reason === 'MAIL_THREAD_FORBIDDEN' || reopening) && item.ticket
      ? [item.ticket]
      : item.reason === 'MAIL_THREAD_CONFLICT'
        ? (item.tickets ?? [])
        : [];
  const [choice, setChoice] = useState(() =>
    reopening ? 'new' : (joinables[0]?.id ?? 'new'),
  );
  const joinable = joinables.find((ticket) => ticket.id === choice) ?? null;
  const joining = Boolean(joinable);
  // The claim form's values, and what it started from, so leaving the drawer after changing it asks first.
  const claimValues = () => ({
    choice,
    title,
    ownerId: owner?.id ?? null,
    companyId: company?.id ?? null,
    contactId: contact?.id ?? null,
    create,
    name,
    phone,
    jobTitle,
  });
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [unclaimed] = useState(claimValues);
  // Settled as made into a ticket after an unknown result: nothing is unsaved any more, so the close does not ask.
  const claimedRef = useRef(false);
  async function claim(again?: ClaimInput, join = false) {
    setBusy(true);
    onBusy(true);
    setError(undefined);
    const thread = join
      ? ('join' as const)
      : THREAD_REASONS.has(item.reason ?? '')
        ? ('new' as const)
        : undefined;
    try {
      // Joining a ticket names it and leaves its title and owner as they are.
      const ticket = join
        ? { ticketId: joinable!.id }
        : { title: title.trim(), ownerId: owner?.id ?? null };
      const input =
        again ??
        (create
          ? {
              thread,
              ...ticket,
              companyId: company!.id,
              name,
              phone: phone.trim() || undefined,
              jobTitle: jobTitle.trim() || undefined,
            }
          : {
              thread,
              ...ticket,
              contactId: contact!.id,
              phone: (!contact!.phone && phone.trim()) || undefined,
              jobTitle: (!contact!.jobTitle && jobTitle.trim()) || undefined,
            });
      const result = await outcome.run(input, (key) =>
        api.request({
          path: `pendingMail/${item.id}/claim`,
          method: 'POST',
          json: input,
          headers: { 'Idempotency-Key': key },
        }),
      );
      if (result) {
        parent.reload();
        toaster.show({
          type: 'success',
          title:
            input.thread === 'join' && joinable
              ? t('mail.joined', { number: joinable.number })
              : t('mail.claimed'),
        });
        onBusy(false);
        // Within the save, so leaving does not ask to discard what was just made into a ticket. By navigating: `close()`
        // does nothing while the form's save runs.
        await navigate(
          { pathname: '..', search: location.search },
          { replace: true },
        );
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  /**
   * A retry is another try, not a decision: the drawer stays open on what it did. Processed, the mail has left pending
   * mail, and the toast names its ticket; still waiting, the mail is read again in place, its reason as it is now.
   */
  async function retryMail() {
    setBusy(true);
    onBusy(true);
    setError(undefined);
    try {
      const result = await submission.run(
        { kind: 'retry', id: item.id },
        (key) =>
          api.request<{ data: RetryResult }>({
            path: `pendingMail/${item.id}/retry`,
            method: 'POST',
            json: {},
            headers: { 'Idempotency-Key': key },
          }),
      );
      if (!result) return;
      parent.reload();
      const done = result.data;
      if (done.state === 'processed' && done.ticket) {
        toaster.show({
          type: 'success',
          title: t(
            done.outcome === 'added' ? 'mail.retryAdded' : 'mail.retryCreated',
            { number: done.ticket.number },
          ),
        });
        onBusy(false);
        void close();
        return;
      }
      const { data } = await api.request<{ data: PendingDetail }>({
        path: `pendingMail/${item.id}`,
      });
      onUpdated(data);
      toaster.show(
        done.reason === item.reason
          ? { type: 'error', title: t('mail.retryUnchanged') }
          : { type: 'info', title: t('mail.retryWaiting') },
      );
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  async function action(kind: 'ignore' | 'restore') {
    setBusy(true);
    onBusy(true);
    setError(undefined);
    try {
      const json =
        kind === 'ignore' && ignoreSender !== 'none' ? { ignoreSender } : {};
      const result = await submission.run(
        { kind, id: item.id, ...json },
        (key) =>
          api.request<{
            data: { sender?: { rule: string; ignored: number } | null };
          }>({
            path: `pendingMail/${item.id}/${kind}`,
            method: 'POST',
            json,
            headers: { 'Idempotency-Key': key },
          }),
      );
      if (result) {
        parent.reload();
        setIgnoring(false);
        // Its sender ignored from now on: which rule, and how much of that sender's waiting mail went with it.
        const sender = kind === 'ignore' ? result.data.sender : null;
        toaster.show({
          type: 'success',
          title: sender
            ? t('mail.ignoredWithSender', { rule: sender.rule })
            : t(kind === 'ignore' ? 'mail.ignored' : 'mail.restored'),
          ...(sender?.ignored
            ? {
                description: t('mail.ignoredOthers', {
                  count: sender.ignored,
                }),
              }
            : {}),
        });
        onBusy(false);
        void close();
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  const message = item.snapshot.message;
  // A body not downloaded, of which the provider gave a preview.
  const onlyPreview = !item.snapshot.ready && Boolean(message.preview?.trim());
  // When the mailbox received it; when it was sent if the provider does not say.
  const received = message.receivedAt ?? message.sentAt;
  // Ignored mail is read only: it can be processed again, nothing else.
  const ignored = item.state === 'ignored';
  // Processed mail is read only: the ticket it went into, and how it got there.
  const processed = item.state === 'processed';
  // Retrying answers why the mail waits, so it sits beside that reason, not among the claim form's decisions.
  const retry = canClaim.can && item.state === 'retry';
  return {
    item,
    t,
    locale,
    api,
    close,
    parent,
    canClaim,
    canIgnore,
    known,
    ignorable,
    ignoreSender,
    setIgnoreSender,
    company,
    setCompany,
    contact,
    setContact,
    create,
    setCreate,
    name,
    setName,
    phone,
    setPhone,
    jobTitle,
    setJobTitle,
    sender,
    otherAddress,
    title,
    setTitle,
    owner,
    setOwner,
    assign,
    me,
    error,
    ignoring,
    setIgnoring,
    busy,
    quoteShown,
    setQuoteShown,
    outcome,
    reopening,
    joinables,
    choice,
    setChoice,
    joinable,
    joining,
    claimValues,
    unclaimed,
    claimedRef,
    claim,
    retryMail,
    action,
    message,
    onlyPreview,
    received,
    ignored,
    processed,
    retry,
  };
}
function PendingBody(props: {
  item: PendingDetail;
  onBusy: (v: boolean) => void;
  onUpdated: (item: PendingDetail) => void;
}) {
  const model = usePendingMail(props);
  const {
    t,
    canClaim,
    canIgnore,
    error,
    busy,

    action,
    ignored,
    processed,
  } = model;
  return (
    // One spacing throughout, 12px: between rows, under headings and between sections; the claim form sits apart below
    // its rule.
    <div className='flex flex-col gap-3'>
      {/* Each label beside its value, as the claim form below is laid out. */}
      {/* Every row as tall as a tag, so rows with a tag and rows of text keep one pitch. */}
      <MailFacts model={model} />
      <MailMessageBody model={model} />
      {processed ? null : ignored ? (
        canIgnore.can ? (
          <div className='mt-3 flex flex-col gap-3 border-t pt-6'>
            <h2 className='font-semibold'>{t('mail.restore')}</h2>
            <p className='text-sm text-muted-foreground'>
              {t('mail.restoreHint')}
            </p>
            <MailFailure error={error} />
            <Button
              className='self-start'
              disabled={busy}
              onClick={() => void action('restore')}
            >
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {t('mail.restore')}
            </Button>
          </div>
        ) : null
      ) : canClaim.can ? (
        <MailClaimForm model={model} />
      ) : (
        <>
          <MailFailure error={error} />
        </>
      )}
      <IgnoreMailDialog model={model} />
    </div>
  );
}

function MailHandling({ model }: { model: ReturnType<typeof usePendingMail> }) {
  const {
    item,
    t,
    locale,
    canIgnore,
    setIgnoring,
    busy,

    retryMail,
    ignored,
    processed,
    retry,
  } = model;
  return (
    <>
      {/* Then why it is where it is, and what answers that; then the ticket it went into or replies to. */}
      {processed ? (
        <>
          <dt className='font-medium'>{t('mail.handling')}</dt>
          <dd>
            {item.processedBy
              ? t('mail.claimedBy', {
                  name: item.processedBy.name || t('mail.someone'),
                })
              : t(
                  item.outcome === 'added'
                    ? 'mail.autoAdded'
                    : 'mail.autoCreated',
                )}
            {item.processedAt ? (
              <span className='text-muted-foreground'>
                {' · '}
                {new Date(String(item.processedAt)).toLocaleString(locale)}
              </span>
            ) : null}
          </dd>
        </>
      ) : (
        <>
          <dt className='font-medium'>
            {t(ignored ? 'mail.ignoredReason' : 'mail.reason')}
          </dt>
          {/* The tag the list shows, and what answers it beside it. */}
          <dd className='flex flex-wrap items-center gap-x-3 gap-y-1'>
            <MailReasonBadge mail={item} />
            {retry ? (
              // A quiet action in the sentence's flow, as the reason's answer; it turns while the retry runs.
              <Button
                type='button'
                variant='link'
                size='xs'
                className='h-auto px-0 text-sm hover:text-primary/80 hover:no-underline'
                disabled={busy}
                onClick={() => void retryMail()}
              >
                <RefreshCwIcon
                  data-icon='inline-start'
                  className={busy ? 'animate-spin' : undefined}
                />
                {t('mail.retryProcessing')}
              </Button>
            ) : null}
            {/* Setting it aside answers why it waits too: beside the reason, quieter than retrying, apart from the
                claim form's decision below. */}
            {canIgnore.can && !ignored ? (
              <Button
                type='button'
                variant='link'
                size='xs'
                className='h-auto px-0 text-sm text-muted-foreground hover:text-foreground hover:no-underline'
                disabled={busy}
                onClick={() => setIgnoring(true)}
              >
                <EyeOffIcon data-icon='inline-start' />
                {t('mail.ignore')}
              </Button>
            ) : null}
          </dd>
        </>
      )}
    </>
  );
}

function MailFacts({ model }: { model: ReturnType<typeof usePendingMail> }) {
  const { item, t, locale, message, received, ignored, processed } = model;
  return (
    <dl
      className={cn(
        GRID,
        // Short facts: label beside value on a phone too, where the form below stacks its fields.
        // A value that wraps keeps to the text's own line height; the rows are parted by the gap.
        'grid-cols-[6rem_minmax(0,1fr)] gap-y-2 text-sm [&>dd]:leading-6 [&>dt]:leading-6',
      )}
    >
      {/* Where the mail stands, first: the list it is in. */}
      <dt className='font-medium'>{t('mail.mailState')}</dt>
      {/* As words after a dot in its colour, not a tag: the state's tag over the reason's read as two buttons. */}
      <dd className='flex items-center gap-2'>
        <span
          aria-hidden='true'
          className={cn(
            'size-2 shrink-0 rounded-full',
            ignored
              ? 'bg-muted-foreground/50'
              : item.state === 'processed'
                ? 'bg-(--status-success)'
                : 'bg-primary',
          )}
        />
        {t(
          ignored
            ? 'mail.ignoredTab'
            : item.state === 'processed'
              ? 'mail.processedTab'
              : 'mail.pendingTab',
        )}
      </dd>
      <MailHandling model={model} />
      {/* Ignored mail, under why: when, and who set it aside, as the list's columns say on wide screens. */}
      {ignored && item.ignoredAt ? (
        <>
          <dt className='font-medium'>{t('mail.ignoredAt')}</dt>
          <dd>
            {new Date(String(item.ignoredAt)).toLocaleString(locale)}
            {item.ignoredBy?.name ||
            item.reason === 'MAIL_FILTERED' ||
            item.reason === 'MAIL_SENDER_IGNORED' ? (
              <span className='text-muted-foreground'>
                {' · '}
                {item.ignoredBy?.name || t('mail.autoIgnored')}
              </span>
            ) : null}
          </dd>
        </>
      ) : null}
      {item.tickets?.length ? (
        <>
          {/* The tickets its thread names when they disagree, one a line, each with how it is named: the claim form
                offers each. */}
          <dt className='font-medium'>{t('mail.namedTickets')}</dt>
          <dd className='flex min-w-0 flex-col gap-1'>
            {item.tickets.map((ticket) => (
              // Why it is named, in words, on one quieter line under it.
              <span key={ticket.id} className='flex flex-col'>
                <TicketReference ticket={ticket} />
                <span className='text-xs leading-5 text-muted-foreground'>
                  {ticket.via
                    .map((via) => t(`mail.namedVia.${via}`))
                    .join(t('mail.namedViaSeparator'))}
                </span>
              </span>
            ))}
          </dd>
        </>
      ) : null}
      {item.ticket ? (
        <>
          <dt className='font-medium'>
            {t(processed ? 'mail.wentInto' : 'mail.repliesTo')}
          </dt>
          <dd className='min-w-0'>
            <TicketReference ticket={item.ticket} />
          </dd>
        </>
      ) : null}
      <dt className='font-medium'>{t('mail.from')}</dt>
      <dd className='break-all'>
        {message.from ? (
          <MailPerson person={message.from} />
        ) : (
          t('mail.noSender')
        )}
      </dd>
      {message.cc?.length ? (
        <>
          <dt className='font-medium'>{t('mail.cc')}</dt>
          {/* One run of text, comma separated, wrapping only when the line is full. */}
          <dd className='break-words'>
            {message.cc.map((person, index) => (
              <Fragment key={person.address}>
                {index ? t('mail.ccSeparator') : null}
                <MailPerson person={person} />
              </Fragment>
            ))}
          </dd>
        </>
      ) : null}
      {received ? (
        <>
          <dt className='font-medium'>{t('mail.received')}</dt>
          <dd>{new Date(received).toLocaleString(locale)}</dd>
        </>
      ) : null}
    </dl>
  );
}

function MailMessageBody({
  model,
}: {
  model: ReturnType<typeof usePendingMail>;
}) {
  const {
    item,
    t,

    quoteShown,
    setQuoteShown,
    message,
    onlyPreview,
    processed,
  } = model;
  return (
    <>
      {/* Its heading on the facts' pitch: as tall a line as theirs, as close under the last as they are to each
          other (the column's 12px less their 4px), so it does not stand further off than a row. */}
      <section className='-mt-2 flex flex-col gap-3'>
        {/* Without its body: the provider's preview when it gave one (Gmail does; IMAP previews only a body it
            downloaded), called that; otherwise only that the body is not here yet. */}
        <h2 className='text-sm leading-7 font-semibold'>
          {t(onlyPreview ? 'mail.messagePreview' : 'mail.messageBody')}
        </h2>
        {/* As the ticket will show it: the same text, through the same renderer as its timeline. */}
        <div className='max-h-96 overflow-auto rounded-md border bg-muted/30 p-4 text-sm'>
          {item.snapshot.ready && item.replyText && !quoteShown ? (
            <EntryMarkdown files={item.files}>{item.replyText}</EntryMarkdown>
          ) : item.snapshot.ready ? (
            <EntryMarkdown files={item.files}>
              {mailText(
                message.text ||
                  (message.html ? htmlToPlainText(message.html) : ''),
              ) || t('mail.noBody')}
            </EntryMarkdown>
          ) : onlyPreview ? (
            <EntryMarkdown files={item.files}>
              {mailText(message.preview ?? '')}
            </EntryMarkdown>
          ) : (
            <p className='text-muted-foreground'>
              {t('mail.bodyNotDownloaded')}
            </p>
          )}
        </div>
        {item.snapshot.ready && item.replyText ? (
          <p className='text-xs text-muted-foreground'>
            {t(quoteShown ? 'mail.quoteShown' : 'mail.quoteHidden')}
            <SentenceGap />
            <Button
              type='button'
              variant='link'
              // Words in the sentence: its size and height, no button frame or underline.
              className='h-auto rounded-sm border-0 p-0 text-xs font-normal text-primary hover:text-primary/80 hover:no-underline'
              onClick={() => setQuoteShown((shown) => !shown)}
            >
              {t(quoteShown ? 'mail.hideQuote' : 'mail.showQuote')}
            </Button>
          </p>
        ) : null}
        {item.fullBody && (!item.replyText || quoteShown) ? (
          <FullBodyNotice body={item.fullBody} />
        ) : null}
        {onlyPreview ? (
          <p className='text-xs text-muted-foreground'>
            {t('mail.previewOnly')}
          </p>
        ) : null}
      </section>
      {item.files.length ? (
        <section className='flex flex-col gap-3'>
          <h2 className='font-semibold'>{t('mail.attachments')}</h2>
          <EntryFiles files={item.files} />
          {/* Said before it is claimed, as the ticket will say it after. */}
          {!processed && item.files.some((f) => f.refusal) ? (
            <RefusedFilesNotice
              pending
              files={item.files.flatMap((f) =>
                f.refusal ? [{ name: f.filename, reason: f.refusal }] : [],
              )}
            />
          ) : null}
        </section>
      ) : null}
    </>
  );
}

function ClaimTicketFields({
  model,
}: {
  model: ReturnType<typeof usePendingMail>;
}) {
  const {
    t,
    title,
    setTitle,
    owner,
    setOwner,
    assign,
    me,
    busy,
    outcome,
    reopening,
    joinables,
    choice,
    setChoice,
    joinable,
    joining,
  } = model;
  return (
    <>
      {joinables.length ? (
        <>
          <span className='flex items-center text-sm font-medium'>
            {t('mail.claimAs')}
          </span>
          <div className='flex min-w-0 flex-col items-start gap-1.5'>
            <ToggleGroup
              value={[choice]}
              aria-label={t('mail.claimAs')}
              disabled={busy || outcome.unknown}
              onValueChange={(value: string[]) => {
                if (value[0]) setChoice(value[0]);
              }}
              className='flex-wrap'
            >
              {joinables.map((ticket) => (
                <ToggleGroupItem key={ticket.id} value={ticket.id}>
                  {t('mail.joinTicket', { number: ticket.number })}
                </ToggleGroupItem>
              ))}
              <ToggleGroupItem value='new'>
                {t('mail.newTicket')}
              </ToggleGroupItem>
            </ToggleGroup>
            {reopening && joinable ? (
              <p className='text-sm text-muted-foreground'>
                {t('mail.joinReopens', { number: joinable.number })}
              </p>
            ) : null}
          </div>
        </>
      ) : null}
      {/* A title and an owner are the new ticket's; a ticket being joined keeps its own. */}
      {joining ? null : (
        <>
          <FieldLabel htmlFor='mail-ticket-title'>
            {t('mail.ticketTitle')}
            <RequiredMark />
          </FieldLabel>
          <Input
            id='mail-ticket-title'
            aria-required='true'
            value={title}
            maxLength={255}
            onChange={(e) => setTitle(e.target.value)}
            disabled={busy || outcome.unknown}
          />
          <FieldLabel htmlFor='mail-owner'>
            {t('tickets.fields.owner')}
          </FieldLabel>
          {/* One grid cell: the picker also renders a hidden input. */}
          <div className='min-w-0'>
            {assign.can ? (
              <RemotePicker
                id='mail-owner'
                path='supportAssignees'
                mark={personMark}
                value={owner}
                onChange={setOwner}
                placeholder={t('tickets.unassigned')}
                disabled={busy || outcome.unknown}
              />
            ) : (
              <Select
                items={[
                  ...(me
                    ? [
                        {
                          value: me.id,
                          label: t('tickets.create.ownerMe'),
                        },
                      ]
                    : []),
                  { value: NOBODY, label: t('tickets.unassigned') },
                ]}
                value={owner?.id ?? NOBODY}
                onValueChange={(value: string | null) =>
                  setOwner(value && value !== NOBODY ? me : null)
                }
                disabled={busy || outcome.unknown}
              >
                <SelectTrigger id='mail-owner' className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={SELECT_CONTENT}>
                  <SelectGroup>
                    {me ? (
                      <SelectItem value={me.id}>
                        {t('tickets.create.ownerMe')}
                      </SelectItem>
                    ) : null}
                    <SelectItem value={NOBODY}>
                      {t('tickets.unassigned')}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            )}
          </div>
        </>
      )}
    </>
  );
}

function ClaimContactFields({
  model,
}: {
  model: ReturnType<typeof usePendingMail>;
}) {
  const {
    t,
    known,
    company,
    setCompany,
    contact,
    setContact,
    create,
    setCreate,
    name,
    setName,
    phone,
    setPhone,
    jobTitle,
    setJobTitle,
    sender,
    otherAddress,
    busy,
    outcome,
  } = model;
  return (
    <>
      <FieldLabel htmlFor='mail-company'>
        {t('mail.company')}
        <RequiredMark />
      </FieldLabel>
      {/* One grid cell: the picker also renders a hidden input, which would take a cell of its own. */}
      <div className='min-w-0'>
        <RemotePicker
          id='mail-company'
          path='companyOptions'
          mark={companyMark}
          value={company}
          onChange={(v) => {
            setCompany(v);
            setContact(null);
          }}
          placeholder={t('mail.chooseCompany')}
          disabled={busy || outcome.unknown}
        />
      </div>
      <span className='flex items-center gap-2 text-sm font-medium'>
        {t('mail.contact')}
        <RequiredMark />
      </span>
      {/* A sender a contact already has is that contact: a new one would take the same address, and another would
                not have it, so there is no choice to make. */}
      {known ? null : (
        <ToggleGroup
          value={[create ? 'new' : 'existing']}
          aria-label={t('mail.contact')}
          disabled={busy || outcome.unknown}
          onValueChange={(value: string[]) => {
            if (value[0] === 'new' || value[0] === 'existing')
              setCreate(value[0] === 'new');
          }}
          className='justify-self-start'
        >
          <ToggleGroupItem value='existing'>
            {t('mail.existingContact')}
          </ToggleGroupItem>
          <ToggleGroupItem value='new'>{t('mail.newContact')}</ToggleGroupItem>
        </ToggleGroup>
      )}
      {create ? (
        <>
          <FieldLabel htmlFor='mail-contact-name'>
            {t('mail.contactName')}
            <RequiredMark />
          </FieldLabel>
          <Input
            id='mail-contact-name'
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-required='true'
            disabled={busy || outcome.unknown}
          />
          <ReadOnlyField
            id='mail-contact-email'
            label={t('mail.email')}
            value={sender}
          />
        </>
      ) : (
        <>
          {/* One grid cell under the choice: the picker also renders a hidden input, which would take one too. */}
          <div className='min-w-0 sm:col-start-2'>
            <RemotePicker
              id='mail-contact'
              aria-label={t('mail.contact')}
              path='ticketOptions/contacts'
              query={{ companyId: company?.id ?? '' }}
              mark={personMark}
              value={contact}
              onChange={(v) => {
                setContact(v as ContactChoice | null);
                setPhone('');
                setJobTitle('');
              }}
              placeholder={t('mail.chooseContact')}
              disabled={!company || busy || outcome.unknown}
            />
          </div>
          {contact ? (
            <>
              <ReadOnlyField
                id='mail-contact-email'
                label={t('mail.email')}
                value={contact.email || sender}
              >
                {/* Under the address it is about: what claiming adds, or why it cannot. */}
                {otherAddress ? (
                  <p className='text-sm text-destructive'>
                    {t('mail.otherAddress', { sender })}
                  </p>
                ) : contact.email ? null : (
                  <p className='text-sm text-muted-foreground'>
                    {t('mail.addedOnClaim')}
                  </p>
                )}
              </ReadOnlyField>
            </>
          ) : null}
        </>
      )}
      {create || (contact && !otherAddress) ? (
        <>
          <ContactDetail
            id='mail-contact-phone'
            label={t('mail.phone')}
            known={create ? null : contact!.phone}
            value={phone}
            onChange={setPhone}
            disabled={busy || outcome.unknown}
            type='tel'
          />
          <ContactDetail
            id='mail-contact-job'
            label={t('mail.jobTitle')}
            known={create ? null : (contact!.jobTitle ?? null)}
            value={jobTitle}
            onChange={setJobTitle}
            disabled={busy || outcome.unknown}
          />
        </>
      ) : null}
    </>
  );
}

function MailClaimForm({
  model,
}: {
  model: ReturnType<typeof usePendingMail>;
}) {
  const {
    item,
    t,
    api,
    close,
    parent,
    company,
    contact,
    create,
    name,
    otherAddress,
    title,
    error,
    busy,
    outcome,
    joinable,
    joining,
    claimValues,
    unclaimed,
    claimedRef,
    claim,
  } = model;
  return (
    // A FeedbackForm, so the drawer knows the claim is saving: the close after it does not ask to discard.
    <FeedbackForm
      className='mt-3 flex flex-col gap-3 border-t pt-6'
      submitting={busy}
      values={() => (claimedRef.current ? unclaimed : claimValues())}
      savedValues={unclaimed}
      onSubmit={async (e) => {
        e.preventDefault();
        await claim(undefined, joining);
      }}
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void claim(input)}
        // The mail itself says: processed (or gone from pending mail), it became a ticket; still waiting, it did
        // not. The detail answers processed mail too, so a committed claim reads back as `processed`, not 404.
        check={async () => {
          parent.reload();
          try {
            const { data } = await api.request<{
              data: { state: string };
            }>({ path: `pendingMail/${item.id}` });
            if (data.state === 'processed') return 'found';
            return data.state === 'pending' || data.state === 'retry'
              ? 'notFound'
              : 'unclear';
          } catch (error) {
            if (error instanceof ApiClientError && error.status === 404)
              return 'found';
            throw error;
          }
        }}
        onReleased={(result) => {
          if (result !== 'committed') return;
          claimedRef.current = true;
          void close();
        }}
      />
      <h2 className='flex items-center gap-2 font-semibold'>
        <TicketPlusIcon aria-hidden className='size-4' />
        {t('mail.claim')}
      </h2>
      {/* The same two columns as the facts above: labels on the left, every control in the second column. */}
      <div className={`${GRID} ${FORM_ROWS}`}>
        <ClaimTicketFields model={model} />
        <ClaimContactFields model={model} />
        {/* Only when there is one: an empty cell would still take a row. */}
        {error ? (
          <div className='sm:col-span-2'>
            <MailFailure error={error} />
          </div>
        ) : null}
        {/* The claim's decisions on one row in the fields' column, a field's spacing under the last field. */}
        <div className='flex flex-wrap gap-2 sm:col-start-2'>
          <Button
            type='submit'
            disabled={
              busy ||
              (!joining && !title.trim()) ||
              !company ||
              (create ? !name.trim() : !contact || otherAddress)
            }
          >
            {busy ? (
              <Spinner data-icon='inline-start' />
            ) : joining ? (
              <MessageSquarePlusIcon data-icon='inline-start' />
            ) : (
              <TicketPlusIcon data-icon='inline-start' />
            )}
            {joining
              ? t('mail.joinTicket', { number: joinable!.number })
              : t('mail.claim')}
          </Button>
        </div>
      </div>
    </FeedbackForm>
  );
}

function IgnoreMailDialog({
  model,
}: {
  model: ReturnType<typeof usePendingMail>;
}) {
  const {
    t,
    ignorable,
    ignoreSender,
    setIgnoreSender,
    error,
    ignoring,
    setIgnoring,
    busy,
    action,
    message,
  } = model;
  return (
    <AlertDialog
      open={ignoring}
      onOpenChange={(v) => {
        if (!busy) setIgnoring(v);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('mail.ignoreTitle', {
              subject: message.subject || t('mail.noSubject'),
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('mail.ignoreHint')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {ignorable ? (
          <FieldSet>
            <FieldLegend variant='label'>{t('mail.ignoreLater')}</FieldLegend>
            <RadioGroup
              value={ignoreSender}
              disabled={busy}
              onValueChange={(value) =>
                setIgnoreSender(value as typeof ignoreSender)
              }
            >
              {(
                [
                  ['none', t('mail.ignoreOnlyThis')],
                  [
                    'address',
                    t('mail.ignoreAddress', { address: ignorable.address }),
                  ],
                  ...(ignorable.domain
                    ? [
                        [
                          'domain',
                          t('mail.ignoreDomain', {
                            domain: ignorable.domain,
                          }),
                        ] as const,
                      ]
                    : []),
                ] as const
              ).map(([value, label]) => (
                <Field key={value} orientation='horizontal'>
                  <RadioGroupItem value={value} id={`mail-ignore-${value}`} />
                  <FieldLabel
                    htmlFor={`mail-ignore-${value}`}
                    className='font-normal break-all'
                  >
                    {label}
                  </FieldLabel>
                </Field>
              ))}
            </RadioGroup>
          </FieldSet>
        ) : null}
        <MailFailure error={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {t('actions.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            variant='destructive'
            disabled={busy}
            onClick={() => void action('ignore')}
          >
            {t('mail.ignore')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
