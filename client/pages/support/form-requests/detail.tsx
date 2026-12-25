import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { EyeOffIcon, TicketPlusIcon, Undo2Icon } from 'lucide-react';
import { type ReactElement, useRef, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
import { RouteDrawer } from '#components/route-drawer';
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
import { Button } from '#components/ui/button';
import { FieldError } from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import { ContactClaimFields, type ContactChoice } from '../contact-fields.js';
import type { Named } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import type { FormRequestDetail } from './types.js';
import { FormFailure } from '../form-failure.js';

/** Route `/form-requests/:id`: reading one request and deciding what becomes of it. */

const CONVERT_FORM_ID = 'form-request-convert-form';
// Labels beside their values, the pending mail drawer's columns, for the facts and the form alike; one column on a
// phone. The form's rows are at least as tall as a field, their labels centred on it.
const GRID =
  'grid grid-cols-1 items-baseline gap-x-4 gap-y-3 sm:grid-cols-[6rem_minmax(0,1fr)]';
const FORM_ROWS =
  'sm:auto-rows-[minmax(2rem,auto)] sm:items-start sm:[&>label]:flex sm:[&>label]:min-h-8 sm:[&>label]:items-center sm:[&>span]:min-h-8';
export default function FormRequestDetailPage(): ReactElement {
  const { id = '' } = useParams();
  const busyRef = useRef(false);
  const request = useListData<{ data: FormRequestDetail }>(
    `formRequests/${encodeURIComponent(id)}`,
  );
  return (
    <RouteDrawer
      title={request.data?.data.title ?? ''}
      className='sm:max-w-2xl'
      beforeClose={() => !busyRef.current}
    >
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : request.loading || !request.data ? (
        <FormSkeleton />
      ) : (
        <Body
          // A request taken back starts over as a waiting one.
          key={request.data.data.state}
          item={request.data.data}
          onBusy={(busy) => {
            busyRef.current = busy;
          }}
          onChanged={request.reload}
        />
      )}
    </RouteDrawer>
  );
}

/** One decision on a request, with everything it sends. */
interface ActInput {
  readonly action: 'convert' | 'ignore' | 'restore';
  readonly json: Record<string, unknown>;
}

