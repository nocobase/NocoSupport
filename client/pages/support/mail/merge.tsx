import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useRef, useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router';
import { FeedbackForm } from '#components/feedback-form';
import { RouteDialog } from '#components/route-dialog';
import { useRouteOverlay } from '#components/use-route-overlay';
import { Button } from '#components/ui/button';
import { Field, FieldLabel } from '#components/ui/field';
import { RemotePicker } from '../remote-picker.js';
import type { Named } from '../types.js';
import type { TicketPageOutletContext } from '../tickets/types.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { MailFailure } from './shared.js';
import { FormFailure } from '../form-failure.js';
import { RequiredMark } from '../required-mark.js';

const MERGE_FORM_ID = 'mail-merge-form';
export default function MergeTicketPage() {
  const { t } = useTranslation();
  const busyRef = useRef(false);
  return (
    <RouteDialog
      title={t('mail.merge')}
      // Under the title, as a dialog's description, not the form's first line, which stood apart from the title.
      description={t('mail.mergeHint')}
      className='sm:max-w-lg'
      beforeClose={() => !busyRef.current}
    >
      <MergeForm
        onBusy={(v) => {
          busyRef.current = v;
        }}
      />
    </RouteDialog>
  );
}
function MergeForm({ onBusy }: { onBusy: (v: boolean) => void }) {
  const { t } = useTranslation();
  const context = useOutletContext<TicketPageOutletContext>();
  const { ticket } = context;
  const reload = () => context.reload();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const navigate = useNavigate();
  const location = useLocation();
  const permission = useCan({
    resource: { type: 'resource', id: 'support.mailOperations' },
    action: 'merge',
  });
  const [target, setTarget] = useState<Named | null>(null);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  // Merged: nothing is unsaved any more, whichever way the dialog then closes.
  const mergedRef = useRef(false);
  const outcome = usePendingOutcome<{ targetId: string }>(
    `merge-ticket:${ticket.id}`,
  );
  async function submit(again?: { targetId: string }) {
    if (!target && !again) return;
    setBusy(true);
    onBusy(true);
    setError(undefined);
    try {
      const input = again ?? { targetId: target!.id };
      const result = await outcome.run(input, (key) =>
        api.request({
          path: `tickets/${ticket.id}/merge`,
          method: 'POST',
          json: input,
          headers: { 'Idempotency-Key': key },
        }),
      );
      if (result) {
        reload();
        toaster.show({ type: 'success', title: t('mail.merged') });
        onBusy(false);
        // Merged: the dialog closes without asking to discard the choice. By navigating: `close()` does nothing while
        // the form's save runs.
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
  return (
    <FeedbackForm
      id={MERGE_FORM_ID}
      className='flex flex-col gap-4'
      values={() => ({
        targetId: mergedRef.current ? null : (target?.id ?? null),
      })}
      savedValues={{ targetId: null }}
      onSubmit={async () => {
        await submit();
      }}
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void submit(input)}
        check={async (original) => {
          const { data } = await api.request<{
            data: { mergedIntoId?: string | null };
          }>({ path: `tickets/${ticket.id}` });
          reload();
          if (!data.mergedIntoId) return 'notFound';
          return data.mergedIntoId === original?.input.targetId
            ? 'found'
            : 'unclear';
        }}
        onReleased={(result) => {
          if (result !== 'committed') return;
          mergedRef.current = true;
          void navigate(
            { pathname: '..', search: location.search },
            { replace: true },
          );
        }}
      />
      {error ? (
        <FormFailure>
          <MailFailure error={error} />
        </FormFailure>
      ) : null}
      <Field>
        <FieldLabel htmlFor='mail-merge-target'>
          {t('mail.target')}
          <RequiredMark />
        </FieldLabel>
        <RemotePicker
          id='mail-merge-target'
          path='tickets'
          query={{
            companyId: ticket.company?.id ?? '',
            contactId: ticket.contact?.id ?? '',
            includeDone: 'true',
            pageSize: '50',
          }}
          value={target}
          onChange={setTarget}
          placeholder={t('mail.chooseTarget')}
          toOption={(row: { id: string; number: number; title: string }) => ({
            id: row.id,
            name: `#${row.number} ${row.title}`,
          })}
          disabled={
            busy || outcome.unknown || !permission.can || !ticket.can.handle
          }
        />
      </Field>
      <div className='flex justify-end gap-2'>
        <Button
          type='button'
          variant='outline'
          disabled={busy}
          onClick={() => void close()}
        >
          {t('actions.cancel')}
        </Button>
        <Button
          type='submit'
          disabled={
            !target ||
            target.id === ticket.id ||
            busy ||
            !permission.can ||
            !ticket.can.handle
          }
        >
          {t('mail.merge')}
        </Button>
      </div>
    </FeedbackForm>
  );
}
