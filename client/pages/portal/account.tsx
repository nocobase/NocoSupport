import { useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';

import { BackButton } from '#components/back-button';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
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
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';

import { isAccessDenied, usePortal } from '../../layouts/portal-me.js';
import { RequiredMark } from '../support/required-mark.js';
import { PortalLoadError } from './load-error.js';
import { PORTAL_PAGE } from './page.js';

const MIN = 8;
const MAX = 128;
const FORM_ID = 'portal-password-form';

/**
 * Route `/portal/account`: who the customer is (kept by their support team) and their password (portal design
 * §3.6). Two cards, each saved on its own (T4).
 */
export default function PortalAccountPage(): ReactElement {
  const { t } = useTranslation();
  const { me, meError, reloadMe } = usePortal();
  return (
    <PageContainer className={cn(PORTAL_PAGE, 'max-w-2xl')}>
      <PageHeader
        // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
        back={<BackButton />}
        title={t('portal.accountPage.title')}
        description={t('portal.accountPage.description')}
      />
      <Card>
        <CardHeader>
          <CardTitle>{t('portal.accountPage.card')}</CardTitle>
          <CardDescription>
            {t('portal.accountPage.cardDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {meError && !isAccessDenied(meError) ? (
            <PortalLoadError error={meError} onRetry={reloadMe} />
          ) : (
            <dl className='grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm'>
              {(
                [
                  ['name', me?.contact.name],
                  ['email', me?.contact.email ?? '—'],
                  ['company', me?.company.name],
                ] as const
              ).map(([key, value]) => (
                <div key={key} className='contents'>
                  <dt className='text-muted-foreground'>
                    {t(`portal.accountPage.${key}`)}
                  </dt>
                  <dd className='min-w-0 break-words'>
                    {me ? value : <Skeleton className='h-4 w-40' />}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </CardContent>
      </Card>
      <PasswordCard />
    </PageContainer>
  );
}

interface Errors {
  readonly current?: string;
  readonly next?: string;
  readonly confirm?: string;
}

function PasswordCard(): ReactElement {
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
    </Card>
  );
}
