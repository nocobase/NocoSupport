import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { ConnectionsPageCard } from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, CopyIcon, ExternalLinkIcon } from 'lucide-react';
import { type ReactElement, type ReactNode, useState } from 'react';
import { Link, useHref } from 'react-router';

import { Button, buttonVariants } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { ImpactPriorityDialog } from './impact-priority.js';

import type { ApiClient } from '../api-clients/types.js';
import { ConfirmSwitch } from '../confirm-switch.js';
import { statusOf } from '../errors.js';
import type { Mailbox } from '../mail/types.js';
import { TicketChannelIcon } from '../tickets/channel.js';
import type { TicketSource } from '../tickets/types.js';
import { CutHint } from '../truncated.js';

/** Whether a channel is in use, beside its name; nothing until that is known. */
type ChannelStatus =
  | 'enabled'
  | 'configured'
  | 'disabled'
  | 'notConfigured'
  // A group channel's connection, as its page says it.
  | 'connected'
  | 'connecting'
  | 'connectionFailed';

// As the Connections plugin draws a connection's state (its `StatusTag`): the theme's success colours for one in use, a
// quiet tag for one turned off, a dashed one for one not set up, as a platform not connected yet is.
const STATE_TAG = {
  ok: 'bg-[var(--status-success-background,var(--color-muted))] text-[var(--status-success,var(--color-foreground))]',
  idle: 'bg-muted text-muted-foreground',
  none: 'border border-dashed border-border text-muted-foreground',
  warning: 'bg-destructive/10 text-destructive dark:bg-destructive/20',
} as const;

const STATUS_TONE = {
  enabled: 'ok',
  configured: 'ok',
  disabled: 'idle',
  notConfigured: 'none',
  connected: 'ok',
  connecting: 'idle',
  connectionFailed: 'warning',
} as const satisfies Record<ChannelStatus, keyof typeof STATE_TAG>;

/** One line of a card: a muted label, and what it says. */
export interface CardLine {
  readonly label: string;
  readonly value: ReactNode;
  /** A problem: shown in the destructive colour, as a connection's last error is. */
  readonly problem?: boolean;
}

/**
 * A card of the Connections page's ticket channels drawn as the platforms' cards around it are: its mark and name,
 * then its lines, State first, each a muted label and its value, and at its foot one full-width button. A channel not
 * set up is dashed, as a platform not connected yet is.
 */
export function ChannelCard({
  icon,
  title,
  status,
  failed = false,
  onRetry,
  switchControl,
  lines = [],
  children,
}: {
  readonly icon: ReactNode;
  readonly title: string;
  readonly status: ChannelStatus | undefined;
  /** Could not be read: the state says so, with a retry. */
  readonly failed?: boolean;
  readonly onRetry?: () => void;
  /** At the end of the State line: the switch that turns it on or off, as a connection's page has it. */
  readonly switchControl?: ReactNode;
  readonly lines?: readonly CardLine[];
  /** The full-width button at its foot. */
  readonly children?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  let state: ReactNode;
  if (failed)
    state = (
      <span className='flex flex-wrap items-center gap-x-2'>
        <span className='text-destructive'>{t('channels.failed')}</span>
        <Button type='button' variant='ghost' size='xs' onClick={onRetry}>
          {t('status.retry')}
        </Button>
      </span>
    );
  else if (!status)
    // Not known yet, or not the viewer's to know.
    state = <span className='text-muted-foreground'>—</span>;
  else
    state = (
      <span
        className={cn(
          'inline-flex h-6 shrink-0 items-center rounded-md px-2 text-xs font-medium whitespace-nowrap',
          STATE_TAG[STATUS_TONE[status]],
        )}
      >
        {t(`channels.status.${status}`)}
      </span>
    );
  return (
    <ConnectionsPageCard
      icon={icon}
      title={title}
      dashed={!failed && status === 'notConfigured'}
    >
      <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm'>
        <dt className='flex h-6 items-center text-muted-foreground'>
          {t('channels.lines.state')}
        </dt>
        <dd className='flex min-h-6 min-w-0 items-center gap-2'>
          {state}
          {switchControl ? (
            <span className='ms-auto flex'>{switchControl}</span>
          ) : null}
        </dd>
        {failed
          ? null
          : lines.map((line) => <LineRow key={line.label} line={line} />)}
      </dl>
      {children}
    </ConnectionsPageCard>
  );
}

function LineRow({ line }: { readonly line: CardLine }): ReactElement {
  return (
    <>
      <dt className='text-muted-foreground'>{line.label}</dt>
      <dd
        className={cn('min-w-0 truncate', line.problem && 'text-destructive')}
      >
        {line.value}
      </dd>
    </>
  );
}

/**
 * An address on a card, with a button after it that copies it (a check once copied) and one that opens it in a new tab,
 * both always in sight.
 */
export function AddressLine({
  value,
  copyLabel,
  copiedTitle,
  openLabel,
}: {
  readonly value: string;
  /** The copy button's name, such as "Copy portal address". */
  readonly copyLabel: string;
  readonly copiedTitle: string;
  /** The open button's name, such as "Open portal". */
  readonly openLabel: string;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const [copied, setCopied] = useState(false);
  const Mark = copied ? CheckIcon : CopyIcon;
  return (
    <span className='flex min-w-0 items-center gap-0.5'>
      <CutHint text={value} render={<span className='me-1 truncate' />}>
        {value}
      </CutHint>
      <Button
        type='button'
        variant='ghost'
        size='icon-xs'
        aria-label={copyLabel}
        title={copyLabel}
        className={cn(
          'shrink-0',
          copied
            ? 'text-(--status-success) hover:text-(--status-success)'
            : 'text-muted-foreground',
        )}
        onClick={() =>
          void copyText(value).then((success) => {
            setCopied(success);
            toaster.show(
              success
                ? { type: 'success', title: copiedTitle }
                : { type: 'error', title: t('support.copyFailed') },
            );
          })
        }
      >
        <Mark aria-hidden />
      </Button>
      {/* A link, not a button: it goes somewhere, and a middle click or the browser's menu works on it. */}
      <a
        href={value}
        target='_blank'
        rel='noreferrer'
        aria-label={openLabel}
        title={openLabel}
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'icon-xs' }),
          'shrink-0 text-muted-foreground',
        )}
      >
        <ExternalLinkIcon aria-hidden />
      </a>
    </span>
  );
}

