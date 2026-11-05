import { useMailReason } from './use-mail-reason.js';
import { useApiClient, useSubmission, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { htmlToPlainText } from '@nocobase/app-plugin-mail/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useRef, useState } from 'react';
import { useOutletContext, useParams } from 'react-router';
import { RouteDrawer } from '#components/route-drawer';
import { useRouteOverlay } from '#components/use-route-overlay';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import { Field, FieldGroup, FieldLabel } from '#components/ui/field';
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
import { useListData } from '#hooks/use-list-data';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';
import { RemotePicker } from '../remote-picker.js';
import type { Named } from '../types.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { TextField, MailFailure } from './shared.js';
import type { PendingDetail } from './types.js';
export default function PendingMailDetail() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const busyRef = useRef(false);
  const request = useListData<{ data: PendingDetail }>(
    `pendingMail/${encodeURIComponent(id)}`,
  );
  return (
    <RouteDrawer
      title={request.data?.data.snapshot.message.subject || t('mail.noSubject')}
      className='sm:max-w-2xl'
      beforeClose={() => !busyRef.current}
    >
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : request.loading || !request.data ? (
        <FormSkeleton />
      ) : (
        <PendingBody
          item={request.data.data}
          onBusy={(v) => {
            busyRef.current = v;
          }}
        />
      )}
    </RouteDrawer>
  );
}
function PendingBody({
  item,
  onBusy,
}: {
  item: PendingDetail;
  onBusy: (v: boolean) => void;
}) {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const mailReason = useMailReason();
  const parent = useOutletContext<{ reload(): void }>();
  const canClaim = useCan({
    resource: { type: 'settings', id: 'support.pendingMail' },
    action: 'claim',
  });
  const canIgnore = useCan({
    resource: { type: 'settings', id: 'support.pendingMail' },
    action: 'ignore',
  });
  const [company, setCompany] = useState<Named | null>(null);
  const [contact, setContact] = useState<Named | null>(null);
  const [create, setCreate] = useState(false);
  const [name, setName] = useState(item.snapshot.message.from?.name ?? '');
  const [error, setError] = useState<unknown>();
  const [ignoring, setIgnoring] = useState(false);
  const [busy, setBusy] = useState(false);
  const submission = useSubmission();
  const outcome = usePendingOutcome<{
    contactId?: string;
    companyId?: string;
    name?: string;
  }>(`claim-mail:${item.id}`);
  async function claim(again?: {
    contactId?: string;
    companyId?: string;
    name?: string;
  }) {
    setBusy(true);
    onBusy(true);
    setError(undefined);
    try {
      const input =
        again ??
        (create
          ? { companyId: company!.id, name }
          : { contactId: contact!.id });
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
        toaster.show({ type: 'success', title: t('mail.claimed') });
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
  async function action(kind: 'ignore' | 'retry') {
    setBusy(true);
    onBusy(true);
    setError(undefined);
    try {
      const result = await submission.run({ kind, id: item.id }, (key) =>
        api.request({
          path: `pendingMail/${item.id}/${kind}`,
          method: 'POST',
          json: {},
          headers: { 'Idempotency-Key': key },
        }),
      );
      if (result) {
        parent.reload();
        setIgnoring(false);
        toaster.show({
          type: 'success',
          title: t(kind === 'ignore' ? 'mail.ignored' : 'mail.retried'),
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
  return (
    <div className='flex flex-col gap-6'>
      <dl className='grid gap-2 text-sm'>
        <div>
          <dt className='font-medium'>{t('mail.from')}</dt>
          <dd>{message.from?.address ?? t('mail.noSender')}</dd>
        </div>
        <div>
          <dt className='font-medium'>{t('mail.reason')}</dt>
          <dd>{mailReason(item.reason)}</dd>
        </div>
      </dl>
      <pre className='max-h-72 overflow-auto rounded-md border bg-muted/30 p-4 font-sans text-sm whitespace-pre-wrap break-words'>
        {message.text ||
          (message.html ? htmlToPlainText(message.html) : message.preview) ||
          t('mail.noBody')}
      </pre>
      {message.attachments.length ? (
        <p className='text-sm text-muted-foreground'>
          {t('mail.attachmentsHint', { count: message.attachments.length })}
        </p>
      ) : null}
      {canClaim.can ? (
        <form
          className='flex flex-col gap-4'
          onSubmit={(e) => {
            e.preventDefault();
            void claim();
          }}
        >
          <UnknownOutcome
            outcome={outcome}
            onResend={(input) => void claim(input)}
            check={async () => {
              parent.reload();
              return 'unclear';
            }}
            onReleased={() => undefined}
          />
          <h2 className='font-semibold'>{t('mail.claim')}</h2>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor='mail-company'>
                {t('mail.company')}
              </FieldLabel>
              <RemotePicker
                id='mail-company'
                path='companyOptions'
                value={company}
                onChange={(v) => {
                  setCompany(v);
                  setContact(null);
                }}
                placeholder={t('mail.chooseCompany')}
                disabled={busy || outcome.unknown}
              />
            </Field>
            <label className='flex items-center gap-2 text-sm'>
              <Checkbox
                checked={create}
                disabled={busy || outcome.unknown}
                onCheckedChange={(v) => setCreate(Boolean(v))}
              />
              {t('mail.createContact')}
            </label>
            {create ? (
              <TextField
                label={t('mail.contactName')}
                value={name}
                onChange={setName}
                required
                disabled={busy || outcome.unknown}
              />
            ) : (
              <Field>
                <FieldLabel htmlFor='mail-contact'>
                  {t('mail.contact')}
                </FieldLabel>
                <RemotePicker
                  id='mail-contact'
                  path='ticketOptions/contacts'
                  query={{ companyId: company?.id ?? '' }}
                  value={contact}
                  onChange={setContact}
                  placeholder={t('mail.chooseContact')}
                  disabled={!company || busy || outcome.unknown}
                />
              </Field>
            )}
          </FieldGroup>
          <Button
            type='submit'
            disabled={busy || !company || (create ? !name.trim() : !contact)}
          >
            {busy ? <Spinner data-icon='inline-start' /> : null}
            {t('mail.claim')}
          </Button>
        </form>
      ) : null}
      <MailFailure error={error} />
      <div className='flex flex-wrap justify-end gap-2'>
        {canClaim.can && item.state === 'retry' ? (
          <Button
            variant='outline'
            disabled={busy}
            onClick={() => void action('retry')}
          >
            {t('mail.retryProcessing')}
          </Button>
        ) : null}
        {canIgnore.can ? (
          <Button
            variant='outline'
            disabled={busy}
            onClick={() => setIgnoring(true)}
          >
            {t('mail.ignore')}
          </Button>
        ) : null}
      </div>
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
    </div>
  );
}
