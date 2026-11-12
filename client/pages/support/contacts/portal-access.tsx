import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { reasonOf, statusOf } from '../errors.js';
import { useTicketFormat } from '../tickets/format.js';
import type { Contact } from '../types.js';

/** A one-time password the server just generated, to show once (portal design §3.7). */
export interface IssuedPassword {
  readonly kind: 'created' | 'reset';
  readonly name: string;
  readonly email: string | null;
  readonly password: string;
}

/**
 * The customer portal's row in a contact's Channels (portal design §3.7), at the row's end as a channel's action stands:
 * Reset password, a text action as the other channels' are, then the switch. The switch turns the contact's portal
 * account on (the server answers the initial password once) or off after a confirmation; Reset password asks first and
 * answers a new password. The switch is disabled, with the reason, when the contact has no email or has left; other
 * refusals come back under the row. How the contact signs in is `PortalAccessNote`, under the whole row.
 */
export function PortalAccessControl({
  id,
  contact,
  editable,
  onSave,
  onIssued,
}: {
  readonly id: string;
  readonly contact: Contact;
  readonly editable: boolean;
  /** Saves `portalAccess` through the card's inline save; resolves once it settled. */
  readonly onSave: (value: boolean) => Promise<unknown>;
  readonly onIssued: (issued: IssuedPassword) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const [pending, setPending] = useState<boolean | null>(null);
  const [confirm, setConfirm] = useState<'off' | 'reset' | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string>();
  const on = contact.portalAccess;
  const reason = on
    ? undefined
    : !contact.email
      ? t('contacts.portal.needsEmail')
      : !contact.employed
        ? t('contacts.portal.notEmployed')
        : undefined;

  if (!editable)
    return (
      <span id={id} className='block py-1 text-right'>
        {on ? t('contacts.portal.on') : t('contacts.portal.off')}
      </span>
    );

  async function turnOn(): Promise<void> {
    setPending(true);
    try {
      await onSave(true);
    } finally {
      setPending(null);
    }
  }

  async function confirmed(): Promise<void> {
    setBusy(true);
    setConfirmError(undefined);
    try {
      if (confirm === 'off') {
        // The card's save says how it went: its toast on success, the refusal under the row otherwise.
        await onSave(false);
        setConfirm(null);
        return;
      }
      const { data } = await api.request<{ data: { password: string } }>({
        path: `contacts/${encodeURIComponent(contact.id)}/portalPassword`,
        method: 'POST',
      });
      setConfirm(null);
      onIssued({
        kind: 'reset',
        name: contact.name,
        email: contact.email,
        password: data.password,
      });
    } catch (error: unknown) {
      setConfirmError(
        reasonOf(error) === 'PORTAL_ACCESS_OFF'
          ? t('contacts.portal.accessOff')
          : statusOf(error) === 403
            ? t('support.saveError.forbidden')
            : t('contacts.portal.resetFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  const control = (
    <Switch
      id={id}
      aria-label={t('contacts.fields.portalAccess')}
      checked={pending ?? on}
      disabled={pending !== null || reason !== undefined}
      onCheckedChange={(next: boolean) => {
        if (next) void turnOn();
        else {
          setConfirmError(undefined);
          setConfirm('off');
        }
      }}
    />
  );

  return (
    // On the label's line, as tall as it, as the other channels' rows are.
    <div className='flex min-h-7 items-center justify-end gap-3'>
      {on ? (
        <Button
          type='button'
          variant='link'
          size='sm'
          className='h-auto shrink-0 p-0 text-muted-foreground hover:text-foreground hover:no-underline'
          onClick={() => {
            setConfirmError(undefined);
            setConfirm('reset');
          }}
        >
          {t('contacts.portal.resetAction')}
        </Button>
      ) : null}
      {reason ? (
        <Tooltip>
          <TooltipTrigger render={<span tabIndex={0} className='flex' />}>
            {control}
          </TooltipTrigger>
          <TooltipContent>{reason}</TooltipContent>
        </Tooltip>
      ) : (
        control
      )}
      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === 'reset'
                ? t('contacts.portal.resetConfirm.title', {
                    name: contact.name,
                  })
                : t('contacts.portal.disable.title', { name: contact.name })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === 'reset'
                ? t('contacts.portal.resetConfirm.description')
                : t('contacts.portal.disable.description')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirmError ? (
            <p role='alert' className='text-sm text-destructive'>
              {confirmError}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('actions.cancel')}
            </AlertDialogCancel>
            <Button
              variant='destructive'
              disabled={busy}
              focusableWhenDisabled
              onClick={() => void confirmed()}
            >
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {confirm === 'reset'
                ? t('contacts.portal.resetConfirm.confirm')
                : t('contacts.portal.disable.confirm')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/**
 * Under the customer portal's row, across the card from the channel's name: how the contact signs in (the account is
 * their own email, so changing that changes how they sign in) and when they last did. Nothing while access is off.
 */
export function PortalAccessNote({
  contact,
}: {
  readonly contact: Contact;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  if (!contact.portalAccess) return null;
  return (
    // In from the edge by the channel's mark and its gap, so it starts under the channel's name; drawn up against the
    // row, as a second line of it.
    <p className='-mt-1.5 pb-1 pl-6.5 text-xs text-muted-foreground'>
      {t('contacts.portal.signsInWithEmail')}
      {' · '}
      {contact.portal?.lastSignInAt
        ? t('contacts.portal.lastSignIn', {
            time: format.dateTime(contact.portal.lastSignInAt),
          })
        : t('contacts.portal.neverSignedIn')}
    </p>
  );
}

/**
 * The one-time password, shown once (portal design §3.7): out of the URL, closed only by Done, × or Esc — a stray
 * click outside would lose it. Copy buttons are text buttons, always visible.
 */
export function IssuedPasswordDialog({
  issued,
  onClose,
}: {
  readonly issued: IssuedPassword | null;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const copy = (value: string): void => {
    void copyText(value).then((copied) =>
      toaster.show(
        copied
          ? { type: 'success', title: t('support.copied') }
          : { type: 'error', title: t('support.copyFailed') },
      ),
    );
  };
  return (
    <Dialog
      open={issued !== null}
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className='sm:max-w-md'>
        {issued ? (
          <>
            <DialogHeader>
              <DialogTitle>
                {issued.kind === 'reset'
                  ? t('contacts.portal.reset.title', { name: issued.name })
                  : t('contacts.portal.created.title', { name: issued.name })}
              </DialogTitle>
              <DialogDescription>{t('contacts.portal.once')}</DialogDescription>
            </DialogHeader>
            <dl className='grid gap-3 text-sm'>
              <div className='flex flex-col gap-1'>
                <dt className='text-muted-foreground'>
                  {t('contacts.portal.email')}
                </dt>
                <dd className='flex flex-wrap items-center gap-2'>
                  <span className='min-w-0 break-all select-all'>
                    {issued.email ?? '—'}
                  </span>
                  {issued.email ? (
                    <Button
                      variant='outline'
                      size='sm'
                      onClick={() => copy(issued.email ?? '')}
                    >
                      {t('contacts.portal.copyEmail')}
                    </Button>
                  ) : null}
                </dd>
              </div>
              <div className='flex flex-col gap-1'>
                <dt className='text-muted-foreground'>
                  {t('contacts.portal.password')}
                </dt>
                <dd className='flex flex-wrap items-center gap-2'>
                  <code className='rounded bg-muted px-2 py-1 font-mono break-all select-all'>
                    {issued.password}
                  </code>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => copy(issued.password)}
                  >
                    {t('contacts.portal.copyPassword')}
                  </Button>
                </dd>
              </div>
            </dl>
            <DialogFooter>
              <Button onClick={onClose}>{t('contacts.portal.done')}</Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
