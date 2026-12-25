import { useApiClient, useToaster, useSubmission } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { FeedbackForm } from '#components/feedback-form';
import { RouteDrawer } from '#components/route-drawer';
import { Button } from '#components/ui/button';
import {
  Section,
  SectionAction,
  SectionDescription,
  SectionHeader,
  SectionTitle,
} from './section.js';
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldDescription,
  FieldError,
} from '#components/ui/field';
import { PropertyMultiSelectField } from '#components/property-multi-select';
import { Switch } from '#components/ui/switch';
import { Textarea } from '#components/ui/textarea';
import { Spinner } from '#components/ui/spinner';
import { FIELD_GRID } from '#components/form-grid';
import { useListData } from '#hooks/use-list-data';
import { useSettingsLeave } from '../../settings/hooks.js';
import { AckEditor } from '../ack-editor.js';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';
import { PriorityMark, TagBadge } from '../badges.js';
import type { TagRef } from '../tickets/types.js';
import type { Named } from '../types.js';
import { usePropertyLabels } from '../use-property-labels.js';
import { PRIORITIES } from '../values.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { Choice, MailFailure, TextField } from './shared.js';
import { emptyRequired, MissingRequiredContext } from './required-fields.js';
import {
  forgetAuthorizing,
  readAuthorizing,
  rememberAuthorizing,
} from './authorizing.js';
import { ConnectForm, type ConnectRequest } from './connect-form.js';
import { parseIgnoredSenders } from './ignored-senders.js';
import type { AccountOptions, Mailbox, MailServer } from './types.js';

/** Whether two saved lists or maps hold the same, whatever order the map's keys come in. */
const same = (a: object | null, b: object | null): boolean => {
  const entries = (value: object | null) =>
    JSON.stringify(Object.entries(value ?? {}).sort());
  return entries(a) === entries(b);
};

/**
 * A support mailbox, added or edited in a drawer over the list, as the other records of the settings are. The drawer
 * opens at once and stays while the mailbox loads; the form puts its actions in the drawer's footer and guards leaving.
 */
