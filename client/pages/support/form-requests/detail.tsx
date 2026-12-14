import { useApiClient, useSubmission, useToaster } from '@nocobase/app-client';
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
import { FieldError, FieldLabel } from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '#components/ui/toggle-group';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { companyMark, personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import { ContactDetail, ReadOnlyField } from '../contact-fields.js';
import type { Named } from '../types.js';
import type { FormRequestDetail } from './types.js';

/** Route `/form-requests/:id`: reading one request and deciding what becomes of it. */

const CONVERT_FORM_ID = 'form-request-convert-form';
/** A contact as the picker lists it, with what making the ticket may add to it. */
type ContactChoice = Named & {
  email: string | null;
  phone: string | null;
  jobTitle?: string | null;
};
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
    resource: { type: 'settings', id: 'support.formRequests' },
    action: 'convert',
  });
  const canIgnore = useCan({
    resource: { type: 'settings', id: 'support.formRequests' },
    action: 'ignore',
  });
  const submission = useSubmission();
  const format = useTicketFormat();
  // A request already decided only says how it went: its ticket, or that it was ignored, when and by whom.
  const open = item.state === 'pending';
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
  const [error, setError] = useState<string>();
  const [ignoring, setIgnoring] = useState(false);
  const [busy, setBusy] = useState(false);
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

  async function act(
    action: 'convert' | 'ignore' | 'restore',
    json: Record<string, unknown>,
  ): Promise<void> {
    setBusy(true);
    onBusy(true);
    setError(undefined);
    try {
      const result = await submission.run(
        { action, id: item.id, json },
        (key) =>
          api.request<{ data: { state?: string } }>({
            path: `formRequests/${encodeURIComponent(item.id)}/${action}`,
            method: 'POST',
            json,
            headers: { 'Idempotency-Key': key },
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
        // Done: the drawer closes without asking to discard what was filled in. By navigating, as closing does:
        // `close()` does nothing while the form's save runs.
        decidedRef.current = true;
        void navigate(
          { pathname: '..', search: location.search },
          { replace: true },
        );
      }
    } catch (failure: unknown) {
      setError(failed(failure));
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  // Where it stands, by the dot the pending mail drawer uses: waiting, a ticket, or set aside.
  const dot =
    item.state === 'ignored'
      ? 'bg-muted-foreground/50'
      : item.state === 'converted'
        ? 'bg-(--status-success)'
        : 'bg-primary';
  return (
    // Laid out as a pending mail's drawer: the facts as labels beside their values, then the form to make it a ticket
    // apart below its rule, in the same columns.
    <div className='flex flex-col gap-3'>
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
          {open && canIgnore.can ? (
            <Button
              type='button'
              variant='link'
              size='xs'
              className='h-auto px-0 text-sm text-muted-foreground hover:text-foreground hover:no-underline'
              disabled={busy}
              onClick={() => setIgnoring(true)}
            >
              <EyeOffIcon data-icon='inline-start' />
              {t('formRequests.ignore')}
            </Button>
          ) : null}
        </dd>
        {!open ? (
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
        ) : null}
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
      {open && canConvert.can ? (
        <FeedbackForm
          id={CONVERT_FORM_ID}
          className='mt-3 flex flex-col gap-3 border-t pt-6'
          values={() => (decidedRef.current ? convertStart : convertValues())}
          savedValues={convertStart}
          onSubmit={async () => {
            await act('convert', {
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
          <div className={`${GRID} ${FORM_ROWS}`}>
            <FieldLabel htmlFor='form-request-company'>
              {t('formRequests.chooseCompany')}
              <RequiredMark />
            </FieldLabel>
            {/* One grid cell: the picker also renders a hidden input. */}
            <div className='min-w-0'>
              <RemotePicker
                id='form-request-company'
                path='companyOptions'
                mark={companyMark}
                value={company}
                onChange={(value) => {
                  setCompany(value);
                  setContact(null);
                }}
                placeholder={t('formRequests.chooseCompanyPlaceholder')}
                disabled={busy}
              />
            </div>
            <span className='flex items-center gap-2 text-sm font-medium'>
              {t('formRequests.contact')}
              <RequiredMark />
            </span>
            <ToggleGroup
              value={[create ? 'new' : 'existing']}
              aria-label={t('formRequests.contact')}
              disabled={busy}
              onValueChange={(value: string[]) => {
                if (value[0] === 'new' || value[0] === 'existing')
                  setCreate(value[0] === 'new');
              }}
              className='justify-self-start'
            >
              <ToggleGroupItem value='existing'>
                {t('mail.existingContact')}
              </ToggleGroupItem>
              <ToggleGroupItem value='new'>
                {t('mail.newContact')}
              </ToggleGroupItem>
            </ToggleGroup>
            {create ? (
              <>
                <FieldLabel htmlFor='form-request-name'>
                  {t('formRequests.contactName')}
                  <RequiredMark />
                </FieldLabel>
                <Input
                  id='form-request-name'
                  maxLength={64}
                  value={name}
                  disabled={busy}
                  onChange={(event) => setName(event.target.value)}
                />
              </>
            ) : (
              // Under the choice: the picker also renders a hidden input, which would take a cell of its own.
              <div className='min-w-0 sm:col-start-2'>
                <RemotePicker
                  id='form-request-contact'
                  aria-label={t('formRequests.contact')}
                  path='ticketOptions/contacts'
                  mark={personMark}
                  query={{ companyId: company?.id ?? '' }}
                  value={contact}
                  onChange={(value) => {
                    setContact(value as ContactChoice | null);
                    setPhone('');
                    setJobTitle('');
                  }}
                  placeholder={t('formRequests.chooseContact')}
                  disabled={!company || busy}
                />
              </div>
            )}
            {/* The contact's address, phone and job title, as claiming mail shows them: what a chosen contact has, and a
                box for what it or a new one lacks. */}
            {create || contact ? (
              <ReadOnlyField
                id='form-request-email'
                label={t('mail.email')}
                value={(!create && contact?.email) || item.email}
              >
                {otherAddress ? (
                  <p className='text-sm text-destructive'>
                    {t('mail.otherAddress', { sender: item.email })}
                  </p>
                ) : !create && contact && !contact.email ? (
                  <p className='text-sm text-muted-foreground'>
                    {t('mail.addedOnClaim')}
                  </p>
                ) : (
                  <p className='text-sm text-muted-foreground'>
                    {t('formRequests.decideHint', { email: item.email })}
                  </p>
                )}
              </ReadOnlyField>
            ) : null}
            {create || (contact && !otherAddress) ? (
              <>
                <ContactDetail
                  id='form-request-phone'
                  label={t('mail.phone')}
                  known={create ? null : (contact?.phone ?? null)}
                  value={phone}
                  onChange={setPhone}
                  disabled={busy}
                  type='tel'
                />
                <ContactDetail
                  id='form-request-job'
                  label={t('mail.jobTitle')}
                  known={create ? null : (contact?.jobTitle ?? null)}
                  value={jobTitle}
                  onChange={setJobTitle}
                  disabled={busy}
                />
              </>
            ) : null}
            {/* Only when there is one: an empty cell would still take a row. */}
            {error ? (
              <div className='sm:col-span-2'>
                <FieldError errors={[{ message: error }]} />
              </div>
            ) : null}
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
