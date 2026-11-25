import { useToaster, useSubmission } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { UsersClient } from '@nocobase/app-plugin-users/client/user-client';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';

import { SettingsError } from './shared.js';

const MIN = 8;
const MAX = 128;
const FORM_ID = 'reset-password-form';

/**
 * An administrator sets a new password for someone, as for a colleague who forgot theirs: the Users plugin's
 * `resetPassword`, behind the user grant `reset-password`. The person is told the new password by the administrator
 * and changes it themselves from their account menu.
 */
export function ResetPasswordDialog({
  user,
  client,
  open,
  onClose,
}: {
  readonly user: { readonly id: string; readonly name: string };
  readonly client: UsersClient;
  readonly open: boolean;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const submission = useSubmission();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const tooShort = password.length < MIN;
  const tooLong = password.length > MAX;
  const mismatch = confirm !== password;
  const passwordError = tooShort
    ? t('settings.resetPassword.tooShort')
    : tooLong
      ? t('settings.resetPassword.tooLong')
      : undefined;
  const close = (): void => {
    if (busy) return;
    setPassword('');
    setConfirm('');
    setChecking(false);
    setError(undefined);
    onClose();
  };
  const save = async (): Promise<void> => {
    setChecking(true);
    if (passwordError || mismatch || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const outcome = await submission.run(
        { action: 'resetPassword', id: user.id },
        async (key) => {
          await client.resetPassword(user.id, password, key);
          return { done: true };
        },
      );
      if (!outcome) return;
      toaster.show({
        type: 'success',
        title: t('settings.resetPassword.saved', { name: user.name }),
      });
      setBusy(false);
      close();
    } catch (next) {
      setError(next);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('settings.resetPassword.title', { name: user.name })}
          </DialogTitle>
          <DialogDescription>
            {t('settings.resetPassword.description')}
          </DialogDescription>
        </DialogHeader>
        <form
          id={FORM_ID}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <FieldGroup>
            <Field data-invalid={checking && passwordError ? true : undefined}>
              <FieldLabel htmlFor={`${FORM_ID}-new`}>
                {t('settings.resetPassword.new')}
              </FieldLabel>
              <Input
                id={`${FORM_ID}-new`}
                type='password'
                autoComplete='new-password'
                value={password}
                aria-invalid={checking && passwordError ? true : undefined}
                onChange={(event) => setPassword(event.target.value)}
              />
              {checking && passwordError ? (
                <FieldError>{passwordError}</FieldError>
              ) : (
                <FieldDescription>
                  {t('settings.resetPassword.hint')}
                </FieldDescription>
              )}
            </Field>
            <Field data-invalid={checking && mismatch ? true : undefined}>
              <FieldLabel htmlFor={`${FORM_ID}-confirm`}>
                {t('settings.resetPassword.confirm')}
              </FieldLabel>
              <Input
                id={`${FORM_ID}-confirm`}
                type='password'
                autoComplete='new-password'
                value={confirm}
                aria-invalid={checking && mismatch ? true : undefined}
                onChange={(event) => setConfirm(event.target.value)}
              />
              {checking && mismatch ? (
                <FieldError>{t('settings.resetPassword.mismatch')}</FieldError>
              ) : null}
            </Field>
          </FieldGroup>
        </form>
        <SettingsError error={error} />
        <DialogFooter>
          <Button variant='outline' disabled={busy} onClick={close}>
            {t('settings.cancel')}
          </Button>
          <Button type='submit' form={FORM_ID} disabled={busy}>
            {busy ? <Spinner data-icon='inline-start' /> : null}
            {t('settings.resetPassword.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
