import { useApiClient } from '@nocobase/app-client';
import type { MailProviderView } from '@nocobase/app-plugin-mail/client';
import { useTranslation } from '@nocobase/i18n/client';
import { LinkIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FIELD_GRID } from '#components/form-grid';
import { Button } from '#components/ui/button';
import { FieldGroup } from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import { SentenceGap } from '#components/sentence-gap';
import {
  BLANK_SERVER,
  type MailDetection,
  type ServerEndpoints,
} from './server-endpoints.js';
import { ServerFields } from './server-fields.js';
import { TextField } from './shared.js';
import type { MailServerInput } from './types.js';

export interface ConnectRequest {
  readonly server: MailServerInput;
  readonly address: string;
  readonly username: string;
  readonly password: string;
}

const domainOf = (address: string) => {
  const at = address.lastIndexOf('@');
  const domain =
    at > 0
      ? address
          .slice(at + 1)
          .trim()
          .toLowerCase()
      : '';
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) ? domain : '';
};

/**
 * The address and its password first; the servers are found from the address's domain, shown to be checked, and
 * entered by hand only when nothing is found or the person wants others. A Microsoft 365 mailbox signs in through
 * OAuth when that is configured.
 */
export function ConnectForm({
  providers,
  busy,
  onConnect,
  onAuthorize,
  onCancel,
  onDirtyChange,
}: {
  readonly providers: readonly MailProviderView[];
  readonly busy: boolean;
  readonly onConnect: (request: ConnectRequest) => void;
  /** Signs in at the provider's page for the address typed. */
  readonly onAuthorize: (provider: MailProviderView, address: string) => void;
  readonly onCancel: () => void;
  /** Whether anything is typed, for the drawer's leave guard; keep it stable. */
  readonly onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const api = useApiClient();
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [detected, setDetected] = useState<{
    domain: string;
    result: MailDetection;
  }>();
  // Endpoints typed by hand; null while the found ones are used.
  const [manual, setManual] = useState<ServerEndpoints | null>(null);
  const domain = domainOf(address);

  const dirty = Boolean(address || password || username || manual);
  useEffect(() => {
    onDirtyChange(dirty);
    // Gone (connected, or the form closed): nothing typed here is unsaved any more.
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!domain) return;
    let current = true;
    const timer = setTimeout(() => {
      api
        .request<{ data: MailDetection }>({
          path: 'supportMailboxes/detect',
          query: { domain },
        })
        .then(
          (response) => {
            if (current) setDetected({ domain, result: response.data });
          },
          () => {
            if (current) setDetected({ domain, result: { kind: 'unknown' } });
          },
        );
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [api, domain]);

  const result = detected?.domain === domain ? detected.result : undefined;
  const detecting = Boolean(domain) && !result;
  const oauthProvider =
    result?.kind === 'oauth'
      ? providers.find(
          (p) => p.type === result.type && p.connection === 'oauth',
        )
      : undefined;
  // Nothing found: the servers are asked for at once, without a click.
  const endpoints =
    manual ??
    (result?.kind === 'server'
      ? result.server
      : result?.kind === 'unknown'
        ? BLANK_SERVER
        : null);
  const editing = manual !== null || result?.kind === 'unknown';

  function submit() {
    if (oauthProvider) return onAuthorize(oauthProvider, address.trim());
    if (!endpoints) return;
    onConnect({
      server: {
        // The found service's name, unless the servers were changed into others.
        name:
          result?.kind === 'server' &&
          (!manual || JSON.stringify(manual) === JSON.stringify(result.server))
            ? result.name
            : domain,
        ...endpoints,
      },
      address: address.trim(),
      username: username.trim(),
      password,
    });
  }

  const ready = oauthProvider
    ? true
    : Boolean(
        endpoints &&
        result?.kind !== 'oauth' &&
        address.trim() &&
        password &&
        endpoints.imapHost.trim() &&
        endpoints.smtpHost.trim(),
      );
  return (
    <FieldGroup className={FIELD_GRID}>
      <TextField
        label={t('mail.address')}
        value={address}
        onChange={(v) => {
          setAddress(v);
          if (domainOf(v) !== domain) setManual(null);
        }}
        type='email'
        required
        disabled={busy}
        description={
          detecting ? (
            t('mail.detecting')
          ) : result?.kind === 'server' && !manual ? (
            <>
              {t('mail.detected', { name: result.name })}
              <SentenceGap />
              <Button
                type='button'
                variant='link'
                className='h-auto p-0'
                disabled={busy}
                onClick={() => setManual(result.server)}
              >
                {t('mail.changeServer')}
              </Button>
            </>
          ) : result?.kind === 'oauth' ? (
            t(oauthProvider ? 'mail.detectedOauth' : 'mail.oauthOnly', {
              name: result.name,
            })
          ) : result?.kind === 'unknown' ? (
            t('mail.notDetected')
          ) : null
        }
      />
      {result?.kind === 'oauth' ? null : (
        <TextField
          label={t('mail.password')}
          value={password}
          onChange={setPassword}
          type='password'
          required
          disabled={busy}
          description={t(passwordHint(result))}
        />
      )}
      {editing && endpoints ? (
        <>
          <ServerFields
            value={endpoints}
            onChange={setManual}
            disabled={busy}
          />
          <TextField
            label={t('mail.username')}
            value={username}
            onChange={setUsername}
            disabled={busy}
          />
        </>
      ) : null}
      <div data-wide className='flex justify-end gap-2'>
        <Button
          type='button'
          variant='outline'
          disabled={busy}
          onClick={onCancel}
        >
          {t('actions.cancel')}
        </Button>
        <Button type='button' disabled={busy || !ready} onClick={submit}>
          {busy ? (
            <Spinner data-icon='inline-start' />
          ) : (
            <LinkIcon data-icon='inline-start' />
          )}
          {busy ? t('mail.connecting') : t('mail.connect')}
        </Button>
      </div>
    </FieldGroup>
  );
}

/**
 * Where the detected service's app password or authorization code is made, for those whose page differs from the rest;
 * any other says only that it is not the sign-in password.
 */
function passwordHint(result: MailDetection | undefined): string {
  const name = result?.kind === 'server' ? result.name : '';
  if (name === 'Gmail' || name === 'Google Workspace')
    return 'mail.passwordHints.gmail';
  if (name === 'QQ Mail') return 'mail.passwordHints.qq';
  if (name.startsWith('NetEase ')) return 'mail.passwordHints.netease';
  return 'mail.passwordHint';
}
