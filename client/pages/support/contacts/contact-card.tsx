import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback, useRef, useState } from 'react';
import { Link } from 'react-router';

import {
  PropertyCard,
  PropertyRow,
  PropertySelect,
  PropertyText,
} from '#components/property-fields';

import { EmptyValue } from '../empty-value.js';

import { PersonName } from '../initial-avatar.js';
import { withPersonMarks } from '../option-marks.js';
import { RowError, RowLabel } from '../inline-fields.js';
import type { Contact, ContactDetail, Named } from '../types.js';
import { useAssigneeOptions, useCopyToast } from '../use-assignee-options.js';
import { NameCounter } from '../name-input.js';
import { nameLimit, nameMaxLength, RECORD_NAME_MAX } from '../name-width.js';
import { useInlineSave } from '../use-inline-save.js';
import { usePropertyLabels } from '../use-property-labels.js';
import {
  type IssuedPassword,
  IssuedPasswordDialog,
  PortalAccessControl,
} from './portal-access.js';
import { GENDERS } from '../values.js';

const ID = 'contact-card';

/**
 * A contact's particulars, beside its tabs on its page and in its drawer: plain text edited in place, each field saved
 * on its own (design I-6); the primary switch, employment and the customer portal's access among them.
 */
export function ContactCard({
  contact,
  companyTo,
  onSaved,
  onNotFound,
}: {
  readonly contact: ContactDetail;
  /** Where the company's name leads; plain text without it. */
  readonly companyTo?: string;
  readonly onSaved: (contact: Contact) => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const labels = usePropertyLabels();
  const onCopy = useCopyToast();
  // Set while the primary switch is being turned on, so its success, and only its, raises the toast (design I-8).
  const pendingPrimaryRef = useRef(false);

  // The name last sent: a refused name is either empty or too long.
  const sentNameRef = useRef('');
  const fieldMessage = useCallback(
    (field: string, reason: string | undefined): string => {
      switch (reason) {
        case 'PHONE_INVALID':
          return t('contacts.form.phoneInvalid');
        case 'EMAIL_TAKEN':
          return t('contacts.form.emailTaken');
        case 'OWNER_INVALID':
          return t('support.ownerInvalid');
        case 'PORTAL_EMAIL_REQUIRED':
          return t('contacts.portal.needsEmail');
        case 'CONTACT_NOT_EMPLOYED':
          return t('contacts.portal.notEmployed');
        case 'COMPANY_INACTIVE':
          return t('contacts.portal.companyInactive');
        case 'PORTAL_EMAIL_TAKEN':
          return t('contacts.portal.emailTaken');
      }
      if (field === 'email') return t('contacts.form.emailInvalid');
      if (field === 'phone') return t('contacts.form.phoneInvalid');
      if (field === 'name')
        return sentNameRef.current.trim()
          ? t('support.nameTooLong', nameLimit(RECORD_NAME_MAX))
          : t('contacts.form.nameRequired');
      if (field === 'ownerId') return t('support.ownerInvalid');
      return t('support.tooLong', { max: 255 });
    },
    [t],
  );
  const [issued, setIssued] = useState<IssuedPassword | null>(null);
  const handleSaved = useCallback(
    (saved: Contact, response: unknown) => {
      // The one-time password is shown once and never kept with the record (portal design §3.7).
      const initialPassword = saved.portal?.initialPassword;
      const record: Contact =
        saved.portal && initialPassword
          ? {
              ...saved,
              portal: { ...saved.portal, initialPassword: undefined },
            }
          : saved;
      onSaved(record);
      if (initialPassword)
        setIssued({
          kind: 'created',
          name: record.name,
          email: record.email,
          password: initialPassword,
        });
      if (response && contact.portalAccess && !record.portalAccess)
        toaster.show({
          type: 'success',
          title: t('contacts.portal.disable.done', { name: record.name }),
        });
      // Made primary: say so, and name whoever stopped being the primary contact (design I-8).
      const previous =
        response &&
        typeof response === 'object' &&
        'previousPrimary' in response
          ? (response.previousPrimary as Named | null)
          : null;
      if (response && record.primary && pendingPrimaryRef.current) {
        toaster.show({
          type: 'success',
          title: previous
            ? t('contacts.primary.replaced', {
                name: record.name,
                previous: previous.name,
              })
            : t('contacts.primary.set', { name: record.name }),
        });
      }
      pendingPrimaryRef.current = false;
    },
    [onSaved, t, toaster, contact.portalAccess],
  );
  const { saving, errors, denied, save } = useInlineSave<Contact>({
    path: `contacts/${encodeURIComponent(contact.id)}`,
    record: contact,
    onSaved: handleSaved,
    onNotFound,
    fieldMessage,
  });
  const editable = contact.can.edit && !denied;
  const ownerOptions = useAssigneeOptions(editable, contact.owner);
  // Employed and primary read as Yes or No and change from the same list as the other values, not as switches.
  const yesNo = [
    { value: 'true', label: t('support.yes') },
    { value: 'false', label: t('support.no') },
  ];

  return (
    <div className='flex flex-col gap-6'>
      <PropertyCard
        title={t('contacts.detail.card')}
        variant='inline'
        // The side column holds only these groups, so they need no frame of their own.
        framed={false}
        labels={labels}
      >
        <PropertyRow label={t('contacts.fields.company')}>
          {/* Fixed once created (design §2). */}
          <span className='block py-1 break-words'>
            {contact.company && companyTo ? (
              <Link
                to={companyTo}
                className='underline-offset-4 hover:underline'
              >
                {contact.company.name}
              </Link>
            ) : (
              (contact.company?.name ?? <EmptyValue />)
            )}
          </span>
        </PropertyRow>
        <PropertyRow
          htmlFor={`${ID}-name`}
          label={
            <RowLabel saving={saving === 'name'}>
              {t('contacts.fields.name')}
            </RowLabel>
          }
        >
          <PropertyText
            id={`${ID}-name`}
            aria-label={t('contacts.fields.name')}
            maxLength={nameMaxLength(RECORD_NAME_MAX, 255)}
            counter={(text) => (
              <NameCounter max={RECORD_NAME_MAX} value={text} />
            )}
            value={contact.name}
            disabled={!editable}
            error={errors.name}
            onChange={(value) => {
              sentNameRef.current = value ?? '';
              return save('name', value ?? '');
            }}
          />
        </PropertyRow>
        <PropertyRow
          htmlFor={`${ID}-phone`}
          copyable
          onCopy={onCopy}
          label={
            <RowLabel saving={saving === 'phone'}>
              {t('contacts.fields.phone')}
            </RowLabel>
          }
        >
          <PropertyText
            id={`${ID}-phone`}
            aria-label={t('contacts.fields.phone')}
            value={contact.phone}
            disabled={!editable}
            error={errors.phone}
            onChange={(value) => save('phone', value)}
          />
        </PropertyRow>
        <PropertyRow
          htmlFor={`${ID}-email`}
          copyable
          onCopy={onCopy}
          label={
            <RowLabel saving={saving === 'email'}>
              {t('contacts.fields.email')}
            </RowLabel>
          }
        >
          <PropertyText
            id={`${ID}-email`}
            aria-label={t('contacts.fields.email')}
            value={contact.email}
            disabled={!editable}
            error={errors.email}
            onChange={(value) => save('email', value)}
          />
        </PropertyRow>
        <PropertyRow
          htmlFor={`${ID}-job-title`}
          label={
            <RowLabel saving={saving === 'jobTitle'}>
              {t('contacts.fields.jobTitle')}
            </RowLabel>
          }
        >
          <PropertyText
            id={`${ID}-job-title`}
            aria-label={t('contacts.fields.jobTitle')}
            value={contact.jobTitle}
            disabled={!editable}
            error={errors.jobTitle}
            onChange={(value) => save('jobTitle', value)}
          />
        </PropertyRow>
        <PropertyRow
          htmlFor={`${ID}-gender`}
          label={
            <RowLabel saving={saving === 'gender'}>
              {t('contacts.fields.gender')}
            </RowLabel>
          }
        >
          <PropertySelect
            id={`${ID}-gender`}
            aria-label={t('contacts.fields.gender')}
            options={GENDERS.map((value) => ({
              value,
              label: t(`contacts.gender.${value}`),
            }))}
            value={contact.gender}
            disabled={!editable}
            onChange={(value) => {
              if (value) void save('gender', value);
            }}
          />
        </PropertyRow>
        <PropertyRow
          htmlFor={`${ID}-employed`}
          label={
            <RowLabel saving={saving === 'employed'}>
              {t('contacts.fields.employed')}
            </RowLabel>
          }
        >
          <PropertySelect
            id={`${ID}-employed`}
            aria-label={t('contacts.fields.employed')}
            options={yesNo}
            value={String(contact.employed)}
            disabled={!editable}
            onChange={(value) => {
              if (value) void save('employed', value === 'true');
            }}
          />
        </PropertyRow>
        <PropertyRow
          htmlFor={`${ID}-primary`}
          label={
            <RowLabel saving={saving === 'primary'}>
              {t('contacts.fields.primary')}
            </RowLabel>
          }
        >
          <PropertySelect
            id={`${ID}-primary`}
            aria-label={t('contacts.fields.primary')}
            options={yesNo}
            value={String(contact.primary)}
            disabled={!editable}
            onChange={(value) => {
              if (!value) return;
              pendingPrimaryRef.current = value === 'true';
              void save('primary', value === 'true');
            }}
          />
        </PropertyRow>
        <PropertyRow
          htmlFor={`${ID}-owner`}
          label={
            <RowLabel saving={saving === 'ownerId'}>
              {t('contacts.fields.owner')}
            </RowLabel>
          }
        >
          <PropertySelect
            id={`${ID}-owner`}
            aria-label={t('contacts.fields.owner')}
            options={withPersonMarks(ownerOptions)}
            value={contact.ownerId}
            renderValue={(value) => (
              <PersonName
                id={value}
                name={
                  ownerOptions.find((option) => option.value === value)
                    ?.label ?? value
                }
              />
            )}
            disabled={!editable}
            onChange={(value) => {
              if (value) void save('ownerId', value);
            }}
          />
          <RowError message={errors.ownerId} />
        </PropertyRow>
      </PropertyCard>
      {/* The customer portal's own group under the particulars, as on the company page. */}
      <PropertyCard
        title={t('contacts.detail.portal')}
        variant='inline'
        framed={false}
        labels={labels}
      >
        <PropertyRow
          htmlFor={`${ID}-portal`}
          label={
            <RowLabel saving={saving === 'portalAccess'}>
              {t('contacts.detail.portalSignIn')}
            </RowLabel>
          }
        >
          <PortalAccessControl
            id={`${ID}-portal`}
            contact={contact}
            editable={editable}
            onSave={(checked) => save('portalAccess', checked)}
            onIssued={setIssued}
          />
          <RowError message={errors.portalAccess} />
          <IssuedPasswordDialog
            issued={issued}
            onClose={() => {
              setIssued(null);
              requestAnimationFrame(() =>
                document.getElementById(`${ID}-portal`)?.focus(),
              );
            }}
          />
        </PropertyRow>
      </PropertyCard>
    </div>
  );
}
