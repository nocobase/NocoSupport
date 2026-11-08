import { useApiClient } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useRef, useState, type ReactElement } from 'react';
import { useOutletContext, useParams } from 'react-router';
import { FIELD_GRID } from '#components/form-grid';
import { RouteDialog } from '#components/route-dialog';
import { Button } from '#components/ui/button';
import { Field, FieldDescription, FieldGroup } from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useListData } from '#hooks/use-list-data';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { ServerFields } from './server-fields.js';
import { MailFailure, TextField } from './shared.js';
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
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    <RouteDialog
      title={t('mail.editServer')}
      beforeClose={guard.beforeClose}
      footer={<Footer submitting={submitting} />}
    >
      {list.error ? (
        <LoadError error={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <FormSkeleton />
      ) : !row ? (
        <LoadError error={undefined} notFound onRetry={list.reload} />
      ) : (
        <ServerForm
          row={row}
          onSubmittingChange={(value) => {
            submittingRef.current = value;
            setSubmitting(value);
          }}
          onDirtyChange={(dirty) => {
            dirtyRef.current = dirty;
          }}
        />
      )}
      <DiscardDialog
        {...guard.dialog}
        title={t('supportEdit.discardTitle')}
        description={t('supportEdit.discardDescription')}
      />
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
  onDirtyChange,
}: {
  readonly row: MailServer;
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const api = useApiClient();
  const { close } = useRouteOverlay();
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
  const locked = outcome.submission.submitting || outcome.unknown;
  onDirtyChange(JSON.stringify(draft) !== JSON.stringify(initial));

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
      onDirtyChange(false);
      onSubmittingChange(false);
      reload();
      void close();
    } catch (failure) {
      setError(failure);
    } finally {
      onSubmittingChange(false);
    }
  }

  return (
    <form
      id={FORM_ID}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <MailFailure error={error} />
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void submit(input)}
        check={async () => {
          reload();
          return 'unclear';
        }}
        onReleased={(result) => {
          if (result === 'committed') void close();
        }}
      />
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
    </form>
  );
}
