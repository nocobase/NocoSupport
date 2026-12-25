import { useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';

import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';

import { useSettingsLeave } from '../settings/hooks.js';
import { RequiredMark } from '../support/required-mark.js';

const MIN = 8;
const MAX = 128;

interface Errors {
  readonly current?: string;
  readonly next?: string;
  readonly confirm?: string;
}

/**
 * Changing one's own password, with the current one: a customer's on their portal account page, a colleague's on
 * theirs (`/account/password`). Better Auth signs the other devices out with the change.
 */
export function PasswordCard({
  formId,
}: {
  readonly formId: string;
}): ReactElement {
  const FORM_ID = formId;
  const { t } = useTranslation();
  const toaster = useToaster();
  const { client } = useAuthentication();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [saving, setSaving] = useState(false);
  const currentRef = useRef<HTMLInputElement>(null);
  const leave = useSettingsLeave(Boolean(current || next || confirm), saving);

  const check = (values: {
    readonly current: string;
    readonly next: string;
    readonly confirm: string;
  }): Errors => ({
    current: values.current ? undefined : t('portal.password.currentRequired'),
    next:
      values.next.length < MIN
        ? t('portal.password.tooShort')
        : values.next.length > MAX
          ? t('portal.password.tooLong')
          : values.current && values.next === values.current
            ? t('portal.password.same')
            : undefined,
    confirm:
      values.confirm !== values.next
        ? t('portal.password.mismatch')
        : undefined,
  });
  const recheck = (values: Partial<Record<keyof Errors, string>>): void => {
    if (checking)
      setErrors(
        check({
          current: values.current ?? current,
          next: values.next ?? next,
          confirm: values.confirm ?? confirm,
        }),
      );
  };

  async function save(): Promise<void> {
    if (saving) return;
    const found = check({ current, next, confirm });
    if (found.current || found.next || found.confirm) {
      setErrors(found);
      setChecking(true);
      document
        .getElementById(
          found.current
            ? `${FORM_ID}-current`
            : found.next
              ? `${FORM_ID}-new`
              : `${FORM_ID}-confirm`,
        )
        ?.focus();
      return;
    }
    setSaving(true);
    setFailure(undefined);
    try {
      // Better Auth answers failures as data; other devices are signed out with the change (§3.6).
      const result = await client.changePassword({
        currentPassword: current,
        newPassword: next,
        revokeOtherSessions: true,
      });
      if (result.error) {
        const code = result.error.code ?? '';
        if (code === 'INVALID_PASSWORD') {
          setChecking(true);
          setErrors({ current: t('portal.password.wrongCurrent') });
          currentRef.current?.focus();
        } else if (code === 'PASSWORD_TOO_SHORT') {
          setChecking(true);
          setErrors({ next: t('portal.password.tooShort') });
        } else if (code === 'PASSWORD_TOO_LONG') {
          setChecking(true);
          setErrors({ next: t('portal.password.tooLong') });
        } else setFailure(t('portal.password.failed'));
        return;
      }
      setCurrent('');
      setNext('');
      setConfirm('');
      setErrors({});
      setChecking(false);
      toaster.show({ type: 'success', title: t('portal.password.saved') });
      currentRef.current?.focus();
    } catch {
      setFailure(t('portal.password.failed'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('portal.password.card')}</CardTitle>
        <CardDescription>{t('portal.password.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          id={FORM_ID}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <FieldGroup>
            {failure ? (
              <Alert variant='destructive'>
                <AlertDescription>{failure}</AlertDescription>
              </Alert>
            ) : null}
            <Field data-invalid={errors.current ? true : undefined}>
              <FieldLabel htmlFor={`${FORM_ID}-current`}>
                {t('portal.password.current')}
                <RequiredMark />
              </FieldLabel>
              <Input
                ref={currentRef}
                id={`${FORM_ID}-current`}
                type='password'
                autoComplete='current-password'
                value={current}
                readOnly={saving}
                aria-required='true'
                aria-invalid={errors.current ? true : undefined}
                onChange={(event) => {
                  setCurrent(event.target.value);
                  recheck({ current: event.target.value });
                }}
              />
              {errors.current ? (
                <FieldError>{errors.current}</FieldError>
              ) : null}
            </Field>
            <Field data-invalid={errors.next ? true : undefined}>
              <FieldLabel htmlFor={`${FORM_ID}-new`}>
                {t('portal.password.new')}
                <RequiredMark />
              </FieldLabel>
              <Input
                id={`${FORM_ID}-new`}
                type='password'
                autoComplete='new-password'
                value={next}
                readOnly={saving}
                aria-required='true'
                aria-invalid={errors.next ? true : undefined}
                onChange={(event) => {
                  setNext(event.target.value);
                  recheck({ next: event.target.value });
                }}
              />
              <FieldDescription>
                {t('portal.password.newHint')}
              </FieldDescription>
              {errors.next ? <FieldError>{errors.next}</FieldError> : null}
            </Field>
            <Field data-invalid={errors.confirm ? true : undefined}>
              <FieldLabel htmlFor={`${FORM_ID}-confirm`}>
                {t('portal.password.confirm')}
                <RequiredMark />
              </FieldLabel>
              <Input
                id={`${FORM_ID}-confirm`}
                type='password'
                autoComplete='new-password'
                value={confirm}
                readOnly={saving}
                aria-required='true'
                aria-invalid={errors.confirm ? true : undefined}
                onChange={(event) => {
                  setConfirm(event.target.value);
                  recheck({ confirm: event.target.value });
                }}
              />
              {errors.confirm ? (
                <FieldError>{errors.confirm}</FieldError>
              ) : null}
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter className='justify-end'>
        <Button
          type='submit'
          form={FORM_ID}
          disabled={saving}
          focusableWhenDisabled
        >
          {saving ? <Spinner data-icon='inline-start' /> : null}
          {saving ? t('portal.password.saving') : t('portal.password.save')}
        </Button>
      </CardFooter>
      {leave.dialog}
    </Card>
  );
}
