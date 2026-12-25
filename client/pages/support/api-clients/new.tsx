import { useApiClient } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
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
import type { Named } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { recordedSince, usePendingOutcome } from '../use-pending-outcome.js';
import type {
  ApiClient,
  ApiClientsOutletContext,
  IssuedApiClient,
} from './types.js';

const FORM_ID = 'api-client-new-form';

interface NewApiClientInput {
  readonly name: string;
  readonly companyId: string;
}

/** Route `/settings/api-access/new`: a system and the one company its key acts for, which cannot change afterwards. */
export default function NewApiClientPage(): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  return (
    // Leaving with anything entered asks first, by every way out: the dialog's own question, from the form's values.
    <RouteDialog
      title={t('apiClients.newTitle')}
      className='sm:max-w-md'
      footer={<Footer submitting={submitting} />}
    >
      <NewApiClientForm onSubmittingChange={setSubmitting} />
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

/** What a new client starts from: no name, no company. */
const BLANK = { name: '', companyId: undefined };

function NewApiClientForm({
  onSubmittingChange,
}: {
  readonly onSubmittingChange: (submitting: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { close } = useRouteOverlay();
  const navigate = useNavigate();
  const location = useLocation();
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
    // An object, so each failure is a new value the form reports above its fields, even with the same words.
    root?: { readonly message: string };
  }>({});
  // Created: nothing is unsaved any more, whichever way the dialog then closes.
  const createdRef = useRef(false);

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
      createdRef.current = true;
      onSubmittingChange(false);
      reload();
      showSecret(result.data);
      // Within the save, so leaving does not ask to discard it; not `close()`, which waits while a FeedbackForm's save
      // runs.
      await navigate(
        { pathname: '..', search: location.search },
        { replace: true },
      );
    } catch (failure: unknown) {
      if (reasonOf(failure) === 'API_CLIENT_COMPANY_INVALID')
        setErrors({ company: t('apiClients.companyRequired') });
      else
        setErrors({
          root: {
            message:
              statusOf(failure) === 403
                ? t('support.saveError.forbidden')
                : t('supportEdit.saveFailed'),
          },
        });
    } finally {
      onSubmittingChange(false);
    }
  }

  return (
    <FeedbackForm
      id={FORM_ID}
      noValidate
      // Spaces the failure message above the fields from the first one.
      className='flex flex-col gap-4'
      values={() =>
        createdRef.current
          ? BLANK
          : { name: name.trim(), companyId: company?.id }
      }
      savedValues={BLANK}
      // A failure that belongs to no field shows above the fields, where the form starts.
      error={errors.root}
      errorContent={errors.root?.message}
      onSubmit={(event) => {
        event.preventDefault();
        return submit();
      }}
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void submit(input)}
        check={async (original) => {
          reload();
          if (!original) return 'unclear';
          const { data } = await api.request<{ data: ApiClient[] }>({
            path: 'supportApiClients',
          });
          // One that is there is left to the person: its key was in the answer that was lost, and only sending again
          // shows it.
          return data.some(
            (client) =>
              client.name === original.input.name &&
              client.company.id === original.input.companyId &&
              recordedSince(client.createdAt, original),
          )
            ? 'unclear'
            : 'notFound';
        }}
        onReleased={(result) => {
          if (result !== 'committed') return;
          createdRef.current = true;
          void close();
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
      </FieldGroup>
    </FeedbackForm>
  );
}