export default function MailboxEditor() {
  const { mailboxId } = useParams();
  const { t } = useTranslation();
  const request = useListData<{ data: Mailbox[] }>('supportMailboxes');
  const row = request.data?.data.find((m) => m.id === mailboxId);
  const [footer, setFooter] = useState<HTMLElement | null>(null);
  const guardRef = useRef<() => boolean | Promise<boolean>>(() => true);
  return (
    <RouteDrawer
      title={t(mailboxId ? 'mail.editMailbox' : 'mail.addMailbox')}
      className='sm:max-w-2xl'
      beforeClose={() => guardRef.current()}
      footer={<div ref={setFooter} className='contents' />}
    >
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
          footer={footer}
          guardRef={guardRef}
          initial={
            // Mailboxes from before the list ignore nobody: an empty list, so the form starts unchanged.
            (row && { ...row, ignoredSenders: row.ignoredSenders ?? [] }) ?? {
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
              ignoredSenders: [],
              acknowledge: true,
              // As shipped in every language until someone changes one.
              acks: {},
              syncError: null,
            }
          }
        />
      )}
    </RouteDrawer>
  );
}
function MailboxForm({
  initial,
  footer,
  guardRef,
}: {
  initial: Mailbox;
  /** Where the drawer shows the form's actions. */
  footer: HTMLElement | null;
  /** Set to the form's guard, which the drawer asks before it closes. */
  guardRef: { current: () => boolean | Promise<boolean> };
}) {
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
  // The ignored senders as typed, one a line; the draft keeps the rules they make.
  const [ignoredText, setIgnoredText] = useState(() =>
    (initial.ignoredSenders ?? []).join('\n'),
  );
  const ignoredInvalid = parseIgnoredSenders(ignoredText).invalid;
  // Why a sign-in did not connect a mailbox, shown over the connect form.
  const [authorization, setAuthorization] = useState<
    'failed' | 'notFound' | null
  >(null);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  // Submitted with a required field empty: each one says so under itself.
  const [missing, setMissing] = useState(false);
  const connect = useCan({
    resource: { type: 'resource', id: 'support.mailboxes' },
    action: 'connect',
  });
  const action = useSubmission();
  const outcome = usePendingOutcome<Mailbox>(
    `support-mailbox:${initial.id || 'new'}`,
  );
  const locked = busy || outcome.submission.submitting || outcome.unknown;
  // What the connect form holds is its own; it says whether anything is typed there.
  const [connectDirty, setConnectDirty] = useState(false);
  // The provider's sign-in page to go to. It is opened once nothing here counts as unsaved, so the browser does not ask.
  const [signInUrl, setSignInUrl] = useState<string>();
  useEffect(() => {
    if (!signInUrl) return;
    const timer = setTimeout(() => window.location.assign(signInUrl), 0);
    return () => clearTimeout(timer);
  }, [signInUrl]);
  // The mail server dialog opens over this form, which stays mounted with its draft: that is not leaving.
  const dialogOpen = useOutlet() !== null;
  const leave = useSettingsLeave(
    !dialogOpen &&
      !signInUrl &&
      (connectDirty || JSON.stringify(initial) !== JSON.stringify(draft)),
    busy || outcome.submission.submitting,
  );
  useEffect(() => {
    guardRef.current = leave.guard;
  });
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
  const defaults = useListData<{
    data: {
      services: Named[];
      tags: TagRef[];
      acks: Readonly<Record<string, string>>;
    };
  }>('supportMailboxes/defaults');
  const labels = usePropertyLabels();
  // Each tag as tickets show it, its icon in its colour; one the mailbox keeps that is no longer offered still reads
  // as its id, to be taken off.
  const tagOptions = [
    ...(defaults.data?.data.tags ?? []).map((tag) => ({
      value: tag.id,
      label: tag.name,
      render: <TagBadge tag={tag} />,
    })),
    ...draft.tagIds
      .filter((id) => !defaults.data?.data.tags.some((tag) => tag.id === id))
      .map((id) => ({ value: id, label: id, disabled: true })),
  ];
  const update = <K extends keyof Mailbox>(key: K, value: Mailbox[K]) =>
    setDraft((old) => ({ ...old, [key]: value }));
  async function save(again?: Mailbox) {
    // Lines that are no address or domain are said under the list, not sent.
    if (!again && ignoredInvalid.length) return;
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
        setSignInUrl(result.data.authorizationUrl);
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className='flex flex-col gap-6'>
      {/* Before the mailbox is connected there is nothing to save: Cancel sits beside Connect in its section instead. */}
      {footer && !connecting
        ? createPortal(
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
            </>,
            footer,
          )
        : null}
      <MailFailure error={error} />
      {/* Kept mounted while the accounts reload, which they do as soon as connecting makes the service account:
          remounting would empty what was typed while the connection is still being tried. */}
      {connect.can && connecting ? (
        <Section>
          <SectionHeader>
            <SectionTitle>{t('mail.connect')}</SectionTitle>
            <SectionDescription>{t('mail.connectHint')}</SectionDescription>
          </SectionHeader>
          <div className='flex flex-col gap-4'>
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
              onDirtyChange={setConnectDirty}
            />
          </div>
        </Section>
      ) : null}
      {/* Its own question asks before leaving with changes (`useSettingsLeave`); the values say what those are. */}
      <FeedbackForm
        hidden={connecting}
        id='mailbox-form'
        values={() => draft}
        savedValues={initial}
        onSubmit={async (e) => {
          const empty = emptyRequired(e.currentTarget);
          if (empty.length) {
            // Each says so under itself; the first takes the focus, as the browser's own check did.
            setMissing(true);
            empty[0]?.focus();
            return;
          }
          await save();
        }}
        className='flex flex-col gap-6'
      >
        <MissingRequiredContext.Provider value={missing}>
          <UnknownOutcome
            outcome={outcome}
            onResend={(input) => void save(input)}
            check={async (original) => {
              parent.reload();
              if (!original) return 'unclear';
              const { data } = await api.request<{ data: Mailbox[] }>({
                path: 'supportMailboxes',
              });
              const { input } = original;
              // An account has one mailbox, so a new one is found by it; a changed one by what it says now.
              if (!initial.id)
                return data.some((box) => box.accountId === input.accountId)
                  ? 'found'
                  : 'notFound';
              const saved = data.find((box) => box.id === initial.id);
              return saved &&
                saved.displayName === input.displayName &&
                saved.enabled === input.enabled &&
                saved.identityId === input.identityId &&
                saved.serviceId === input.serviceId &&
                saved.priority === input.priority &&
                saved.acknowledge === input.acknowledge &&
                same(saved.tagIds, input.tagIds) &&
                same(saved.acks, input.acks) &&
                same(saved.ignoredSenders, input.ignoredSenders)
                ? 'found'
                : 'unclear';
            }}
            onReleased={(result) => {
              if (result !== 'committed') return;
              leave.allow();
              void navigate('..');
            }}
          />
          {initial.demo ? (
            <p className='rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground'>
              {t('mail.demoHint')}
            </p>
          ) : null}
          <Section>
            <SectionHeader>
              <SectionTitle>{t('mail.sender')}</SectionTitle>
              <SectionDescription>{t('mail.senderHint')}</SectionDescription>
            </SectionHeader>
            <div>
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
                  {/* An input's height, so the address reads on the line of the display name beside it. */}
                  <div className='flex min-h-8 items-center gap-3'>
                    <p className='min-w-0 break-all'>
                      {initial.address || connectedAddress}
                    </p>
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
                <Field data-wide>
                  <div className='flex items-center gap-2'>
                    <Switch
                      id='mail-enabled'
                      checked={draft.enabled}
                      disabled={locked}
                      onCheckedChange={(v) => update('enabled', v)}
                    />
                    <FieldLabel htmlFor='mail-enabled'>
                      {t('mail.enabled')}
                    </FieldLabel>
                  </div>
                  {/* Under the switch, from its edge: what enabling does. */}
                  <FieldDescription>
                    {t('mail.activationHint')}
                  </FieldDescription>
                </Field>
              </FieldGroup>
            </div>
          </Section>
          <Section>
            <SectionHeader>
              <SectionTitle>{t('mail.defaults')}</SectionTitle>
              <SectionDescription>{t('mail.defaultsHint')}</SectionDescription>
            </SectionHeader>
            <div>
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
                    icon: <PriorityMark priority={p} />,
                  }))}
                  onChange={(v) => update('priority', v as Mailbox['priority'])}
                  disabled={locked}
                />
                {/* The tags as the ticket page picks them, a dropdown of the tags in their colours. */}
                <Field data-wide>
                  <FieldLabel htmlFor='mail-default-tags'>
                    {t('mail.tags')}
                  </FieldLabel>
                  <PropertyMultiSelectField
                    id='mail-default-tags'
                    aria-label={t('mail.tags')}
                    labels={labels}
                    options={tagOptions}
                    placeholder={t('mail.noTags')}
                    value={draft.tagIds}
                    disabled={locked || !defaults.data}
                    onChange={(value) => update('tagIds', value)}
                  />
                </Field>
              </FieldGroup>
            </div>
          </Section>
          <Section>
            <SectionHeader>
              <SectionTitle>{t('mail.ignoredSenders')}</SectionTitle>
              <SectionDescription>
                {t('mail.ignoredSendersHint')}
              </SectionDescription>
            </SectionHeader>
            <div>
              <FieldGroup>
                <Field data-invalid={ignoredInvalid.length > 0 || undefined}>
                  <FieldLabel htmlFor='mail-ignored-senders'>
                    {t('mail.ignoredSendersField')}
                  </FieldLabel>
                  <Textarea
                    id='mail-ignored-senders'
                    rows={4}
                    placeholder={'alerts@vendor.com\n@newsletter.example'}
                    value={ignoredText}
                    disabled={locked}
                    aria-invalid={ignoredInvalid.length > 0 || undefined}
                    onChange={(e) => {
                      setIgnoredText(e.target.value);
                      update(
                        'ignoredSenders',
                        parseIgnoredSenders(e.target.value).rules,
                      );
                    }}
                  />
                  {ignoredInvalid.length ? (
                    <FieldError>
                      {t('mail.ignoredSendersInvalid', {
                        lines: ignoredInvalid.join(', '),
                      })}
                    </FieldError>
                  ) : (
                    <FieldDescription>
                      {t('mail.ignoredSendersFormat')}
                    </FieldDescription>
                  )}
                </Field>
              </FieldGroup>
            </div>
          </Section>
          <Section>
            <SectionHeader>
              <SectionTitle>{t('mail.acknowledge')}</SectionTitle>
              <SectionDescription>{t('mail.ackHint')}</SectionDescription>
            </SectionHeader>
            <div>
              <FieldGroup>
                <Field orientation='horizontal'>
                  <Switch
                    id='mail-ack'
                    checked={draft.acknowledge}
                    disabled={locked}
                    onCheckedChange={(v) => update('acknowledge', v)}
                  />
                  <FieldLabel htmlFor='mail-ack'>
                    {t('mail.sendAck')}
                  </FieldLabel>
                </Field>
                {/* The shipped texts under what this mailbox changed, so a new one starts from them. */}
                <AckEditor
                  kind='mail'
                  label={t('mail.ackContent')}
                  texts={{ ...defaults.data?.data.acks, ...draft.acks }}
                  disabled={locked}
                  onChange={(acks) => update('acks', acks)}
                />
              </FieldGroup>
            </div>
          </Section>
        </MissingRequiredContext.Provider>
      </FeedbackForm>
      {connect.can && initial.id && accountServer ? (
        <Section ruled>
          <SectionHeader>
            <SectionTitle>{t('mail.server')}</SectionTitle>
            <SectionDescription>{t('mail.serverHint')}</SectionDescription>
            <SectionAction>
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
            </SectionAction>
          </SectionHeader>
          <div className='text-sm'>
            <p className='font-medium'>{accountServer.name}</p>
            <p className='text-muted-foreground'>
              IMAP {accountServer.imapHost}:{accountServer.imapPort} · SMTP{' '}
              {accountServer.smtpHost}:{accountServer.smtpPort}
            </p>
          </div>
        </Section>
      ) : null}
      {leave.dialog}
      <Outlet context={{ reload: servers.reload }} />
    </div>
  );
}
