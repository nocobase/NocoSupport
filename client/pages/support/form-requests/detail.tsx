import { useApiClient, useSubmission, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router';

import { markFormSaved } from '#components/discard-guard';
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
import { Checkbox } from '#components/ui/checkbox';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useListData } from '#hooks/use-list-data';

import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { companyMark, personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import { FormSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import type { Named } from '../types.js';
import type { FormRequestDetail } from './types.js';

/** Route `/form-requests/:id`: reading one request and deciding what becomes of it. */

const CONVERT_FORM_ID = 'form-request-convert-form';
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
          item={request.data.data}
          onBusy={(busy) => {
            busyRef.current = busy;
          }}
        />
      )}
    </RouteDrawer>
  );
}

function Body({
  item,
  onBusy,
}: {
  readonly item: FormRequestDetail;
  readonly onBusy: (busy: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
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
  const [contact, setContact] = useState<Named | null>(
    item.match?.contact ?? null,
  );
  const [create, setCreate] = useState(!item.match);
  const [name, setName] = useState(item.name.slice(0, 64));
  const [error, setError] = useState<string>();
  const [ignoring, setIgnoring] = useState(false);
  const [busy, setBusy] = useState(false);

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
    action: 'convert' | 'ignore',
    json: Record<string, unknown>,
  ): Promise<void> {
    setBusy(true);
    onBusy(true);
    setError(undefined);
    try {
      const result = await submission.run(
        { action, id: item.id, json },
        (key) =>
          api.request({
            path: `formRequests/${encodeURIComponent(item.id)}/${action}`,
            method: 'POST',
            json,
            headers: { 'Idempotency-Key': key },
          }),
      );
      if (result) {
        parent.reload();
        setIgnoring(false);
        toaster.show({
          type: 'success',
          title: t(
            action === 'convert'
              ? 'formRequests.converted'
              : 'formRequests.ignored',
          ),
        });
        onBusy(false);
        // Done: the drawer closes without asking to discard what was filled in.
        markFormSaved(document.forms.namedItem(CONVERT_FORM_ID));
        void close();
      }
    } catch (failure: unknown) {
      setError(failed(failure));
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <div className='flex flex-col gap-6'>
      <dl className='grid gap-2 text-sm'>
        <div>
          <dt className='font-medium'>{t('formRequests.from')}</dt>
          <dd>{`${item.name} <${item.email}>`}</dd>
        </div>
        {item.company ? (
          <div>
            <dt className='font-medium'>{t('formRequests.company')}</dt>
            <dd>{item.company}</dd>
          </div>
        ) : null}
      </dl>
      <pre className='max-h-72 overflow-auto rounded-md border bg-muted/30 p-4 font-sans text-sm break-words whitespace-pre-wrap'>
        {item.description}
      </pre>
      {item.match ? (
        <p className='text-sm text-muted-foreground'>
          {t('formRequests.match', {
            contact: item.match.contact.name,
            company: item.match.company.name,
          })}
        </p>
      ) : null}
      {!open ? (
        <p className='flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground'>
          <span>
            {t(
              item.state === 'converted'
                ? 'formRequests.outcomeConverted'
                : 'formRequests.outcomeIgnored',
              { time: item.decidedAt ? format.dateTime(item.decidedAt) : '' },
            )}
            {item.decidedBy?.name
              ? ` · ${item.decidedBy.name}`
              : item.state === 'converted'
                ? ` · ${t('formRequests.automatic')}`
                : ''}
          </span>
          {item.ticket ? (
            <Link
              className='text-foreground hover:text-primary'
              to={`/tickets/all/${encodeURIComponent(item.ticket.id)}`}
            >
              <span className='text-muted-foreground tabular-nums'>
                #{item.ticket.number}
              </span>{' '}
              {item.ticket.title}
            </Link>
          ) : null}
        </p>
      ) : null}
      {open && canConvert.can ? (
        <form
          id={CONVERT_FORM_ID}
          className='flex flex-col gap-4'
          onSubmit={(event) => {
            event.preventDefault();
            void act(
              'convert',
              create
                ? { companyId: company?.id, name: name.trim() }
                : { contactId: contact?.id },
            );
          }}
        >
          <h2 className='font-semibold'>{t('formRequests.decide')}</h2>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor='form-request-company'>
                {t('formRequests.chooseCompany')}
              </FieldLabel>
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
            </Field>
            <label className='flex items-center gap-2 text-sm'>
              <Checkbox
                checked={create}
                disabled={busy}
                onCheckedChange={(value) => setCreate(Boolean(value))}
              />
              {t('formRequests.createContact')}
            </label>
            {create ? (
              <Field>
                <FieldLabel htmlFor='form-request-name'>
                  {t('formRequests.contactName')}
                </FieldLabel>
                <Input
                  id='form-request-name'
                  maxLength={64}
                  value={name}
                  disabled={busy}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
            ) : (
              <Field>
                <FieldLabel htmlFor='form-request-contact'>
                  {t('formRequests.contact')}
                </FieldLabel>
                <RemotePicker
                  id='form-request-contact'
                  path='ticketOptions/contacts'
                  mark={personMark}
                  query={{ companyId: company?.id ?? '' }}
                  value={contact}
                  onChange={setContact}
                  placeholder={t('formRequests.chooseContact')}
                  disabled={!company || busy}
                />
              </Field>
            )}
            <FieldDescription>
              {t('formRequests.decideHint', { email: item.email })}
            </FieldDescription>
          </FieldGroup>
          <div>
            <Button
              type='submit'
              disabled={busy || !company || (create ? !name.trim() : !contact)}
            >
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {t('formRequests.convert')}
            </Button>
          </div>
        </form>
      ) : null}
      {error ? <FieldError errors={[{ message: error }]} /> : null}
      {open && canIgnore.can ? (
        <div className='flex justify-end'>
          <Button
            variant='outline'
            disabled={busy}
            onClick={() => setIgnoring(true)}
          >
            {t('formRequests.ignore')}
          </Button>
        </div>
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
