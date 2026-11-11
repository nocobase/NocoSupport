import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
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
 * The Can sign in to the customer portal row (portal design §3.7): the switch turns the contact's portal account on (the server answers
 * the initial password once) or off after a confirmation; Reset password asks first and answers a new password. The switch
 * is disabled, with the reason, when the contact has no email or has left; other refusals come back under the row.
 */
export function PortalAccessControl({
  id,
  contact,
  editable,
  onSave,
  onIssued,
  end = false,
}: {
  readonly id: string;
  readonly contact: Contact;
  readonly editable: boolean;
  /** The switch at the row's end rather than its start; what is said under it stays at the start. */
  readonly end?: boolean;
  /** Saves `portalAccess` through the card's inline save; resolves once it settled. */
  readonly onSave: (value: boolean) => Promise<unknown>;
  readonly onIssued: (issued: IssuedPassword) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const format = useTicketFormat();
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
      <span id={id} className={cn('block py-1', end && 'text-right')}>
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
    <div className='flex flex-col items-start gap-2 py-1'>
      <div
        className={cn('flex min-h-7 items-center', end && 'w-full justify-end')}
      >
        {reason ? (
          <Tooltip>
            <TooltipTrigger render={<span tabIndex={0} />}>
              {control}
            </TooltipTrigger>
            <TooltipContent>{reason}</TooltipContent>
          </Tooltip>
        ) : (
          control
        )}
      </div>
      {/* Why the switch is off limits is its tooltip, so it is not repeated under it. */}
      {!reason && contact.email ? (
        // The account signs in with the contact's own email, so changing that changes how they sign in.
        <p className='text-xs text-muted-foreground'>
          {t('contacts.portal.signInWithEmail')}
        </p>
      ) : null}
      {on ? (
        <>
          <p className='text-xs text-muted-foreground'>
            {contact.portal?.lastSignInAt
              ? t('contacts.portal.lastSignIn', {
                  time: format.dateTime(contact.portal.lastSignInAt),
                })
              : t('contacts.portal.neverSignedIn')}
          </p>
          <Button
            variant='outline'
            size='sm'
            onClick={() => {
              setConfirmError(undefined);
              setConfirm('reset');
            }}
          >
            {t('contacts.portal.resetAction')}
          </Button>
        </>
      ) : null}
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