function Body({
  item,
  onBusy,
  onChanged,
}: {
  readonly item: FormRequestDetail;
  readonly onBusy: (busy: boolean) => void;
  /** Reads the request again, after it was taken back and still waits. */
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  const parent = useOutletContext<{ reload(): void }>();
  const canConvert = useCan({
    resource: { type: 'resource', id: 'support.formRequests' },
    action: 'convert',
  });
  const canIgnore = useCan({
    resource: { type: 'resource', id: 'support.formRequests' },
    action: 'ignore',
  });
  const { session } = useAuthentication();
  const outcome = usePendingOutcome<ActInput>(
    `${session?.user.id}:support:form-request:${item.id}`,
  );

  // A request already decided only says how it went: its ticket, or that it was ignored, when and by whom.
  const open = item.state === 'pending';
  const [error, setError] = useState<string>();
  const [ignoring, setIgnoring] = useState(false);
  const [busy, setBusy] = useState(false);
  const decidedRef = useRef(false);

  const failed = (failure: unknown): string => {
    const reason = reasonOf(failure);
    if (reason === 'MAIL_CONTACT_INVALID')
      return t('formRequests.contactInvalid');
    if (reason === 'MAIL_CONTACT_INACTIVE')
      return t('formRequests.contactInactive');
    if (reason === 'MAILBOX_DISABLED' || reason === 'WEB_FORM_MAILBOX_REQUIRED')
      return t('formRequests.mailboxUnavailable');
    if (reason === 'FORM_REQUEST_NOT_FOUND') return t('formRequests.gone');
    if (statusOf(failure) === 403) return t('support.saveError.forbidden');
    return t('formRequests.failed');
  };

  /** Closes the drawer without asking to discard what was filled in, once the request is decided. */
  function leave(): void {
    decidedRef.current = true;
    void navigate(
      { pathname: '..', search: location.search },
      { replace: true },
    );
  }

  async function act(
    action: ActInput['action'],
    json: Record<string, unknown>,
  ): Promise<void> {
    setBusy(true);
    onBusy(true);
    setError(undefined);
    try {
      const result = await outcome.run({ action, json }, (key, signal) =>
        api.request<{ data: { state?: string } }>({
          path: `formRequests/${encodeURIComponent(item.id)}/${action}`,
          method: 'POST',
          json,
          headers: { 'Idempotency-Key': key },
          signal,
        }),
      );
      if (result) {
        parent.reload();
        setIgnoring(false);
        // Taken back and still waiting: it stays open, to be made a ticket here.
        const waits = action === 'restore' && result.data.state !== 'converted';
        toaster.show({
          type: 'success',
          title: t(
            action === 'convert'
              ? 'formRequests.converted'
              : action === 'ignore'
                ? 'formRequests.ignored'
                : waits
                  ? 'formRequests.restored'
                  : 'formRequests.restoredConverted',
          ),
        });
        if (waits) {
          onBusy(false);
          onChanged();
          return;
        }
        onBusy(false);
        // By navigating, as closing does: `close()` does nothing while the form's save runs.
        leave();
      }
    } catch (failure: unknown) {
      const status = statusOf(failure);
      // No answer, or none that says: explained above the form, not in the confirmation over it.
      if (status === undefined || status >= 500) setIgnoring(false);
      else setError(failed(failure));
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    // Laid out as a pending mail's drawer: the facts as labels beside their values, then the form to make it a ticket
    // apart below its rule, in the same columns.
    <div className='flex flex-col gap-3'>
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void act(input.action, input.json)}
        check={async (original) => {
          const { data } = await api.request<{ data: FormRequestDetail }>({
            path: `formRequests/${encodeURIComponent(item.id)}`,
          });
          if (!original) return 'unclear';
          return data.state === item.state ? 'notFound' : 'found';
        }}
        onReleased={(result) => {
          if (result !== 'committed') return;
          parent.reload();
          leave();
        }}
      />
      <RequestFacts
        item={item}
        busy={busy}
        canIgnore={canIgnore.can}
        onIgnore={() => setIgnoring(true)}
      />
      {open ? (
        <ConvertForm
          allowed={canConvert.can}
          item={item}
          busy={busy}
          error={error}
          decidedRef={decidedRef}
          onConvert={(json) => act('convert', json)}
        />
      ) : item.state === 'ignored' && canIgnore.can ? (
        // Taken back, as ignored mail is: handled again as if it had just come in.
        <div className='mt-3 flex flex-col gap-3 border-t pt-6'>
          <h2 className='flex items-center gap-2 font-semibold'>
            <Undo2Icon aria-hidden className='size-4' />
            {t('formRequests.restore')}
          </h2>
          <p className='text-sm text-muted-foreground'>
            {t('formRequests.restoreHint')}
          </p>
          {error ? <FieldError errors={[{ message: error }]} /> : null}
          <Button
            className='self-start'
            disabled={busy}
            onClick={() => void act('restore', {})}
          >
            {busy ? (
              <Spinner data-icon='inline-start' />
            ) : (
              <Undo2Icon data-icon='inline-start' />
            )}
            {t('formRequests.restore')}
          </Button>
        </div>
      ) : error ? (
        <FieldError errors={[{ message: error }]} />
      ) : null}
      <AlertDialog
        open={ignoring}
        onOpenChange={(open) => {
          if (!busy) setIgnoring(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('formRequests.ignoreTitle', { subject: item.title })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('formRequests.ignoreHint')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error ? <FieldError errors={[{ message: error }]} /> : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              variant='destructive'
              disabled={busy}
              onClick={() => void act('ignore', {})}
            >
              {t('formRequests.ignore')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function RequestFacts({
  item,
  busy,
  canIgnore,
  onIgnore,
}: {
  readonly item: FormRequestDetail;
  readonly busy: boolean;
  readonly canIgnore: boolean;
  readonly onIgnore: () => void;
}): ReactElement {
  const { t } = useTranslation();

  const open = item.state === 'pending';
  // Where it stands, by the dot the pending mail drawer uses: waiting, a ticket, or set aside.
  const dot =
    item.state === 'ignored'
      ? 'bg-muted-foreground/50'
      : item.state === 'converted'
        ? 'bg-(--status-success)'
        : 'bg-primary';
  return (
    <>
      <dl
        className={cn(
          GRID,
          // Short facts: label beside value on a phone too, where the form below stacks its fields. A value that wraps
          // keeps to the text's own line height; the rows are parted by the gap.
          'grid-cols-[6rem_minmax(0,1fr)] gap-y-2 text-sm [&>dd]:leading-6 [&>dt]:leading-6',
        )}
      >
        <dt className='font-medium'>{t('formRequests.state')}</dt>
        <dd className='flex flex-wrap items-center gap-x-2'>
          <span
            aria-hidden='true'
            className={cn('size-2 shrink-0 rounded-full', dot)}
          />
          {t(`formRequests.views.${item.state}`)}
          {/* Setting it aside, quieter than making it a ticket, beside where it stands. */}
          {open && canIgnore ? (
            <Button
              type='button'
              variant='link'
              size='xs'
              className='h-auto px-0 text-sm text-muted-foreground hover:text-foreground hover:no-underline'
              disabled={busy}
              onClick={onIgnore}
            >
              <EyeOffIcon data-icon='inline-start' />
              {t('formRequests.ignore')}
            </Button>
          ) : null}
        </dd>
        {!open ? <RequestOutcome item={item} /> : null}
        {/* What was filled in, under the form's own words for it. */}
        <dt className='font-medium'>{t('formRequests.fields.name')}</dt>
        <dd className='break-words'>{item.name}</dd>
        <dt className='font-medium'>{t('formRequests.fields.email')}</dt>
        <dd className='break-all'>{item.email}</dd>
        <dt className='font-medium'>{t('formRequests.fields.company')}</dt>
        <dd className='break-words'>{item.company ?? '—'}</dd>
        <dt className='font-medium'>{t('formRequests.fields.subject')}</dt>
        <dd className='break-words'>{item.title}</dd>
        {/* What they need, the longest of them: its label over it, across both columns. */}
        <dt className='col-span-2 font-medium'>
          {t('formRequests.fields.message')}
        </dt>
        <dd className='col-span-2'>
          <div className='max-h-72 overflow-auto rounded-md border bg-muted/30 px-3 py-2 leading-relaxed break-words whitespace-pre-wrap'>
            {item.description}
          </div>
        </dd>
      </dl>
      {item.match ? (
        <p className='text-sm text-muted-foreground'>
          {t('formRequests.match', {
            contact: item.match.contact.name,
            company: item.match.company.name,
          })}
        </p>
      ) : null}
    </>
  );
}

function ConvertForm({
  allowed,
  item,
  busy,
  error,
  decidedRef,
  onConvert,
}: {
  readonly item: FormRequestDetail;
  readonly busy: boolean;
  readonly error: string | undefined;
  readonly allowed: boolean;
  readonly decidedRef: { readonly current: boolean };
  readonly onConvert: (json: Record<string, unknown>) => Promise<void>;
}): ReactElement | null {
  const { t } = useTranslation();
  const [company, setCompany] = useState<Named | null>(
    item.match?.company ?? null,
  );
  const [contact, setContact] = useState<ContactChoice | null>(
    item.match
      ? { ...item.match.contact, email: item.email, phone: null }
      : null,
  );
  // What the new contact, or a chosen one that lacks them, is given: as claiming mail gives them.
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  // A chosen contact with another address is not the person who wrote: replies would go elsewhere.
  const otherAddress = Boolean(
    contact?.email &&
    contact.email.trim().toLowerCase() !== item.email.trim().toLowerCase(),
  );
  const [create, setCreate] = useState(!item.match);
  const [name, setName] = useState(item.name.slice(0, 64));
  // The ticket form's values and what it started from, so leaving the drawer after changing them asks first; once the
  // request is decided, what was filled in is no longer unsaved.
  const convertValues = () => ({
    company: company?.id ?? null,
    contact: contact?.id ?? null,
    create,
    name,
    phone,
    jobTitle,
  });
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [convertStart] = useState(convertValues);
  // Keep the draft mounted while permissions refresh, but never show the form without the grant.
  if (!allowed)
    return error ? <FieldError errors={[{ message: error }]} /> : null;
  return (
    <FeedbackForm
      id={CONVERT_FORM_ID}
      className='mt-3 flex flex-col gap-3 border-t pt-6'
      values={() => (decidedRef.current ? convertStart : convertValues())}
      savedValues={convertStart}
      onSubmit={async () => {
        await onConvert({
          ...(create
            ? { companyId: company?.id, name: name.trim() }
            : { contactId: contact?.id }),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          ...(jobTitle.trim() ? { jobTitle: jobTitle.trim() } : {}),
        });
      }}
    >
      <h2 className='flex items-center gap-2 font-semibold'>
        <TicketPlusIcon aria-hidden className='size-4' />
        {t('formRequests.convert')}
      </h2>
      {/* The same two columns as the facts above: labels on the left, every control in the second column. */}
      {error ? <FormFailure message={error} /> : null}
      <div className={`${GRID} ${FORM_ROWS}`}>
        <ContactClaimFields
          source='form'
          sender={item.email}
          busy={busy}
          company={company}
          setCompany={setCompany}
          contact={contact}
          setContact={setContact}
          create={create}
          setCreate={setCreate}
          name={name}
          setName={setName}
          phone={phone}
          setPhone={setPhone}
          jobTitle={jobTitle}
          setJobTitle={setJobTitle}
          otherAddress={otherAddress}
        />
        <div className='flex flex-wrap gap-2 sm:col-start-2'>
          <Button
            type='submit'
            disabled={
              busy ||
              !company ||
              (create ? !name.trim() : !contact || otherAddress)
            }
          >
            {busy ? (
              <Spinner data-icon='inline-start' />
            ) : (
              <TicketPlusIcon data-icon='inline-start' />
            )}
            {t('formRequests.convert')}
          </Button>
        </div>
      </div>
    </FeedbackForm>
  );
}

function RequestOutcome({
  item,
}: {
  readonly item: FormRequestDetail;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  return (
    <>
      <dt className='font-medium'>{t('mail.handling')}</dt>
      <dd className='flex flex-wrap items-center gap-x-2'>
        <span>
          {t(
            item.state === 'converted'
              ? 'formRequests.outcomeConverted'
              : 'formRequests.outcomeIgnored',
            {
              time: item.decidedAt ? format.dateTime(item.decidedAt) : '',
            },
          )}
          {item.decidedBy?.name
            ? ` · ${item.decidedBy.name}`
            : item.state === 'converted'
              ? ` · ${t('formRequests.automatic')}`
              : ''}
        </span>
        {item.ticket ? (
          <Link
            className='hover:text-primary'
            to={`/tickets/everything/${encodeURIComponent(item.ticket.id)}`}
          >
            <span className='text-muted-foreground tabular-nums'>
              #{item.ticket.number}
            </span>{' '}
            {item.ticket.title}
          </Link>
        ) : null}
      </dd>
    </>
  );
}
