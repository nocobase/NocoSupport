import { useApiClient } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';

import { RouteDialog } from '#components/route-dialog';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';

import { reasonOf, statusOf } from '../errors.js';
import { companyMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import type { Named } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import type { ApiClientsOutletContext, IssuedApiClient } from './types.js';

const FORM_ID = 'api-client-new-form';

interface NewApiClientInput {
  readonly name: string;
  readonly companyId: string;
}

/** Route `/settings/api-access/new`: a system and the one company its key acts for, which cannot change afterwards. */
export default function NewApiClientPage(): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    <RouteDialog
      title={t('apiClients.newTitle')}
      className='sm:max-w-md'
      beforeClose={guard.beforeClose}
      footer={<Footer submitting={submitting} />}
    >
      <NewApiClientForm
        onSubmittingChange={(value) => {
          submittingRef.current = value;
          setSubmitting(value);
        }}
        onDirtyChange={(dirty) => {
          dirtyRef.current = dirty;
        }}
      />
      <DiscardDialog
        {...guard.dialog}
        title={t('supportEdit.discardTitle')}
        description={t('supportEdit.discardDescription')}
      />
    </RouteDialog>
  );
}

function Footer({
  submitting,
}: {
  readonly submitting: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
  return (
    <>
      <Button
        type='button'
        variant='outline'
        disabled={submitting}
        onClick={() => void close()}
      >
        {t('actions.cancel')}
      </Button>
      <Button type='submit' form={FORM_ID} disabled={submitting}>
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {submitting ? t('actions.saving') : t('actions.create')}
      </Button>
    </>
  );
}

function NewApiClientForm({
  onSubmittingChange,
  onDirtyChange,
}: {
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { close } = useRouteOverlay();
  const { session } = useAuthentication();
  const { reload, showSecret } = useOutletContext<ApiClientsOutletContext>();
  const outcome = usePendingOutcome<NewApiClientInput>(
    `${session?.user.id}:support:${FORM_ID}`,
  );
  const [name, setName] = useState('');
  const [company, setCompany] = useState<Named | null>(null);
  const [errors, setErrors] = useState<{
    name?: string;
    company?: string;
    root?: string;
  }>({});
  onDirtyChange(name.trim() !== '' || company !== null);

  async function submit(again?: NewApiClientInput): Promise<void> {
    if (!again) {
      const next = {
        name: name.trim() ? undefined : t('apiClients.nameRequired'),
        company: company ? undefined : t('apiClients.companyRequired'),
      };
      if (next.name || next.company) {
        setErrors(next);
        return;
      }
    }
    const json: NewApiClientInput = again ?? {
      name: name.trim(),
      companyId: company?.id ?? '',
    };
    setErrors({});
    onSubmittingChange(true);
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: IssuedApiClient }>({
          path: 'supportApiClients',
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (!result) return;
      onDirtyChange(false);
      onSubmittingChange(false);
      reload();
      showSecret(result.data);
      void close();
    } catch (failure: unknown) {
      if (reasonOf(failure) === 'API_CLIENT_COMPANY_INVALID')
        setErrors({ company: t('apiClients.companyRequired') });
      else
        setErrors({
          root:
            statusOf(failure) === 403
              ? t('support.saveError.forbidden')
              : t('supportEdit.saveFailed'),
        });
    } finally {
      onSubmittingChange(false);
    }
  }

  return (
    <form
      id={FORM_ID}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void submit(input)}
        check={async () => {
          reload();
          return 'unclear';
        }}
        onReleased={(result) => {
          if (result === 'committed') void close();
        }}
      />
      <FieldGroup>
        <Field data-invalid={Boolean(errors.name)}>
          <FieldLabel htmlFor={`${FORM_ID}-name`}>
            {t('apiClients.fields.name')}
            <RequiredMark />
          </FieldLabel>
          <Input
            id={`${FORM_ID}-name`}
            autoFocus
            autoComplete='off'
            maxLength={100}
            aria-required='true'
            aria-invalid={errors.name ? true : undefined}
            placeholder={t('apiClients.namePlaceholder')}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((current) => ({ ...current, name: undefined }));
            }}
          />
          <FieldError
            errors={[errors.name ? { message: errors.name } : undefined]}
          />
        </Field>
        <Field data-invalid={Boolean(errors.company)}>
          <FieldLabel htmlFor={`${FORM_ID}-company`}>
            {t('apiClients.fields.company')}
            <RequiredMark />
          </FieldLabel>
          <RemotePicker
            id={`${FORM_ID}-company`}
            name='companyId'
            path='supportApiClients/companyOptions'
            mark={companyMark}
            value={company}
            onChange={(value) => {
              setCompany(value);
              setErrors((current) => ({ ...current, company: undefined }));
            }}
            placeholder={t('apiClients.companyPlaceholder')}
            invalid={Boolean(errors.company)}
          />
          <FieldDescription>{t('apiClients.companyHint')}</FieldDescription>
          <FieldError
            errors={[errors.company ? { message: errors.company } : undefined]}
          />
        </Field>
        {errors.root ? (
          <FieldError errors={[{ message: errors.root }]} />
        ) : null}
      </FieldGroup>
    </form>
  );
}