/** A channel with a page of its own: a button opens it, saying what there is to do there for this viewer. */
function ManagedChannel({
  source,
  to,
  editable,
  status,
  lines,
  failed,
  onRetry,
}: {
  readonly source: TicketSource;
  readonly to: string;
  /** Read-only viewers may look but set nothing up. */
  readonly editable: boolean;
  readonly status: ChannelStatus | undefined;
  readonly lines: readonly CardLine[];
  readonly failed: boolean;
  readonly onRetry: () => void;
}): ReactElement {
  const { t } = useTranslation();
  // Until it is known to be missing, the channel is not offered as one to start on.
  let action = t('channels.manage');
  if (!editable) action = t('channels.view');
  else if (status === 'notConfigured') action = t('channels.setUp');
  const title = t(`tickets.source.${source}`);
  return (
    <ChannelCard
      icon={<TicketChannelIcon source={source} className='size-5' colored />}
      title={title}
      status={status}
      failed={failed}
      onRetry={onRetry}
      lines={lines}
    >
      <Button
        variant='outline'
        className='mt-auto w-full'
        nativeButton={false}
        // Every card has one: the name tells them apart to a screen reader.
        aria-label={`${action} ${title}`}
        render={<Link to={to} />}
      >
        {action}
      </Button>
    </ChannelCard>
  );
}

interface PortalSetting {
  readonly values: { readonly enabled: boolean };
  readonly version: number;
}

/**
 * The address customers sign in at, to pass on, and the switch for the whole portal. The switch belongs to the workflow
 * settings, as the portal's other global setting does: without them the card still gives the address, and says nothing
 * of the state.
 */
