import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback, useRef } from 'react';
import { Link, type To } from 'react-router';

import {
  PropertyCard,
  PropertyLink,
  PropertyLongText,
  PropertyRow,
  PropertySelect,
  PropertyText,
} from '#components/property-fields';
import { cn } from 'cn';

import { CompanyStatusBadge } from '../../badges.js';
import { InlineSwitch, RowError, RowLabel } from '../../inline-fields.js';
import type { Company, CompanyDetail } from '../../types.js';
import {
  useAssigneeOptions,
  useCopyToast,
} from '../../use-assignee-options.js';
import { useInlineSave } from '../../use-inline-save.js';
import { usePropertyLabels } from '../../use-property-labels.js';
import {
  COMPANY_STATUSES,
  COMPANY_TYPES,
  EMPLOYEE_RANGES,
  INDUSTRIES,
  isOneOf,
} from '../../values.js';
import { InitialAvatar } from '../../initial-avatar.js';
import { NameCounter } from '../../name-input.js';
import {
  nameLimit,
  nameMaxLength,
  RECORD_NAME_MAX,
  SHORT_NAME_MAX,
} from '../../name-width.js';
import { LocationField } from './location-field.js';
import { RevenueField } from './revenue-field.js';

const ID = 'company-card';

/**
 * A LinkedIn address as its page's name ("acme" for linkedin.com/company/acme): the row already says LinkedIn, and the
 * name is what tells pages apart. Anything else shows as written.
 */
function linkedinLabel(value: string): string {
  try {
    const url = new URL(
      /^https?:\/\//iu.test(value) ? value : `https://${value}`,
    );
    const [, name] = url.pathname.split('/').filter(Boolean);
    return name ? decodeURIComponent(name) : value;
  } catch {
    return value;
  }
}

/**
 * The company's particulars beside its tabs (guideline T2.5): plain text, edited in place on a double-click when the
 * company says the viewer may (`can.edit`), each field saved on its own (design I-6), the location's parts together.
 * The customer portal's rows follow as a group of their own.
 */
export function CompanyCard({
  company,
  onSaved,
  onNotFound,
  contactsTo,
}: {
  readonly company: CompanyDetail;
  /** The company's Contacts tab, where the portal row's count leads. */
  readonly contactsTo: To;
  /** The record the endpoint answered; the page merges it into the detail it holds. */
  readonly onSaved: (company: Company) => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const labels = usePropertyLabels();
  const onCopy = useCopyToast();

  // The name last sent: a refused name is either empty or too long.
  const sentNameRef = useRef('');
  const fieldMessage = useCallback(
    (field: string, reason: string | undefined): string => {
      if (reason === 'OWNER_INVALID' || field === 'ownerId')
        return t('support.ownerInvalid');
      if (reason === 'COUNTRY_INVALID' || field === 'country')
        return t('companies.form.countryInvalid');
      if (reason === 'STATE_INVALID' || field === 'state')
        return t('companies.form.stateInvalid');
      if (field === 'website') return t('companies.form.websiteInvalid');
      if (reason === 'LINKEDIN_INVALID' || field === 'linkedin')
        return t('companies.form.linkedinInvalid');
      if (reason === 'CURRENCY_REQUIRED' || field === 'currency')
        return t('companies.form.currencyRequired');
      if (field === 'annualRevenue') return t('companies.form.revenueInvalid');
      if (field === 'name')
        return sentNameRef.current.trim()
          ? t('support.nameTooLong', nameLimit(RECORD_NAME_MAX))
          : t('companies.form.nameRequired');
      if (field === 'shortName')
        return t('support.nameTooLong', nameLimit(SHORT_NAME_MAX));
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
    <div className='flex flex-col gap-8'>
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
            // A company's full name is long and the side column narrow: it wraps while edited.
            multiline
            maxLength={nameMaxLength(RECORD_NAME_MAX, 255)}
            counter={(text) => (
              <NameCounter max={RECORD_NAME_MAX} value={text} />
            )}
            value={company.name}
            disabled={!editable}
            error={errors.name}
            onChange={(value) => {
              sentNameRef.current = value ?? '';
              return save('name', value ?? '');
            }}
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
            maxLength={nameMaxLength(SHORT_NAME_MAX)}
            counter={(text) => (
              <NameCounter max={SHORT_NAME_MAX} value={text} />
            )}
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
            // The owner beside their initial, as people show across the application.
            renderValue={(value) => {
              const name =
                ownerOptions.find((option) => option.value === value)?.label ??
                value;
              return (
                // A step below the small avatar, close to the name, so the initial marks the person without
                // outweighing the name beside it.
                <span className='flex min-w-0 items-center gap-1.5'>
                  <InitialAvatar
                    id={value}
                    name={name}
                    size='sm'
                    className='data-[size=sm]:size-5 [&_[data-slot=avatar-fallback]]:text-[0.625rem]'
                  />
                  <span className='truncate'>{name}</span>
                </span>
              );
            }}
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
          htmlFor={`${ID}-linkedin`}
          copyable
          onCopy={onCopy}
          label={
            <RowLabel saving={saving === 'linkedin'}>
              {t('companies.fields.linkedin')}
            </RowLabel>
          }
        >
          <PropertyLink
            id={`${ID}-linkedin`}
            label={t('companies.fields.linkedin')}
            value={company.linkedin}
            disabled={!editable}
            error={errors.linkedin}
            // The page's name ("acme") rather than the host every LinkedIn address shares.
            display={linkedinLabel}
            onChange={(value) => save('linkedin', value)}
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
          htmlFor={`${ID}-revenue`}
          copyable={false}
          label={
            <RowLabel saving={saving === 'annualRevenue'}>
              {t('companies.fields.annualRevenue')}
            </RowLabel>
          }
        >
          {/* The amount and its currency on one row, saved together (as NocoCRM shows an amount). */}
          <RevenueField
            id={`${ID}-revenue`}
            label={t('companies.fields.annualRevenue')}
            company={company}
            editable={editable}
            error={errors.annualRevenue}
            onSave={(values) => save('annualRevenue', null, { ...values })}
          />
        </PropertyRow>
        <PropertyRow
          htmlFor={`${ID}-location`}
          copyable
          onCopy={onCopy}
          label={
            <RowLabel saving={saving === 'location'}>
              {t('companies.fields.location')}
            </RowLabel>
          }
        >
          {/* Country, state, city and street address on one row, saved together (as NocoCRM shows a location). */}
          <LocationField
            id={`${ID}-location`}
            label={t('companies.fields.location')}
            company={company}
            editable={editable}
            error={errors.location}
            onSave={(values) => save('location', null, { ...values })}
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
      {/* The customer portal's own group under the particulars: who can sign in, and whether they see each other's
        tickets. */}
      <PropertyCard
        title={t('companies.fields.portal')}
        variant='inline'
        framed={false}
        labels={labels}
      >
        {typeof company.portalContactCount === 'number' ? (
          <PropertyRow
            label={
              <RowLabel saving={false}>
                {t('companies.fields.portalSignIn')}
              </RowLabel>
            }
            copyable={false}
          >
            <div className='py-1'>
              <Link
                to={contactsTo}
                className={cn(
                  'underline-offset-4 hover:underline',
                  company.portalContactCount === 0 && 'text-muted-foreground',
                )}
              >
                {t('companies.detail.portalPeople', {
                  count: company.portalContactCount,
                })}
              </Link>
            </div>
          </PropertyRow>
        ) : null}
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
      </PropertyCard>
    </div>
  );
}
