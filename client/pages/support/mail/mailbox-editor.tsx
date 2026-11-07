import { useApiClient, useToaster, useSubmission } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { MailAccountConnector } from '@nocobase/app-plugin-mail/client/components';
import type { MailProviderView } from '@nocobase/app-plugin-mail/client';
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
} from 'react-router';
import { PlusIcon } from 'lucide-react';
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
import { RemotePicker } from '../remote-picker.js';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';
import type { Named } from '../types.js';
import { PRIORITIES } from '../values.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { Choice, MailFailure, TextField } from './shared.js';
import type { AccountOptions, Mailbox } from './types.js';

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
              enabled: false,
              serviceId: null,
              priority: 'normal',
              tagIds: [],
              acknowledge: true,
              ackEn: t('mail.defaultAckEn', { number: '{{number}}' }),
              ackZh: t('mail.defaultAckZh', { number: '{{number}}' }),
              locale: 'en-US',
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
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [serviceUser, setServiceUser] = useState<Named | null>(
    initial.serviceUserId
      ? { id: initial.serviceUserId, name: initial.displayName }
      : null,
  );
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
    `supportMailboxes/accounts?serviceUserId=${encodeURIComponent(draft.serviceUserId)}`,
    { active: Boolean(draft.serviceUserId && connect.can) },
  );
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
  async function createServiceUser() {
    setBusy(true);
    setError(undefined);
    try {
      const result = await action.run(
        { name: draft.displayName || t('mail.serviceName') },
        (key) =>
          api.request<{ data: Named }>({
            path: 'supportMailboxes/serviceUsers',
            method: 'POST',
            json: { name: draft.displayName || t('mail.serviceName') },
            headers: { 'Idempotency-Key': key },
          }),
      );
      if (result) {
        setServiceUser(result.data);
        setDraft((old) => ({
          ...old,
          serviceUserId: result.data.id,
          accountId: '',
          identityId: '',
        }));
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  async function connectProvider(
    provider: MailProviderView,
    credentials?: {
      address: string;
      username: string;
      password: string;
      displayName?: string;
    },
  ) {
    setBusy(true);
    setError(undefined);
    try {
      const input = {
        serviceUserId: draft.serviceUserId,
        provider: { type: provider.type, name: provider.name },
        ...credentials,
      };
      const result = await action.run(input, (key) =>
        api.request<{ data: { authorizationUrl?: string } }>({
          path: credentials
            ? 'supportMailboxes/connect'
            : 'supportMailboxes/authorize',
          method: 'POST',
          json: input,
          headers: { 'Idempotency-Key': key },
        }),
      );
      if (result?.data.authorizationUrl)
        window.location.assign(result.data.authorizationUrl);
      accounts.reload();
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
        actions={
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
        }
      />
      <MailFailure error={error} />
      <form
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
              {connect.can && !initial.id ? (
                <Field>
                  <FieldLabel htmlFor='mail-service-user'>
                    {t('mail.serviceUser')}
                  </FieldLabel>
                  <RemotePicker
                    id='mail-service-user'
                    path='supportMailboxes/serviceUsers'
                    value={serviceUser}
                    onChange={(v) => {
                      setServiceUser(v);
                      setDraft((old) => ({
                        ...old,
                        serviceUserId: v?.id ?? '',
                        accountId: '',
                        identityId: '',
                      }));
                    }}
                    placeholder={t('mail.chooseServiceUser')}
                    disabled={locked}
                  />
                  <Button
                    type='button'
                    variant='outline'
                    disabled={locked}
                    onClick={() => void createServiceUser()}
                  >
                    {t('mail.createServiceUser')}
                  </Button>
                </Field>
              ) : null}
              {accounts.error && connect.can ? (
                <LoadError error={accounts.error} onRetry={accounts.reload} />
              ) : null}
              {connect.can && !initial.id ? (
                <Choice
                  label={t('mail.account')}
                  value={draft.accountId || '__none__'}
                  options={[
                    { value: '__none__', label: t('mail.chooseAccount') },
                    ...(accounts.data?.data.accounts ?? []).map((a) => ({
                      value: a.id,
                      label: a.address,
                    })),
                  ]}
                  onChange={(id) => {
                    const identity = accounts.data?.data.identities.find(
                      (i) =>
                        i.accountId === id &&
                        i.canSend &&
                        i.address.toLowerCase() ===
                          accounts.data?.data.accounts
                            .find((a) => a.id === id)
                            ?.address.toLowerCase(),
                    );
                    setDraft((old) => ({
                      ...old,
                      accountId: id === '__none__' ? '' : id,
                      identityId: identity?.id ?? '',
                    }));
                  }}
                  disabled={locked || !draft.serviceUserId}
                />
              ) : (
                <Field>
                  <FieldLabel>{t('mail.address')}</FieldLabel>
                  <p>{initial.address}</p>
                </Field>
              )}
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
              <Choice
                label={t('mail.language')}
                value={draft.locale}
                options={[
                  { value: 'en-US', label: t('mail.english') },
                  { value: 'zh-CN', label: t('mail.chinese') },
                ]}
                onChange={(v) => update('locale', v as Mailbox['locale'])}
                disabled={locked}
              />
              {(['ackEn', 'ackZh'] as const).map((key) => (
                <Field key={key}>
                  <FieldLabel htmlFor={key}>{t(`mail.${key}`)}</FieldLabel>
                  <Textarea
                    id={key}
                    rows={3}
                    required
                    maxLength={10000}
                    value={draft[key]}
                    disabled={locked}
                    onChange={(e) => update(key, e.target.value)}
                  />
                  <FieldDescription>
                    {t('mail.numberHint', { number: '{{number}}' })}
                  </FieldDescription>
                </Field>
              ))}
            </FieldGroup>
          </CardContent>
        </Card>
      </form>
      {connect.can && draft.serviceUserId && !initial.id && accounts.data ? (
        <Card className='mt-6 max-w-4xl'>
          <CardHeader>
            <CardTitle>{t('mail.connect')}</CardTitle>
            <CardDescription>{t('mail.connectHint')}</CardDescription>
            <CardAction>
              <Button
                variant='outline'
                render={
                  <Link to={{ pathname: 'server', search: location.search }} />
                }
                nativeButton={false}
                onClick={leave.allow}
              >
                <PlusIcon data-icon='inline-start' />
                {t('mail.addServer')}
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <MailAccountConnector
              providers={accounts.data.data.providers}
              connectedAccountCount={(p) =>
                accounts.data!.data.accounts.filter(
                  (a) =>
                    a.provider.name === p.name && a.provider.type === p.type,
                ).length
              }
              labels={{
                accountType: t('mail.provider'),
                chooseAccountType: t('mail.chooseProvider'),
                connect: t('mail.connect'),
                connecting: t('mail.connecting'),
                connectedAccounts: (count) =>
                  t('mail.connectedAccounts', { count }),
                capability: () => t('mail.providerFeature'),
                configurationRequired: t('mail.providerSetup'),
                emailAddress: t('mail.address'),
                username: t('mail.username'),
                password: t('mail.password'),
                displayName: t('mail.displayName'),
              }}
              onConnect={(p) => {
                if (!busy) void connectProvider(p);
              }}
              onConnectCredentials={(p, credentials) => {
                if (!busy) void connectProvider(p, credentials);
              }}
            />
          </CardContent>
        </Card>
      ) : null}
      {leave.dialog}
      <Outlet context={{ reload: accounts.reload }} />
    </PageContainer>
  );
}