export function PortalChannel({
  canRead,
}: {
  readonly canRead: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.workflows' },
    action: 'update',
  }).can;
  const request = useListData<{ data: PortalSetting }>(
    'supportSettings/portal',
    { active: canRead },
  );
  const setting = request.data?.data;
  // The one thing to manage for the portal, in a dialog, since the portal has no page.
  const [managing, setManaging] = useState(false);
  const href = useHref('/portal');
  const address = new URL(href, window.location.origin).href;

  async function save(enabled: boolean): Promise<void> {
    if (!setting) return;
    try {
      await api.request({
        path: 'supportSettings/portal',
        method: 'PUT',
        json: { version: setting.version, values: { enabled } },
      });
    } catch (error: unknown) {
      toaster.show({
        type: 'error',
        title:
          statusOf(error) === 409
            ? t('channels.portal.changed')
            : t('channels.portal.saveFailed'),
      });
    } finally {
      request.reload();
    }
  }

  let status: ChannelStatus | undefined;
  if (setting) status = setting.values.enabled ? 'enabled' : 'disabled';
  const manage = editable ? t('channels.manage') : t('channels.view');
  const title = t('tickets.source.portal');
  return (
    <ChannelCard
      icon={<TicketChannelIcon source='portal' className='size-5' colored />}
      title={title}
      status={status}
      failed={Boolean(request.error) && !setting}
      onRetry={request.reload}
      switchControl={
        setting && editable ? (
          <ConfirmSwitch
            checked={setting.values.enabled}
            label={t('channels.portal.switch')}
            confirmOff={{
              title: t('channels.portal.offTitle'),
              description: t('channels.portal.offDescription'),
              action: t('channels.portal.offAction'),
            }}
            onChange={save}
          />
        ) : null
      }
      // Its address to everyone who may see the page; a click copies it.
      lines={[
        {
          label: t('channels.lines.address'),
          value: (
            <AddressLine
              value={address}
              copyLabel={t('channels.portal.copy')}
              copiedTitle={t('channels.portal.copied')}
              openLabel={t('channels.portal.open')}
            />
          ),
        },
      ]}
    >
      {/* The portal has no page of its own: what there is to set for it, the priority its tickets start with by the
          impact the customer chooses, opens here, as Manage opens another channel's page. */}
      {canRead ? (
        <>
          <Button
            type='button'
            variant='outline'
            className='mt-auto w-full'
            aria-label={`${manage} ${title}`}
            onClick={() => setManaging(true)}
          >
            {manage}
          </Button>
          <ImpactPriorityDialog open={managing} onOpenChange={setManaging} />
        </>
      ) : null}
    </ChannelCard>
  );
}

export function MailChannel(): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.mailboxes' },
    action: 'update',
  }).can;
  const request = useListData<{ data: Mailbox[] }>('supportMailboxes');
  const rows = request.data?.data;
  const receiving = rows?.filter((row) => row.enabled).length ?? 0;
  const failing = rows?.filter((row) => row.syncError).length ?? 0;
  return (
    <ManagedChannel
      source='email'
      to='/settings/support-mailboxes'
      editable={editable}
      status={
        rows &&
        (rows.length === 0
          ? 'notConfigured'
          : receiving > 0
            ? 'configured'
            : 'disabled')
      }
      lines={[
        {
          label: t('channels.lines.mailboxes'),
          value:
            receiving > 0
              ? t('channels.email.summary', { count: receiving })
              : '—',
        },
        ...(failing
          ? [
              {
                label: t('channels.lines.problems'),
                value: t('channels.email.problem', { count: failing }),
                problem: true,
              },
            ]
          : []),
      ]}
      failed={Boolean(request.error) && !rows}
      onRetry={request.reload}
    />
  );
}

interface WebForm {
  readonly enabled: boolean;
  readonly mailboxId: string | null;
}

/** The public web form: open or not. It answers by email, so what it needs is a mailbox. */
export function FormChannel(): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.webForm' },
    action: 'update',
  }).can;
  const request = useListData<{ data: { readonly values: WebForm } }>(
    'supportSettings/webForm',
  );
  const values = request.data?.data.values;
  // The public form's address, as its settings page gives it.
  const href = useHref('/support-request');
  const address = new URL(href, window.location.origin).href;
  return (
    <ManagedChannel
      source='form'
      to='/settings/web-form'
      editable={editable}
      status={
        values &&
        (values.enabled
          ? 'configured'
          : values.mailboxId
            ? 'disabled'
            : 'notConfigured')
      }
      lines={[
        {
          label: t('channels.lines.address'),
          value: (
            <AddressLine
              value={address}
              copyLabel={t('channels.form.copy')}
              copiedTitle={t('channels.form.copied')}
              openLabel={t('channels.form.open')}
            />
          ),
        },
      ]}
      failed={Boolean(request.error) && !values}
      onRetry={request.reload}
    />
  );
}

export function ApiChannel(): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.apiClients' },
    action: 'update',
  }).can;
  const request = useListData<{ data: ApiClient[] }>('supportApiClients');
  const rows = request.data?.data.filter((row) => !row.revokedAt);
  const failing =
    rows?.filter((row) => row.webhook?.lastDelivery?.state === 'failed')
      .length ?? 0;
  return (
    <ManagedChannel
      source='api'
      to='/settings/api-access'
      editable={editable}
      status={rows && (rows.length ? 'configured' : 'notConfigured')}
      lines={[
        {
          label: t('channels.lines.accesses'),
          value: rows?.length
            ? t('channels.api.summary', { count: rows.length })
            : '—',
        },
        ...(failing
          ? [
              {
                label: t('channels.lines.problems'),
                value: t('channels.api.problem', { count: failing }),
                problem: true,
              },
            ]
          : []),
      ]}
      failed={Boolean(request.error) && !rows}
      onRetry={request.reload}
    />
  );
}
