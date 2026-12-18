import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { ShieldCheckIcon } from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';

import { DatePicker } from '#components/date-picker';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';

import { reasonOf, statusOf } from '../errors.js';
import { QuickCreateFrame, QuickCreateRow } from '../quick-create-row.js';
import type { CompanyService, Named } from '../types.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { toDateOnly } from '../values.js';
import { useDateLocale } from '#hooks/use-date-locale';

const FORM_ID = 'company-service-quick-create';

interface NewServiceInput {
  readonly serviceId: string;
  readonly startDate: string;
  readonly endDate: string;
}

/**
 * Add service at the head of a company's Services tab, as New contact heads its Contacts: clicked, the row opens in
 * place for the service and its term, starting today, and Create adds it. No dialog.
 */
export function QuickCreateService({
  company,
  onChanged,
}: {
  readonly company: Named;
  /** A service may have been added: the tab and the company's count read again. */
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Each new service starts from a fresh form.
  const [round, setRound] = useState(0);
  if (!open)
    return (
      <QuickCreateRow
        label={t('companyServices.add')}
        onOpen={() => setOpen(true)}
      />
    );
  return (
    <QuickCreateServiceForm
      key={round}
      company={company}
      onChanged={onChanged}
      onCreated={() => setRound((current) => current + 1)}
      onClose={() => setOpen(false)}
    />
  );
}

function QuickCreateServiceForm({
  company,
  onChanged,
  onCreated,
  onClose,
}: {
  readonly company: Named;
  readonly onChanged: () => void;
  readonly onCreated: () => void;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const dateLocale = useDateLocale(locale);
  const api = useApiClient();
  const toaster = useToaster();
  const { session } = useAuthentication();
  const outcome = usePendingOutcome<NewServiceInput>(
    `${session?.user.id}:support:${FORM_ID}:${company.id}`,
  );
  // The services a company can be given: the enabled ones of the catalog, in catalog order.
  const [options, setOptions] = useState<readonly Named[]>();
  useEffect(() => {
    const controller = new AbortController();
    api
      .request<{ data: Named[] }>({
        path: 'serviceOptions',
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setOptions(data);
        },
        () => {
          if (!controller.signal.aborted) setOptions([]);
        },
      );
    return () => controller.abort();
  }, [api]);

  const [serviceId, setServiceId] = useState('');
  // A new term starts today by default, as in the full form.
  const [startDate, setStartDate] = useState<Date | undefined>(
    () => new Date(),
  );
  const [endDate, setEndDate] = useState<Date | undefined>();
  const [saving, setSaving] = useState(false);
  const showError = (message: string): void => {
    toaster.show({ type: 'error', title: message });
  };
  const focus = (field: string): void =>
    document.getElementById(`${FORM_ID}-${field}`)?.focus();

  function close(): void {
    if (outcome.unknown) outcome.release('not-committed');
    onClose();
  }

  async function create(): Promise<void> {
    if (saving) return;
    if (!serviceId) {
      showError(t('companyServices.form.serviceRequired'));
      focus('service');
      return;
    }
    if (!startDate) {
      showError(t('companyServices.form.startRequired'));
      focus('start');
      return;
    }
    if (!endDate) {
      showError(t('companyServices.form.endRequired'));
      focus('end');
      return;
    }
    if (endDate < startDate) {
      showError(t('companyServices.form.endBeforeStart'));
      focus('end');
      return;
    }
    const json: NewServiceInput = {
      serviceId,
      startDate: toDateOnly(startDate),
      endDate: toDateOnly(endDate),
    };
    if (
      outcome.unknown &&
      JSON.stringify(outcome.original?.input) !== JSON.stringify(json)
    )
      outcome.release('not-committed');
    setSaving(true);
    try {
      const created = await outcome.run(json, (key) =>
        api.request<{ data: CompanyService }>({
          path: `companies/${encodeURIComponent(company.id)}/services`,
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (created === undefined) return;
      const name =
        created.data.service?.name ??
        options?.find((option) => option.id === serviceId)?.name ??
        '';
      toaster.show({
        type: 'success',
        title: t('companyServices.added', { name }),
      });
      onCreated();
    } catch (error: unknown) {
      const reason = reasonOf(error);
      const status = statusOf(error);
      if (reason === 'END_BEFORE_START') {
        showError(t('companyServices.form.endBeforeStart'));
        focus('end');
      } else if (reason === 'SERVICE_TERM_OVERLAP') {
        showError(t('companyServices.form.termOverlap'));
        focus('start');
      } else if (reason === 'SERVICE_DISABLED') {
        showError(t('companyServices.form.serviceDisabled'));
        focus('service');
      } else if (reason === 'SERVICE_NOT_FOUND') {
        showError(t('support.error.notFound'));
        focus('service');
      } else if (reason === 'COMPANY_INACTIVE')
        showError(t('companyServices.form.companyInactive'));
      else if (status === 401) showError(t('status.sessionExpired'));
      else if (status === 403) showError(t('support.error.forbidden'));
      else showError(t('companyServices.form.addFailed'));
    } finally {
      setSaving(false);
      onChanged();
    }
  }

  const items = (options ?? []).map((option) => ({
    value: option.id,
    label: option.name,
  }));
  return (
    <QuickCreateFrame
      label={t('companyServices.addTitle')}
      mark={
        <ShieldCheckIcon
          aria-hidden
          className='size-4 shrink-0 text-muted-foreground'
        />
      }
      fields={
        <>
          <Select
            items={items}
            value={serviceId || null}
            onValueChange={(value) => setServiceId(value ?? '')}
            disabled={options === undefined}
          >
            <SelectTrigger
              id={`${FORM_ID}-service`}
              aria-label={t('companyServices.field.service')}
              className='w-full bg-background sm:w-64'
              autoFocus
            >
              <SelectValue
                placeholder={
                  options !== undefined && options.length === 0
                    ? t('companyServices.form.noOptions')
                    : t('companyServices.form.servicePlaceholder')
                }
              />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {items.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <DatePicker
            id={`${FORM_ID}-start`}
            name='startDate'
            className='w-full sm:w-40'
            // "Dec 9, 2026": the long form does not fit a row's field.
            dateFormat='PP'
            value={startDate}
            onChange={setStartDate}
            locale={dateLocale}
            placeholder={t('companyServices.field.startDate')}
          />
          <DatePicker
            id={`${FORM_ID}-end`}
            name='endDate'
            className='w-full sm:w-40'
            dateFormat='PP'
            value={endDate}
            onChange={setEndDate}
            locale={dateLocale}
            placeholder={t('companyServices.field.endDate')}
          />
        </>
      }
      saving={saving}
      onCancel={close}
      onCreate={() => void create()}
    />
  );
}
