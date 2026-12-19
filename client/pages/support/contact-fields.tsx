import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import { FieldLabel } from '#components/ui/field';
import { Input } from '#components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '#components/ui/toggle-group';

import { companyMark, personMark } from './option-marks.js';
import { RemotePicker } from './remote-picker.js';
import { RequiredMark } from './required-mark.js';
import type { Named } from './types.js';

// A contact's fields in a two-column form of labels beside controls, as the pending mail drawer and a web form
// request's drawer make a ticket for someone: each renders two grid cells, its label and its control.

/**
 * What the form shows but does not take: a field that cannot be edited, as the fields around it look, with a note under
 * it when there is one. Two grid cells.
 */
function ReadOnlyField({
  id,
  label,
  value,
  children,
}: {
  id: string;
  label: string;
  value: string;
  children?: ReactNode;
}): ReactElement {
  return (
    <>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className='flex min-w-0 flex-col gap-1.5'>
        <Input id={id} value={value} readOnly disabled />
        {children}
      </div>
    </>
  );
}

/** A contact's detail: shown when it has one, otherwise a box to add it on claiming. Two grid cells. */
function ContactDetail({
  id,
  label,
  known,
  value,
  onChange,
  disabled,
  type = 'text',
}: {
  id: string;
  label: string;
  known: string | null;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  type?: string;
}): ReactElement {
  return known ? (
    <ReadOnlyField id={id} label={label} value={known} />
  ) : (
    <>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      />
    </>
  );
}

/** Contact details that a claim may fill in. */
export type ContactChoice = Named & {
  email: string | null;
  phone: string | null;
  jobTitle?: string | null;
};

interface ClaimProps {
  source: 'mail' | 'form';
  known?: boolean;
  sender: string;
  busy: boolean;
  company: Named | null;
  setCompany: (value: Named | null) => void;
  contact: ContactChoice | null;
  setContact: (value: ContactChoice | null) => void;
  create: boolean;
  setCreate: (value: boolean) => void;
  name: string;
  setName: (value: string) => void;
  phone: string;
  setPhone: (value: string) => void;
  jobTitle: string;
  setJobTitle: (value: string) => void;
  otherAddress: boolean;
}

export function ContactClaimFields(props: ClaimProps) {
  const {
    source,
    company,
    setCompany,
    setContact,
    known,
    create,
    setCreate,
    busy,
  } = props;
  const { t } = useTranslation();
  const mail = source === 'mail';
  const companyId = mail ? 'mail-company' : 'form-request-company';
  const prefix = mail ? 'mail-contact' : 'form-request';
  const label = mail ? t('mail.contact') : t('formRequests.contact');
  return (
    <>
      <FieldLabel htmlFor={companyId}>
        {mail ? t('mail.company') : t('formRequests.chooseCompany')}
        <RequiredMark />
      </FieldLabel>
      {/* One grid cell: the picker also renders a hidden input. */}
      <div className='min-w-0'>
        <RemotePicker
          id={companyId}
          path='companyOptions'
          mark={companyMark}
          value={company}
          onChange={(value) => {
            setCompany(value);
            setContact(null);
          }}
          placeholder={
            mail
              ? t('mail.chooseCompany')
              : t('formRequests.chooseCompanyPlaceholder')
          }
          disabled={busy}
        />
      </div>
      <span className='flex items-center gap-2 text-sm font-medium'>
        {label}
        <RequiredMark />
      </span>
      {known ? null : (
        <ToggleGroup
          value={[create ? 'new' : 'existing']}
          aria-label={label}
          disabled={busy}
          onValueChange={(value: string[]) => {
            if (value[0] === 'new' || value[0] === 'existing')
              setCreate(value[0] === 'new');
          }}
          className='justify-self-start'
        >
          <ToggleGroupItem value='existing'>
            {t('mail.existingContact')}
          </ToggleGroupItem>
          <ToggleGroupItem value='new'>{t('mail.newContact')}</ToggleGroupItem>
        </ToggleGroup>
      )}

      <ContactPicker fields={props} prefix={prefix} label={label} />
      <ContactDetails fields={props} prefix={prefix} />
    </>
  );
}

function ContactPicker({
  fields,
  prefix,
  label,
}: {
  fields: ClaimProps;
  prefix: string;
  label: string;
}) {
  const {
    company,
    contact,
    setContact,
    setPhone,
    setJobTitle,
    name,
    setName,
    busy,
    source,
    create,
  } = fields;
  const { t } = useTranslation();
  const mail = source === 'mail';
  const contactId = mail ? 'mail-contact' : 'form-request-contact';
  return (
    <>
      {create ? (
        <>
          <FieldLabel htmlFor={`${prefix}-name`}>
            {mail ? t('mail.contactName') : t('formRequests.contactName')}
            <RequiredMark />
          </FieldLabel>
          <Input
            id={`${prefix}-name`}
            maxLength={mail ? undefined : 64}
            aria-required={mail ? 'true' : undefined}
            value={name}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
          />
        </>
      ) : (
        // Under the choice: the picker also renders a hidden input, which would take a cell of its own.
        <div className='min-w-0 sm:col-start-2'>
          <RemotePicker
            id={contactId}
            aria-label={label}
            path='ticketOptions/contacts'
            mark={personMark}
            query={{ companyId: company?.id ?? '' }}
            value={contact}
            onChange={(value) => {
              setContact(value as ContactChoice | null);
              setPhone('');
              setJobTitle('');
            }}
            placeholder={
              mail ? t('mail.chooseContact') : t('formRequests.chooseContact')
            }
            disabled={!company || busy}
          />
        </div>
      )}
    </>
  );
}

function ContactDetails({
  fields,
  prefix,
}: {
  fields: ClaimProps;
  prefix: string;
}) {
  const {
    sender,
    busy,
    create,
    contact,
    otherAddress,
    phone,
    setPhone,
    jobTitle,
    setJobTitle,
  } = fields;
  const { t } = useTranslation();
  if (!create && !contact) return null;
  const existing = create ? null : contact;
  return (
    <>
      <ReadOnlyField
        id={`${prefix}-email`}
        label={t('mail.email')}
        value={existing?.email || sender}
      >
        <AddressHint fields={fields} />
      </ReadOnlyField>
      {create || (contact && !otherAddress) ? (
        <>
          <ContactDetail
            id={`${prefix}-phone`}
            label={t('mail.phone')}
            known={existing?.phone ?? null}
            value={phone}
            onChange={setPhone}
            disabled={busy}
            type='tel'
          />
          <ContactDetail
            id={`${prefix}-job`}
            label={t('mail.jobTitle')}
            known={existing?.jobTitle ?? null}
            value={jobTitle}
            onChange={setJobTitle}
            disabled={busy}
          />
        </>
      ) : null}
    </>
  );
}

function AddressHint({ fields }: { fields: ClaimProps }) {
  const { otherAddress, sender, create, contact, source } = fields;
  const { t } = useTranslation();
  if (otherAddress)
    return (
      <p className='text-sm text-destructive'>
        {t('mail.otherAddress', { sender })}
      </p>
    );
  if (!create && contact && !contact.email)
    return (
      <p className='text-sm text-muted-foreground'>{t('mail.addedOnClaim')}</p>
    );
  if (source === 'mail') return null;
  return (
    <p className='text-sm text-muted-foreground'>
      {t('formRequests.decideHint', { email: sender })}
    </p>
  );
}
