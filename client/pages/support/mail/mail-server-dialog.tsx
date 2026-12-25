import { useApiClient } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useRef, useState, type ReactElement } from 'react';
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';
import { FeedbackForm } from '#components/feedback-form';
import { FIELD_GRID } from '#components/form-grid';
import { RouteDialog } from '#components/route-dialog';
import { Button } from '#components/ui/button';
import { Field, FieldDescription, FieldGroup } from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useListData } from '#hooks/use-list-data';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { ServerFields } from './server-fields.js';
import { MailFailure, TextField } from './shared.js';
import { emptyRequired, MissingRequiredContext } from './required-fields.js';
import type { MailServer, MailServerInput } from './types.js';

const FORM_ID = 'mail-server-form';

/**
 * `:mailboxId/edit/server/:serverId`, over the mailbox form: the server a mailbox connects through. A change applies
 * to every mailbox connected through it.
 */
export default function MailServerDialog(): ReactElement {
  const { t } = useTranslation();
  const { serverId } = useParams();
  const list = useListData<{ data: MailServer[] }>('supportMailServers');
  const row = list.data?.data.find((s) => s.id === serverId);
  const [submitting, setSubmitting] = useState(false);
  return (
    // Leaving with changes asks first, by every way out: the dialog's own question, from the form's values.
    <RouteDialog
      title={t('mail.editServer')}
      footer={<Footer submitting={submitting} />}
    >
      {list.error ? (
        <LoadError error={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <FormSkeleton />
      ) : !row ? (
        <LoadError error={undefined} notFound onRetry={list.reload} />
      ) : (
        <ServerForm row={row} onSubmittingChange={setSubmitting} />
      )}
    </RouteDialog>
  );
}

function Footer({ submitting }: { readonly submitting: boolean }) {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
  return (
    <>
      <Button
        type='button'
        variant='outline'
        disabled={submitting}
        onClick={() => void close()}
      >
        {t('actions.cancel')}
      </Button>
      <Button type='submit' form={FORM_ID} disabled={submitting}>
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {submitting ? t('actions.saving') : t('actions.save')}
      </Button>
    </>
  );
}

function ServerForm({
  row,
  onSubmittingChange,
}: {
  readonly row: MailServer;
  readonly onSubmittingChange: (submitting: boolean) => void;
}) {
  const { t } = useTranslation();
  const api = useApiClient();
  const { close } = useRouteOverlay();
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useAuthentication();
  const { reload } = useOutletContext<{ reload: () => void }>();
  const outcome = usePendingOutcome<MailServerInput>(
    `${session?.user.id}:support:${FORM_ID}:${row.id}`,
  );
  const initial: MailServerInput = {
    name: row.name,
    imapHost: row.imapHost,
    imapPort: row.imapPort,
    imapSecure: Boolean(row.imapSecure),
    smtpHost: row.smtpHost,
    smtpPort: row.smtpPort,
    smtpSecure: Boolean(row.smtpSecure),
    sentCopyMode: row.sentCopyMode,
  };
  const [draft, setDraft] = useState<MailServerInput>(initial);
  const [error, setError] = useState<unknown>();
  // Submitted with a required field empty: each one says so under itself.
  const [missing, setMissing] = useState(false);
  const locked = outcome.submission.submitting || outcome.unknown;
  // Saved: nothing is unsaved any more, whichever way the dialog then closes.
  const savedRef = useRef(false);

  async function submit(again?: MailServerInput) {
    const json = again ?? draft;
    setError(undefined);
    onSubmittingChange(true);
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: MailServer }>({
          path: `supportMailServers/${row.id}`,
          method: 'PUT',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (!result) return;
      savedRef.current = true;
      onSubmittingChange(false);
      reload();
      // The save's own way out: `close()` does nothing while the form's save runs, so the save leaves by navigating.
      await navigate(
        { pathname: '..', search: location.search },
        { replace: true },
      );
    } catch (failure) {
      setError(failure);
    } finally {
      onSubmittingChange(false);
    }
  }

  return (
    <FeedbackForm
      id={FORM_ID}
      values={() => (savedRef.current ? initial : draft)}
      savedValues={initial}
      onSubmit={async (event) => {
        const empty = emptyRequired(event.currentTarget);
        if (empty.length) {
          // Each says so under itself; the first takes the focus, as the browser's own check did.
          setMissing(true);
          empty[0]?.focus();
          return;
        }
        await submit();
      }}
    >
      <MailFailure error={error} />
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void submit(input)}
        check={async (original) => {
          reload();
          if (!original) return 'unclear';
          const { data } = await api.request<{ data: MailServer[] }>({
            path: 'supportMailServers',
          });
          const saved = data.find((server) => server.id === row.id);
          if (!saved) return 'unclear';
          const { input } = original;
          return (Object.keys(input) as (keyof MailServerInput)[]).every(
            // Some databases hand a switch back as 0 or 1.
            (key) =>
              typeof input[key] === 'boolean'
                ? Boolean(saved[key]) === input[key]
                : saved[key] === input[key],
          )
            ? 'found'
            : 'notFound';
        }}
        onReleased={(result) => {
          if (result !== 'committed') return;
          savedRef.current = true;
          void close();
        }}
      />
      <MissingRequiredContext.Provider value={missing}>
        <FieldGroup className={FIELD_GRID}>
          <Field data-wide>
            <TextField
              label={t('mail.serverName')}
              value={draft.name}
              onChange={(v) => setDraft((old) => ({ ...old, name: v }))}
              required
              disabled={locked}
            />
            <FieldDescription>{t('mail.serverHint')}</FieldDescription>
          </Field>
          <ServerFields value={draft} onChange={setDraft} disabled={locked} />
        </FieldGroup>
      </MissingRequiredContext.Provider>
    </FeedbackForm>
  );
}
