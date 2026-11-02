import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback } from 'react';

import {
  PropertyCard,
  PropertyLink,
  PropertyLongText,
  PropertyRow,
  PropertySelect,
  PropertyText,
} from '#components/property-fields';

import { CompanyStatusBadge } from '../../badges.js';
import { InlineSwitch, RowError, RowLabel } from '../../inline-fields.js';
import type { Company, CompanyDetail } from '../../types.js';
import {
  useAssigneeOptions,
  useCopyToast,
} from '../../use-assignee-options.js';
import { useInlineSave } from '../../use-inline-save.js';
import { usePropertyLabels } from '../../use-property-labels.js';
import { useRegions } from '../../use-regions.js';
import {
  COMPANY_STATUSES,
  COMPANY_TYPES,
  EMPLOYEE_RANGES,
  INDUSTRIES,
  isOneOf,
} from '../../values.js';

const ID = 'company-card';

/**
 * The company's particulars beside its tabs (guideline T2.5): plain text, edited in place on a double-click when the
 * company says the viewer may (`can.edit`), each field saved on its own (design I-6).
 */
export function CompanyCard({
  company,
  onSaved,
  onNotFound,
}: {
  readonly company: CompanyDetail;
  /** The record the endpoint answered; the page merges it into the detail it holds. */
  readonly onSaved: (company: Company) => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const labels = usePropertyLabels();
  const regions = useRegions();
  const onCopy = useCopyToast();

  const fieldMessage = useCallback(
    (field: string, reason: string | undefined): string => {
      if (reason === 'OWNER_INVALID' || field === 'ownerId')
        return t('support.ownerInvalid');
      if (reason === 'COUNTRY_INVALID' || field === 'country')
        return t('companies.form.countryInvalid');
      if (field === 'website') return t('companies.form.websiteInvalid');
      if (field === 'name') return t('companies.form.nameRequired');
      if (field === 'shortName') return t('support.tooLong', { max: 64 });
      if (field === 'address') return t('support.tooLong', { max: 255 });
      if (field === 'description') return t('support.tooLong', { max: 30000 });
      return t('support.tooLong', { max: 100 });
    },
    [t],
  );
  const { saving, errors, denied, save } = useInlineSave<Company>({
    path: `companies/${encodeURIComponent(company.id)}`,
    record: company,
    onSaved: useCallback((record: Company) => onSaved(record), [onSaved]),
    onNotFound,
    fieldMessage,
  });
  const editable = company.can.edit && !denied;
  const ownerOptions = useAssigneeOptions(editable, company.owner);

  const options = <T extends string>(
    values: readonly T[],
    label: (value: T) => string,
  ) => values.map((value) => ({ value, label: label(value) }));

  return (
    <PropertyCard
      title={t('companies.detail.card')}
      variant='inline'
      // The page's side column holds only this, so it needs no frame of its own.
      framed={false}
      labels={labels}
    >
      <PropertyRow
        htmlFor={`${ID}-name`}
        label={
          <RowLabel saving={saving === 'name'}>
            {t('companies.fields.name')}
          </RowLabel>
        }
      >
        <PropertyText
          id={`${ID}-name`}
          aria-label={t('companies.fields.name')}
          value={company.name}
          disabled={!editable}
          error={errors.name}
          onChange={(value) => save('name', value ?? '')}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-short-name`}
        label={
          <RowLabel saving={saving === 'shortName'}>
            {t('companies.fields.shortName')}
          </RowLabel>
        }
      >
        <PropertyText
          id={`${ID}-short-name`}
          aria-label={t('companies.fields.shortName')}
          value={company.shortName}
          disabled={!editable}
          error={errors.shortName}
          onChange={(value) => save('shortName', value)}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-owner`}
        label={
          <RowLabel saving={saving === 'ownerId'}>
            {t('companies.fields.owner')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-owner`}
          aria-label={t('companies.fields.owner')}
          options={ownerOptions}
          value={company.ownerId}
          disabled={!editable}
          onChange={(value) => {
            if (value) void save('ownerId', value);
          }}
        />
        <RowError message={errors.ownerId} />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-status`}
        label={
          <RowLabel saving={saving === 'status'}>
            {t('companies.fields.status')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-status`}
          aria-label={t('companies.fields.status')}
          options={options(COMPANY_STATUSES, (value) =>
            t(`companies.status.${value}`),
          )}
          value={company.status}
          disabled={!editable}
          renderValue={(value) =>
            isOneOf(COMPANY_STATUSES, value) ? (
              <CompanyStatusBadge status={value} />
            ) : (
              value
            )
          }
          onChange={(value) => {
            if (value) void save('status', value);
          }}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-type`}
        label={
          <RowLabel saving={saving === 'type'}>
            {t('companies.fields.type')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-type`}
          aria-label={t('companies.fields.type')}
          options={options(COMPANY_TYPES, (value) =>
            t(`companies.type.${value}`),
          )}
          noneLabel={t('support.none')}
          value={company.type}
          disabled={!editable}
          onChange={(value) => void save('type', value)}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-industry`}
        label={
          <RowLabel saving={saving === 'industry'}>
            {t('companies.fields.industry')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-industry`}
          aria-label={t('companies.fields.industry')}
          options={options(INDUSTRIES, (value) =>
            t(`companies.industry.${value}`),
          )}
          noneLabel={t('support.none')}
          value={company.industry}
          disabled={!editable}
          onChange={(value) => void save('industry', value)}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-country`}
        label={
          <RowLabel saving={saving === 'country'}>
            {t('companies.fields.country')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-country`}
          aria-label={t('companies.fields.country')}
          options={regions.options}
          noneLabel={t('support.none')}
          value={company.country}
          disabled={!editable}
          onChange={(value) => void save('country', value)}
        />
        <RowError message={errors.country} />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-state`}
        label={
          <RowLabel saving={saving === 'state'}>
            {t('companies.fields.state')}
          </RowLabel>
        }
      >
        <PropertyText
          id={`${ID}-state`}
          aria-label={t('companies.fields.state')}
          value={company.state}
          disabled={!editable}
          error={errors.state}
          onChange={(value) => save('state', value)}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-city`}
        label={
          <RowLabel saving={saving === 'city'}>
            {t('companies.fields.city')}
          </RowLabel>
        }
      >
        <PropertyText
          id={`${ID}-city`}
          aria-label={t('companies.fields.city')}
          value={company.city}
          disabled={!editable}
          error={errors.city}
          onChange={(value) => save('city', value)}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-address`}
        copyable
        onCopy={onCopy}
        label={
          <RowLabel saving={saving === 'address'}>
            {t('companies.fields.address')}
          </RowLabel>
        }
      >
        <PropertyText
          id={`${ID}-address`}
          aria-label={t('companies.fields.address')}
          value={company.address}
          disabled={!editable}
          error={errors.address}
          onChange={(value) => save('address', value)}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-website`}
        copyable
        onCopy={onCopy}
        label={
          <RowLabel saving={saving === 'website'}>
            {t('companies.fields.website')}
          </RowLabel>
        }
      >
        <PropertyLink
          id={`${ID}-website`}
          label={t('companies.fields.website')}
          value={company.website}
          disabled={!editable}
          error={errors.website}
          onChange={(value) => save('website', value)}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-employees`}
        label={
          <RowLabel saving={saving === 'employees'}>
            {t('companies.fields.employees')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-employees`}
          aria-label={t('companies.fields.employees')}
          options={options(EMPLOYEE_RANGES, (value) =>
            t(`companies.employees.${value}`),
          )}
          noneLabel={t('support.none')}
          value={company.employees}
          disabled={!editable}
          onChange={(value) => void save('employees', value)}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-share-tickets`}
        label={
          <RowLabel saving={saving === 'shareTickets'}>
            {t('companies.fields.shareTickets')}
          </RowLabel>
        }
      >
        <InlineSwitch
          id={`${ID}-share-tickets`}
          label={t('companies.fields.shareTickets')}
          checked={company.shareTickets}
          editable={editable}
          onSave={(checked) => save('shareTickets', checked)}
        />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-description`}
        label={
          <RowLabel saving={saving === 'description'}>
            {t('companies.fields.description')}
          </RowLabel>
        }
      >
        <PropertyLongText
          id={`${ID}-description`}
          label={t('companies.fields.description')}
          value={company.description}
          disabled={!editable}
          maxLength={30000}
          onChange={(value) => void save('description', value)}
        />
        <RowError message={errors.description} />
      </PropertyRow>
    </PropertyCard>
  );
}
