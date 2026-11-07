import { useApiClient } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useRef, useState, type ReactElement } from 'react';
import { useOutletContext, useParams } from 'react-router';
import { FIELD_GRID } from '#components/form-grid';
import { RouteDialog } from '#components/route-dialog';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useListData } from '#hooks/use-list-data';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { MAIL_SERVER_PRESETS } from './mail-server-presets.js';
import { Choice, MailFailure, TextField } from './shared.js';
import type { MailServer, MailServerInput } from './types.js';

const FORM_ID = 'mail-server-form';
const BLANK: MailServerInput = {
  name: '',
  imapHost: '',
  imapPort: 993,
  imapSecure: true,
  smtpHost: '',
  smtpPort: 465,
  smtpSecure: true,
  sentCopyMode: 'server',
};

/**
 * `servers/new`, `servers/:serverId/edit` and, over the unsaved mailbox form, `new/server`: an IMAP/SMTP server,
 * filled in by hand or from a common service.
 */
export default function MailServerDialog(): ReactElement {
  const { t } = useTranslation();
  const { serverId } = useParams();
  const list = useListData<{ data: MailServer[] }>('supportMailServers', {
    active: Boolean(serverId),
  });
  const row = list.data?.data.find((s) => s.id === serverId);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    <RouteDialog
      title={t(serverId ? 'mail.editServer' : 'mail.addServer')}
      beforeClose={guard.beforeClose}
      footer={<Footer submitting={submitting} />}
    >
      {serverId && list.error ? (
        <LoadError error={list.error} onRetry={list.reload} />
      ) : serverId && list.loading ? (
        <FormSkeleton />
      ) : serverId && !row ? (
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
  readonly row: MailServer | undefined;
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const api = useApiClient();
  const { close } = useRouteOverlay();
  const { session } = useAuthentication();
  const { reload } = useOutletContext<{ reload: () => void }>();
  const outcome = usePendingOutcome<MailServerInput>(
    `${session?.user.id}:support:${FORM_ID}:${row?.id ?? 'new'}`,
  );
  const initial: MailServerInput = row ?? BLANK;
  const [draft, setDraft] = useState<MailServerInput>(initial);
  const [preset, setPreset] = useState('custom');
  const [error, setError] = useState<unknown>();
  const locked = outcome.submission.submitting || outcome.unknown;
  onDirtyChange(JSON.stringify(draft) !== JSON.stringify(initial));
  const update = <K extends keyof MailServerInput>(
    key: K,
    value: MailServerInput[K],
  ) => setDraft((old) => ({ ...old, [key]: value }));
  const port = (value: string) => Number(value.replace(/\D/g, '').slice(0, 5));

  function choosePreset(id: string) {
    setPreset(id);
    const found = MAIL_SERVER_PRESETS.find((p) => p.id === id);
    if (!found) return;
    const { id: _id, ...endpoints } = found;
    setDraft({ name: t(`mail.presets.${id}`), ...endpoints });
  }

  async function submit(again?: MailServerInput) {
    const json = again ?? draft;
    setError(undefined);
    onSubmittingChange(true);
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: MailServer }>({
          path: row ? `supportMailServers/${row.id}` : 'supportMailServers',
          method: row ? 'PUT' : 'POST',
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
        {row ? null : (
          <Choice
            label={t('mail.serverPreset')}
            value={preset}
            options={[
              { value: 'custom', label: t('mail.presets.custom') },
              ...MAIL_SERVER_PRESETS.map((p) => ({
                value: p.id,
                label: t(`mail.presets.${p.id}`),
              })),
            ]}
            onChange={choosePreset}
            disabled={locked}
          />
        )}
        <TextField
          label={t('mail.serverName')}
          value={draft.name}
          onChange={(v) => update('name', v)}
          required
          disabled={locked}
        />
        <TextField
          label={t('mail.imapHost')}
          value={draft.imapHost}
          onChange={(v) => update('imapHost', v)}
          required
          disabled={locked}
        />
        <TextField
          label={t('mail.imapPort')}
          value={String(draft.imapPort || '')}
          onChange={(v) => update('imapPort', port(v))}
          required
          disabled={locked}
        />
        <TextField
          label={t('mail.smtpHost')}
          value={draft.smtpHost}
          onChange={(v) => update('smtpHost', v)}
          required
          disabled={locked}
        />
        <TextField
          label={t('mail.smtpPort')}
          value={String(draft.smtpPort || '')}
          onChange={(v) => update('smtpPort', port(v))}
          required
          disabled={locked}
        />
        <SecureSwitch
          id='mail-server-imap-secure'
          label={t('mail.imapSecure')}
          checked={draft.imapSecure}
          onChange={(v) => update('imapSecure', v)}
          disabled={locked}
        />
        <SecureSwitch
          id='mail-server-smtp-secure'
          label={t('mail.smtpSecure')}
          checked={draft.smtpSecure}
          onChange={(v) => update('smtpSecure', v)}
          disabled={locked}
        />
        <Field data-wide>
          <Choice
            label={t('mail.sentCopies')}
            value={draft.sentCopyMode}
            options={[
              { value: 'server', label: t('mail.sentCopyServer') },
              { value: 'client', label: t('mail.sentCopyClient') },
            ]}
            onChange={(v) =>
              update('sentCopyMode', v as MailServerInput['sentCopyMode'])
            }
            disabled={locked}
          />
          <FieldDescription>{t('mail.sentCopiesHint')}</FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  );
}

function SecureSwitch({
  id,
  label,
  checked,
  onChange,
  disabled,
}: {
  readonly id: string;
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly disabled: boolean;
}) {
  return (
    <Field orientation='horizontal'>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
    </Field>
  );
}
