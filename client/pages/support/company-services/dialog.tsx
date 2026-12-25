import { zodResolver } from '@hookform/resolvers/zod';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { AlertCircleIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';
import { z } from 'zod';

import { DatePicker } from '#components/date-picker';
import { FeedbackForm } from '#components/feedback-form';
import { RouteDialog } from '#components/route-dialog';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertAction, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';
import { FIELD_GRID } from '#components/form-grid';

import { changedRecord, reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import type {
  CompanyService,
  CompanyServicesOutletContext,
  Named,
} from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { fromDateOnly, toDateOnly } from '../values.js';
import { useDateLocale } from '#hooks/use-date-locale';

const FORM_ID = 'company-service-form';

/** What a save sends: the changed fields with the version it was read at, or a new period. */
interface CompanyServiceInput {
  readonly version?: number;
  readonly serviceId?: string;
  readonly startDate?: string | null;
  readonly endDate?: string | null;
}
const SELECT_CONTENT =
  'w-auto max-w-[min(var(--container-sm),var(--available-width))] min-w-(--anchor-width) [&_[data-slot=select-item]>:first-child]:whitespace-normal';

type Mode = 'new' | 'edit';

/** A date the picker may leave empty while the form is filled in, and the submission requires. */
function requiredDate(message: string) {
  return z
    .date()
    .optional()
    .transform((value, context) => {
      if (value) return value;
      context.addIssue({ code: 'custom', message });
      return z.NEVER;
    });
}

/**
 * Adding a service to a company (`…/services/new`, design I-3) or editing one (`…/services/:companyServiceId/edit`,
 * I-3b), over the company's Services tab. The options and, when editing, the latest record load first; the footer's
 * submit button waits for them.
 */
export function CompanyServiceDialog({
  mode,
}: {
  readonly mode: Mode;
}): ReactElement {
  const { t } = useTranslation();
  const { companyServiceId = '' } = useParams();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const handleSubmittingChange = useCallback((value: boolean) => {
    submittingRef.current = value;
    setSubmitting(value);
  }, []);
  const [ready, setReady] = useState(false);
  const [notFound, setNotFound] = useState(false);
  return (
    <RouteDialog
      title={
        mode === 'new'
          ? t('companyServices.addTitle')
          : t('companyServices.editTitle')
      }
      className='sm:max-w-md'
      beforeClose={() => !submittingRef.current}
      footer={
        <Footer
          mode={mode}
          ready={ready && !notFound}
          submitting={submitting}
          closeOnly={notFound}
        />
      }
    >
      <DialogBody
        key={companyServiceId}
        mode={mode}
        companyServiceId={companyServiceId}
        onReadyChange={setReady}
        onNotFoundChange={setNotFound}
        onSubmittingChange={handleSubmittingChange}
      />
    </RouteDialog>
  );
}

function Footer({
  mode,
  ready,
  submitting,
  closeOnly,
}: {
  readonly mode: Mode;
  readonly ready: boolean;
  readonly submitting: boolean;
  readonly closeOnly: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { close, isClosing } = useRouteOverlay();
  if (closeOnly)
    return (
      <Button
        type='button'
        variant='outline'
        disabled={isClosing}
        onClick={() => void close()}
      >
        {t('actions.close')}
      </Button>
    );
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
      {/* Disabled until the options (and the record) have loaded (design I-3). */}
      <Button type='submit' form={FORM_ID} disabled={!ready || submitting}>
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {submitting
          ? t('actions.saving')
          : mode === 'new'
            ? t('actions.add')
            : t('actions.save')}
      </Button>
    </>
  );
}

function DialogBody({
  mode,
  companyServiceId,
  onReadyChange,
  onNotFoundChange,
  onSubmittingChange,
}: {
  readonly mode: Mode;
  readonly companyServiceId: string;
  readonly onReadyChange: (ready: boolean) => void;
  readonly onNotFoundChange: (notFound: boolean) => void;
  readonly onSubmittingChange: (submitting: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { reloadServices } = useOutletContext<CompanyServicesOutletContext>();

  // The services a company can be given: the enabled ones of the catalog, in catalog order.
  const [optionsCount, setOptionsCount] = useState(0);
  const [options, setOptions] = useState<{
    readonly key: number;
    readonly items?: Named[];
    readonly error?: unknown;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    const key = optionsCount;
    api
      .request<{ data: Named[] }>({
        path: 'serviceOptions',
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setOptions({ key, items: data });
        },
        (error: unknown) => {
          if (!controller.signal.aborted) setOptions({ key, error });
        },
      );
    return () => controller.abort();
  }, [api, optionsCount]);

  // When editing, the latest record before the form fills (guideline T3.8).
  const [recordCount, setRecordCount] = useState(0);
  const [record, setRecord] = useState<{
    readonly key: number;
    readonly value?: CompanyService;
    readonly error?: unknown;
  }>();
  useEffect(() => {
    if (mode !== 'edit') return;
    const controller = new AbortController();
    const key = recordCount;
    api
      .request<{ data: CompanyService }>({
        path: `companyServices/${encodeURIComponent(companyServiceId)}`,
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setRecord({ key, value: data });
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          setRecord({ key, error });
          if (statusOf(error) === 404) reloadServices();
        },
      );
    return () => controller.abort();
  }, [api, mode, companyServiceId, recordCount, reloadServices]);

  // The latest record after a conflict, and the notice that says the form was filled again (design I-3b).
  const [latest, setLatest] = useState<CompanyService>();
  const [goneOnSave, setGoneOnSave] = useState(false);

  const optionsLoading = options?.key !== optionsCount;
  const optionsError = optionsLoading ? undefined : options?.error;
  const recordLoading = mode === 'edit' && record?.key !== recordCount;
  const recordError = recordLoading ? undefined : record?.error;
  const current = latest ?? (recordLoading ? undefined : record?.value);
  const notFound = goneOnSave || statusOf(recordError) === 404;
  const items = options?.items;
  const ready =
    !optionsLoading &&
    !optionsError &&
    items !== undefined &&
    (mode === 'new' ? items.length > 0 : current !== undefined);

  useEffect(() => {
    onReadyChange(ready);
  }, [ready, onReadyChange]);
  useEffect(() => {
    onNotFoundChange(notFound);
  }, [notFound, onNotFoundChange]);

  if (notFound || recordError)
    return (
      <LoadError
        error={recordError}
        notFound={notFound}
        onRetry={() => setRecordCount((count) => count + 1)}
      />
    );
  if (optionsError) {
    if (statusOf(optionsError) === 401) return <SessionExpiredAlert />;
    return (
      <Alert variant='destructive'>
        <AlertCircleIcon />
        <AlertDescription>
          {statusOf(optionsError) === 403
            ? t('support.error.forbidden')
            : t('companyServices.form.optionsFailed')}
        </AlertDescription>
        {statusOf(optionsError) === 403 ? null : (
          <AlertAction>
            <Button
              variant='outline'
              size='sm'
              onClick={() => setOptionsCount((count) => count + 1)}
            >
              {t('status.retry')}
            </Button>
          </AlertAction>
        )}
      </Alert>
    );
  }
  if (optionsLoading || items === undefined || recordLoading)
    return <FormSkeleton fields={3} />;
  if (mode === 'new' && items.length === 0)
    return (
      <p className='text-sm text-muted-foreground'>
        {t('companyServices.form.noOptions')}
      </p>
    );
  return (
    <CompanyServiceForm
      // A conflict fills the form again with the latest record.
      key={current?.version ?? 'new'}
      record={current}
      changed={latest !== undefined}
      options={items}
      onSubmittingChange={onSubmittingChange}
      onConflict={setLatest}
      onNotFound={() => {
        setGoneOnSave(true);
        reloadServices();
      }}
    />
  );
}

function CompanyServiceForm({
  record,
  changed,
  options,
  onSubmittingChange,
  onConflict,
  onNotFound,
}: {
  readonly record: CompanyService | undefined;
  /** The form was just filled again with someone else's change. */
  readonly changed: boolean;
  readonly options: readonly Named[];
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onConflict: (latest: CompanyService) => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const dateLocale = useDateLocale(locale);
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useAuthentication();
  const { company, reloadServices, reloadCompany } =
    useOutletContext<CompanyServicesOutletContext>();
  const outcome = usePendingOutcome<CompanyServiceInput>(
    `${session?.user.id}:support:${FORM_ID}:${record?.id ?? company.id}`,
  );
  const entryRef = useRef(false);

  // A record whose service was disabled since keeps it among the options, so the form shows its name.
  const items = useMemo(() => {
    const list = options.map((option) => ({
      value: option.id,
      label: option.name,
    }));
    if (
      record?.service &&
      !list.some((item) => item.value === record.serviceId)
    )
      list.push({ value: record.serviceId, label: record.service.name });
    return list;
  }, [options, record]);

  const schema = useMemo(
    () =>
      z
        .object({
          serviceId: z
            .string()
            .min(1, t('companyServices.form.serviceRequired')),
          startDate: requiredDate(t('companyServices.form.startRequired')),
          endDate: requiredDate(t('companyServices.form.endRequired')),
        })
        .refine((values) => values.endDate >= values.startDate, {
          message: t('companyServices.form.endBeforeStart'),
          path: ['endDate'],
        }),
    [t],
  );
  // A new term starts today by default (design I-3), read once when the form opens.
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [today] = useState(() => new Date());
  // The term as stored, or a new one's blank values: what leaving compares the form with.
  const saved = {
    serviceId: record?.serviceId ?? '',
    startDate: record ? fromDateOnly(record.startDate) : today,
    endDate: fromDateOnly(record?.endDate),
  };
  const form = useForm({
    shouldFocusError: false,
    resolver: zodResolver(schema),
    defaultValues: saved,
  });

  const validatedSubmit = form.handleSubmit(async (values) => {
    const startDate = toDateOnly(values.startDate);
    const endDate = toDateOnly(values.endDate);
    await send(
      record
        ? {
            version: record.version,
            ...(values.serviceId !== record.serviceId
              ? { serviceId: values.serviceId }
              : {}),
            ...(startDate !== record.startDate ? { startDate } : {}),
            ...(endDate !== record.endDate ? { endDate } : {}),
          }
        : { serviceId: values.serviceId, startDate, endDate },
    );
  });

  async function send(json: CompanyServiceInput): Promise<void> {
    let saved: CompanyService;
    try {
      const result = await outcome.run(json, (key) =>
        record
          ? api.request<{ data: CompanyService }>({
              path: `companyServices/${encodeURIComponent(record.id)}`,
              method: 'PATCH',
              headers: { 'Idempotency-Key': key },
              json,
            })
          : api.request<{ data: CompanyService }>({
              path: `companies/${encodeURIComponent(company.id)}/services`,
              method: 'POST',
              headers: { 'Idempotency-Key': key },
              json,
            }),
      );
      if (!result) return;
      saved = result.data;
    } catch (error: unknown) {
      const latest = changedRecord<CompanyService>(error);
      if (latest) {
        onConflict(latest);
        return;
      }
      const reason = reasonOf(error);
      if (reason === 'END_BEFORE_START') {
        form.setError('endDate', {
          message: t('companyServices.form.endBeforeStart'),
        });
      } else if (reason === 'SERVICE_TERM_OVERLAP') {
        form.setError('startDate', {
          message: t('companyServices.form.termOverlap'),
        });
      } else if (reason === 'SERVICE_DISABLED') {
        form.setError('serviceId', {
          message: t('companyServices.form.serviceDisabled'),
        });
      } else if (reason === 'SERVICE_NOT_FOUND') {
        form.setError('serviceId', { message: t('support.error.notFound') });
      } else if (reason === 'COMPANY_INACTIVE') {
        form.setError('root', {
          message: t('companyServices.form.companyInactive'),
        });
      } else if (record && reason === 'COMPANY_SERVICE_NOT_FOUND') {
        onNotFound();
      } else if (statusOf(error) === 401) {
        form.setError('root', { type: 'sessionExpired' });
      } else {
        form.setError('root', {
          type: statusOf(error) === 403 ? 'forbidden' : 'failed',
          message:
            statusOf(error) === 403
              ? t('support.error.forbidden')
              : record
                ? t('companyServices.form.saveFailed')
                : t('companyServices.form.addFailed'),
        });
      }
      return;
    }
    onSubmittingChange(false);
    const name =
      saved.service?.name ??
      items.find((item) => item.value === saved.serviceId)?.label ??
      '';
    toaster.show({
      type: 'success',
      title: record
        ? t('companyServices.saved', { name })
        : t('companyServices.added', { name }),
    });
    // The tab and, for a new one, the company's service count change (design I-3).
    reloadServices();
    reloadCompany();
    // The save's own way out: `close()` does nothing while the form's save runs, so the save leaves by navigating.
    await navigate(
      { pathname: '..', search: location.search },
      { replace: true },
    );
  }

  /** `input` repeats a save whose result is unknown, exactly as it was sent (same operation key). */
  async function resend(input: CompanyServiceInput): Promise<void> {
    if (entryRef.current) return;
    entryRef.current = true;
    onSubmittingChange(true);
    form.clearErrors('root');
    try {
      await send(input);
    } finally {
      entryRef.current = false;
      onSubmittingChange(false);
    }
  }

  const onSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    if (entryRef.current) return;
    entryRef.current = true;
    onSubmittingChange(true);
    try {
      await validatedSubmit(event);
    } finally {
      entryRef.current = false;
      onSubmittingChange(false);
    }
  };

  // While the result is unknown, the explanation above the form says it instead of the generic failure.
  const rootError =
    outcome.unknown && form.formState.errors.root?.type === 'failed'
      ? undefined
      : form.formState.errors.root;
  return (
    <div className='flex flex-col gap-4'>
      {changed ? (
        <Alert variant='destructive'>
          <AlertCircleIcon />
          <AlertDescription>
            {t('companyServices.form.changed')}
          </AlertDescription>
        </Alert>
      ) : null}
      <FeedbackForm
        id={FORM_ID}
        noValidate
        submitting={form.formState.isSubmitting}
        values={form.getValues}
        savedValues={saved}
        validationErrors={form.formState.errors}
        error={rootError}
        errorContent={
          rootError?.type === 'sessionExpired' ? (
            <SessionExpiredAlert inline />
          ) : (
            rootError?.message
          )
        }
        onSubmit={(event) => onSubmit(event)}
      >
        <FieldGroup className={FIELD_GRID}>
          <UnknownOutcome
            outcome={outcome}
            onResend={(input) => void resend(input)}
            check={async (original) => {
              reloadServices();
              reloadCompany();
              if (!original) return 'unclear';
              const { input } = original;
              if (record) {
                const { data } = await api.request<{ data: CompanyService }>({
                  path: `companyServices/${encodeURIComponent(record.id)}`,
                });
                if (data.version === input.version) return 'notFound';
                return (input.serviceId ?? data.serviceId) === data.serviceId &&
                  (input.startDate ?? data.startDate) === data.startDate &&
                  (input.endDate ?? data.endDate) === data.endDate
                  ? 'found'
                  : 'unclear';
              }
              const { data } = await api.request<{ data: CompanyService[] }>({
                path: `companies/${encodeURIComponent(company.id)}/services`,
              });
              // Terms of one service never overlap, so this one is there or it is not.
              return data.some(
                (term) =>
                  term.serviceId === input.serviceId &&
                  term.startDate === input.startDate &&
                  term.endDate === input.endDate,
              )
                ? 'found'
                : 'notFound';
            }}
            onReleased={(result) => {
              // The person saw it on the company's Services tab: the dialog's work is done.
              if (result === 'committed') void close();
            }}
          />
          <Controller
            control={form.control}
            name='serviceId'
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid} data-wide>
                <FieldLabel htmlFor={`${FORM_ID}-service`}>
                  {t('companyServices.field.service')}
                  <RequiredMark />
                </FieldLabel>
                <Select
                  items={items}
                  value={field.value || null}
                  onValueChange={(value: string | null) => {
                    if (value) field.onChange(value);
                  }}
                >
                  <SelectTrigger
                    ref={field.ref}
                    id={`${FORM_ID}-service`}
                    data-field-path='serviceId'
                    className='w-full'
                    aria-invalid={fieldState.invalid}
                    onBlur={field.onBlur}
                  >
                    <SelectValue
                      placeholder={t('companyServices.form.servicePlaceholder')}
                    />
                  </SelectTrigger>
                  <SelectContent className={SELECT_CONTENT}>
                    <SelectGroup>
                      {items.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name='startDate'
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`${FORM_ID}-start`}>
                  {t('companyServices.field.startDate')}
                  <RequiredMark />
                </FieldLabel>
                <DatePicker
                  id={`${FORM_ID}-start`}
                  name='startDate'
                  className='w-full'
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  locale={dateLocale}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name='endDate'
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`${FORM_ID}-end`}>
                  {t('companyServices.field.endDate')}
                  <RequiredMark />
                </FieldLabel>
                <DatePicker
                  id={`${FORM_ID}-end`}
                  name='endDate'
                  className='w-full'
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  locale={dateLocale}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        </FieldGroup>
      </FeedbackForm>
    </div>
  );
}
