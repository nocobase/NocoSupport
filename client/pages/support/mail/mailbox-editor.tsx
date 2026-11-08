import { useApiClient, useToaster, useSubmission } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState } from 'react';
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useOutlet,
  useOutletContext,
  useParams,
  useSearchParams,
} from 'react-router';
import { PencilIcon } from 'lucide-react';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { Button } from '#components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '#components/ui/card';
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldDescription,
} from '#components/ui/field';
import { Checkbox } from '#components/ui/checkbox';
import { Switch } from '#components/ui/switch';
import { Textarea } from '#components/ui/textarea';
import { Spinner } from '#components/ui/spinner';
import { FIELD_GRID } from '#components/form-grid';
import { useListData } from '#hooks/use-list-data';
import { useSettingsLeave } from '../../settings/hooks.js';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';
import type { Named } from '../types.js';
import { PRIORITIES } from '../values.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { Choice, MailFailure, TextField } from './shared.js';
import {
  forgetAuthorizing,
  readAuthorizing,
  rememberAuthorizing,
} from './authorizing.js';
import { ConnectForm, type ConnectRequest } from './connect-form.js';
import type { AccountOptions, Mailbox, MailServer } from './types.js';

export default function MailboxEditor() {
  const { mailboxId } = useParams();
  const { t } = useTranslation();
  const request = useListData<{ data: Mailbox[] }>('supportMailboxes');
  const row = request.data?.data.find((m) => m.id === mailboxId);
  return (
    <RouteChildPage>
      {request.error || (mailboxId && !request.loading && !row) ? (
        <LoadError
          error={request.error}
          notFound={Boolean(mailboxId && !row && !request.loading)}
          onRetry={request.reload}
        />
      ) : request.loading ? (
        <FormSkeleton />
      ) : (
        <MailboxForm
          key={mailboxId ?? 'new'}
          initial={
            row ?? {
              id: '',
              serviceUserId: '',
              accountId: '',
              identityId: '',
              address: '',
              displayName: '',
              // A new mailbox is meant to work once saved; whoever wants it later turns it off.
              enabled: true,
              serviceId: null,
              priority: 'normal',
              tagIds: [],
              acknowledge: true,
              // In the administrator's language; whatever language it is changed to is what customers get.
              ack: t('mail.defaultAck', { number: '{{number}}' }),
              syncError: null,
            }
          }
        />
      )}
    </RouteChildPage>
  );
}
function MailboxForm({ initial }: { initial: Mailbox }) {
  const { t } = useTranslation();
  const api = useApiClient();
  const navigate = useNavigate();
  const location = useLocation();
  const toaster = useToaster();
  const parent = useOutletContext<{ reload(): void }>();
  // Back from the provider's sign-in page (`mail.oauthReturnUrl`): the result in the address, the service account the
  // sign-in went through in this tab's storage.
  const [params, setParams] = useSearchParams();
  const [returned, setReturned] = useState(() => {
    const result = params.get('mailAuthorization');
    if (initial.id || (result !== 'success' && result !== 'failure'))
      return null;
    return { result, authorizing: readAuthorizing() };
  });
  const [draft, setDraft] = useState(() =>
    returned?.authorizing
      ? { ...initial, serviceUserId: returned.authorizing.serviceUserId }
      : initial,
  );
  // Why a sign-in did not connect a mailbox, shown over the connect form.
  const [authorization, setAuthorization] = useState<
    'failed' | 'notFound' | null
  >(null);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const connect = useCan({
    resource: { type: 'settings', id: 'support.mailboxes' },
    action: 'connect',
  });
  const action = useSubmission();
  const outcome = usePendingOutcome<Mailbox>(
    `support-mailbox:${initial.id || 'new'}`,
  );
  const locked = busy || outcome.submission.submitting || outcome.unknown;
  // The mail server dialog opens over this form, which stays mounted with its draft: that is not leaving.
  const dialogOpen = useOutlet() !== null;
  const leave = useSettingsLeave(
    !dialogOpen && JSON.stringify(initial) !== JSON.stringify(draft),
    busy || outcome.submission.submitting,
  );
  const accounts = useListData<{ data: AccountOptions }>(
    draft.serviceUserId
      ? `supportMailboxes/accounts?serviceUserId=${encodeURIComponent(draft.serviceUserId)}`
      : 'supportMailboxes/accounts',
    { active: connect.can },
  );
  const servers = useListData<{ data: MailServer[] }>('supportMailServers', {
    active: connect.can,
  });
  // The account just connected, chosen once the list that holds it has reloaded.
  const [connected, setConnected] = useState<string>();
  const pick = (id: string) => {
    const account = accounts.data?.data.accounts.find((a) => a.id === id);
    const identity = accounts.data?.data.identities.find(
      (i) =>
        i.accountId === id &&
        i.canSend &&
        i.address.toLowerCase() === account?.address.toLowerCase(),
    );
    setDraft((old) => ({
      ...old,
      accountId: id,
      identityId: identity?.id ?? '',
    }));
  };
  // Back from signing in: the account it connected is chosen once the service account's accounts are read, as one just
  // connected by password is; a failed sign-in says so and keeps the service account for the next try.
  if (returned && (returned.result === 'failure' || accounts.data)) {
    const { result, authorizing } = returned;
    const account =
      result === 'success' && authorizing
        ? accounts.data?.data.accounts.find(
            (a) =>
              a.provider.name === authorizing.provider &&
              (!authorizing.address ||
                a.address.toLowerCase() === authorizing.address.toLowerCase()),
          )
        : undefined;
    setReturned(null);
    setAuthorization(
      result === 'failure' ? 'failed' : account ? null : 'notFound',
    );
    if (account) {
      forgetAuthorizing();
      setConnected(account.id);
    }
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        next.delete('mailAuthorization');
        return next;
      },
      { replace: true },
    );
  }
  // Adjusted while rendering, as React advises for state that follows loaded data.
  if (
    connected &&
    accounts.data?.data.accounts.some((a) => a.id === connected)
  ) {
    setConnected(undefined);
    pick(connected);
  }
  const connectedAddress =
    accounts.data?.data.accounts.find((a) => a.id === draft.accountId)
      ?.address ?? '';
  // A new mailbox connects first; what it is called and how it makes tickets comes after.
  const connecting = !initial.id && !draft.accountId;
  const accountServer = (() => {
    const account = accounts.data?.data.accounts.find(
      (a) => a.id === initial.accountId,
    );
    return servers.data?.data.find((s) => s.key === account?.provider.name);
  })();
  const defaults = useListData<{ data: { services: Named[]; tags: Named[] } }>(
    'supportMailboxes/defaults',
  );
  const update = <K extends keyof Mailbox>(key: K, value: Mailbox[K]) =>
    setDraft((old) => ({ ...old, [key]: value }));
  async function save(again?: Mailbox) {
    setError(undefined);
    setBusy(true);
    try {
      const input = again ?? draft;
      const result = await outcome.run(input, (key) =>
        api.request<{ data: Mailbox }>({
          path: initial.id
            ? `supportMailboxes/${initial.id}`
            : 'supportMailboxes',
          method: initial.id ? 'PUT' : 'POST',
          json: input,
          headers: { 'Idempotency-Key': key },
        }),
      );
      if (!result) return;
      toaster.show({ type: 'success', title: t('mail.saved') });
      parent.reload();
      leave.allow();
      void navigate('..');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  /** The dedicated account a new mailbox connects under, made on its first connection and kept for a retry. */
  async function serviceUserFor(
    name: string,
    address?: string,
  ): Promise<string | undefined> {
    if (draft.serviceUserId) return draft.serviceUserId;
    const json = { name, address };
    const result = await action.run(json, (key) =>
      api.request<{ data: Named }>({
        path: 'supportMailboxes/serviceUsers',
        method: 'POST',
        json,
        headers: { 'Idempotency-Key': key },
      }),
    );
    if (!result) return undefined;
    setDraft((old) => ({ ...old, serviceUserId: result.data.id }));
    return result.data.id;
  }
  async function connectMailbox(request: ConnectRequest) {
    setBusy(true);
    setError(undefined);
    try {
      const serviceUserId = await serviceUserFor(
        request.address,
        request.address,
      );
      if (!serviceUserId) return;
      const input = {
        serviceUserId,
        displayName: draft.displayName || undefined,
        ...request,
        username: request.username || undefined,
      };
      const result = await action.run(input, (key) =>
        api.request<{ data: { id: string } }>({
          path: 'supportMailboxes/connect',
          method: 'POST',
          json: input,
          headers: { 'Idempotency-Key': key },
        }),
      );
      if (result) setConnected(result.data.id);
      accounts.reload();
      servers.reload();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  async function authorize(
    provider: { type: string; name: string },
    address: string,
  ) {
    setBusy(true);
    setError(undefined);
    setAuthorization(null);
    try {
      // Named after the address, as a mailbox connected by password is; one already holding it is reused.
      const serviceUserId = await serviceUserFor(
        address || draft.displayName || t('mail.serviceName'),
        address || undefined,
      );
      if (!serviceUserId) return;
      const input = {
        serviceUserId,
        provider: { type: provider.type, name: provider.name },
      };
      const result = await action.run(input, (key) =>
        api.request<{ data: { authorizationUrl?: string } }>({
          path: 'supportMailboxes/authorize',
          method: 'POST',
          json: input,
          headers: { 'Idempotency-Key': key },
        }),
      );
      if (result?.data.authorizationUrl) {
        rememberAuthorizing({
          serviceUserId,
          address,
          provider: provider.name,
        });
        window.location.assign(result.data.authorizationUrl);
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <PageContainer>
      <PageHeader
        title={t(initial.id ? 'mail.editMailbox' : 'mail.addMailbox')}
        description={t('mail.activationHint')}
        // Before the mailbox is connected there is nothing to save: Cancel sits beside Connect in its card instead.
        actions={
          connecting ? null : (
            <>
              <Button
                variant='outline'
                disabled={busy}
                onClick={() => void navigate('..')}
              >
                {t('actions.cancel')}
              </Button>
              <Button
                type='submit'
                form='mailbox-form'
                disabled={busy || !draft.accountId || !draft.identityId}
              >
                {busy ? <Spinner data-icon='inline-start' /> : null}
                {t('actions.save')}
              </Button>
            </>
          )
        }
      />
      <MailFailure error={error} />
      {/* Kept mounted while the accounts reload, which they do as soon as connecting makes the service account:
          remounting would empty what was typed while the connection is still being tried. */}
      {connect.can && connecting ? (
        <Card className='max-w-4xl'>
          <CardHeader>
            <CardTitle>{t('mail.connect')}</CardTitle>
            <CardDescription>{t('mail.connectHint')}</CardDescription>
          </CardHeader>
          <CardContent className='flex flex-col gap-4'>
            {authorization ? (
              <p role='alert' className='text-sm text-destructive'>
                {t(
                  authorization === 'failed'
                    ? 'mail.authorizeFailed'
                    : 'mail.authorizeNotFound',
                )}
              </p>
            ) : null}
            <ConnectForm
              providers={accounts.data?.data.providers ?? []}
              busy={busy}
              onConnect={(request) => void connectMailbox(request)}
              onAuthorize={(provider, address) =>
                void authorize(provider, address)
              }
              onCancel={() => void navigate('..')}
            />
          </CardContent>
        </Card>
      ) : null}
      <form
        hidden={connecting}
        id='mailbox-form'
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className='flex max-w-4xl flex-col gap-6'
      >
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void save(input)}
          check={async () => {
            parent.reload();
            return 'unclear';
          }}
          onReleased={() => undefined}
        />
        <Card>
          <CardHeader>
            <CardTitle>{t('mail.sender')}</CardTitle>
            <CardDescription>{t('mail.senderHint')}</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup className={FIELD_GRID}>
              <TextField
                label={t('mail.displayName')}
                value={draft.displayName}
                onChange={(v) => update('displayName', v)}
                required
                disabled={locked}
              />
              <Field>
                <FieldLabel>{t('mail.address')}</FieldLabel>
                <div className='flex items-center gap-3'>
                  <p>{initial.address || connectedAddress}</p>
                  {initial.id ? null : (
                    <Button
                      type='button'
                      variant='link'
                      className='h-auto p-0'
                      disabled={locked}
                      onClick={() =>
                        setDraft((old) => ({
                          ...old,
                          accountId: '',
                          identityId: '',
                        }))
                      }
                    >
                      {t('mail.changeMailbox')}
                    </Button>
                  )}
                </div>
              </Field>
              <Field orientation='horizontal'>
                <Switch
                  id='mail-enabled'
                  checked={draft.enabled}
                  disabled={locked}
                  onCheckedChange={(v) => update('enabled', v)}
                />
                <FieldLabel htmlFor='mail-enabled'>
                  {t('mail.enabled')}
                </FieldLabel>
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('mail.defaults')}</CardTitle>
            <CardDescription>{t('mail.defaultsHint')}</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup className={FIELD_GRID}>
              {defaults.error ? (
                <LoadError error={defaults.error} onRetry={defaults.reload} />
              ) : null}
              <Choice
                label={t('mail.service')}
                value={draft.serviceId || '__none__'}
                options={[
                  { value: '__none__', label: t('mail.companyService') },
                  ...(defaults.data?.data.services ?? []).map((s) => ({
                    value: s.id,
                    label: s.name,
                  })),
                ]}
                onChange={(v) =>
                  update('serviceId', v === '__none__' ? null : v)
                }
                disabled={locked}
              />
              <Choice
                label={t('mail.priority')}
                value={draft.priority}
                options={PRIORITIES.map((p) => ({
                  value: p,
                  label: t(`services.priority.${p}`),
                }))}
                onChange={(v) => update('priority', v as Mailbox['priority'])}
                disabled={locked}
              />
              <Field data-wide>
                <FieldLabel>{t('mail.tags')}</FieldLabel>
                <div className='flex flex-wrap gap-4'>
                  {defaults.data?.data.tags.map((tag) => (
                    <label
                      key={tag.id}
                      className='flex items-center gap-2 text-sm'
                    >
                      <Checkbox
                        checked={draft.tagIds.includes(tag.id)}
                        disabled={locked}
                        onCheckedChange={(v) =>
                          update(
                            'tagIds',
                            v
                              ? [...draft.tagIds, tag.id]
                              : draft.tagIds.filter((id) => id !== tag.id),
                          )
                        }
                      />
                      {tag.name}
                    </label>
                  ))}
                </div>
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('mail.acknowledge')}</CardTitle>
            <CardDescription>{t('mail.ackHint')}</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field orientation='horizontal'>
                <Switch
                  id='mail-ack'
                  checked={draft.acknowledge}
                  disabled={locked}
                  onCheckedChange={(v) => update('acknowledge', v)}
                />
                <FieldLabel htmlFor='mail-ack'>{t('mail.sendAck')}</FieldLabel>
              </Field>
              <Field>
                <FieldLabel htmlFor='mail-ack-text'>
                  {t('mail.ackContent')}
                </FieldLabel>
                <Textarea
                  id='mail-ack-text'
                  rows={3}
                  required
                  maxLength={10000}
                  value={draft.ack}
                  disabled={locked}
                  onChange={(e) => update('ack', e.target.value)}
                />
                <FieldDescription>
                  {t('mail.numberHint', { number: '{{number}}' })}
                </FieldDescription>
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
      </form>
      {connect.can && initial.id && accountServer ? (
        <Card className='mt-6 max-w-4xl'>
          <CardHeader>
            <CardTitle>{t('mail.server')}</CardTitle>
            <CardDescription>{t('mail.serverHint')}</CardDescription>
            <CardAction>
              <Button
                variant='outline'
                render={
                  <Link
                    to={{
                      pathname: `server/${accountServer.id}`,
                      search: location.search,
                    }}
                  />
                }
                nativeButton={false}
                onClick={leave.allow}
              >
                <PencilIcon data-icon='inline-start' />
                {t('mail.editServer')}
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className='text-sm'>
            <p className='font-medium'>{accountServer.name}</p>
            <p className='text-muted-foreground'>
              IMAP {accountServer.imapHost}:{accountServer.imapPort} · SMTP{' '}
              {accountServer.smtpHost}:{accountServer.smtpPort}
            </p>
          </CardContent>
        </Card>
      ) : null}
      {leave.dialog}
      <Outlet context={{ reload: servers.reload }} />
    </PageContainer>
  );
}
