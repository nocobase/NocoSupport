import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { ContactIcon } from 'lucide-react';
import { type KeyboardEvent, type ReactElement, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { z } from 'zod';

import { Input } from '#components/ui/input';
import { InputGroupInput } from '#components/ui/input-group';
import { cn } from 'cn';

import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { NameCounter } from '../name-input.js';
import {
  nameLimit,
  nameMaxLength,
  nameWidth,
  RECORD_NAME_MAX,
} from '../name-width.js';
import { companyMark } from '../option-marks.js';
import {
  QUICK_CREATE_TITLE,
  QuickCreateFrame,
  QuickCreateRow,
} from '../quick-create-row.js';
import { RemotePicker } from '../remote-picker.js';
import type { Named } from '../types.js';
import { usePendingOutcome } from '../use-pending-outcome.js';

const FORM_ID = 'contact-quick-create';
const emailFormat = z.email();

/** What the New row had, handed to the full create dialog as its starting values (router state `draft`). */
export interface ContactDraft {
  readonly name: string;
  /** As the company picker gave it, with the company's owner. */
  readonly company: Named | null;
  readonly email: string;
  readonly phone: string;
  readonly jobTitle: string;
}

interface NewContactInput {
  readonly name: string;
  readonly companyId: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly jobTitle: string | null;
  readonly gender: 'unknown';
  readonly primary: false;
  readonly portalAccess: false;
}

/**
 * New contact at the head of the list, as New task heads the tasks: clicked, the row opens in place for the name, the
 * company, the email, the phone and the job title, and Enter in the name creates it, ready for the next one. The owner
 * is the company's, as the server chooses; portal access and the rest are set on the contact's page.
 */
export function QuickCreateContact({
  onChanged,
  company: fixedCompany,
}: {
  /** A contact may have been created: the list reads again. */
  readonly onChanged: () => void;
  /** On a company's own page: every new contact is the company's, and the row asks no company. */
  readonly company?: Named;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Each new contact starts from a fresh form, at the company of the one before.
  const [round, setRound] = useState<{
    readonly key: number;
    readonly company: Named | null;
  }>({ key: 0, company: fixedCompany ?? null });
  if (!open)
    return (
      <QuickCreateRow
        label={t('contacts.create.action')}
        onOpen={() => setOpen(true)}
      />
    );
  return (
    <QuickCreateContactForm
      key={round.key}
      company={round.company}
      companyFixed={Boolean(fixedCompany)}
      onChanged={onChanged}
      onCreated={(company) =>
        setRound((current) => ({ key: current.key + 1, company }))
      }
      onClose={() => setOpen(false)}
    />
  );
}

function QuickCreateContactForm({
  company: initialCompany,
  companyFixed,
  onChanged,
  onCreated,
  onClose,
}: {
  readonly company: Named | null;
  readonly companyFixed: boolean;
  readonly onChanged: () => void;
  readonly onCreated: (company: Named | null) => void;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useAuthentication();
  const outcome = usePendingOutcome<NewContactInput>(
    `${session?.user.id}:support:${FORM_ID}`,
  );
  const [name, setName] = useState('');
  const [company, setCompany] = useState<Named | null>(initialCompany);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const showError = (message: string): void => {
    toaster.show({ type: 'error', title: message });
  };
  const focus = (field: string): void =>
    document.getElementById(`${FORM_ID}-${field}`)?.focus();

  // A result left unknown holds its operation key for the same input, which Enter sends again safely; anything changed,
  // or leaving, is a new operation.
  function letGoOfUnknown(): void {
    if (outcome.unknown) outcome.release('not-committed');
  }

  function close(): void {
    letGoOfUnknown();
    onClose();
  }

  // The full dialog, over the list, starting from what is written here; the row closes behind it.
  function more(): void {
    const draft: ContactDraft = { name, company, email, phone, jobTitle };
    close();
    void navigate(
      { pathname: 'new', search: location.search },
      { state: { draft } },
    );
  }

  async function create(): Promise<void> {
    const shown = name.trim();
    if (saving) return;
    if (!shown) {
      nameRef.current?.focus();
      return;
    }
    if (nameWidth(shown) > RECORD_NAME_MAX) {
      showError(t('support.nameTooLong', nameLimit(RECORD_NAME_MAX)));
      nameRef.current?.focus();
      return;
    }
    if (!company) {
      showError(t('contacts.form.companyRequired'));
      focus('company');
      return;
    }
    if (email.trim() && !emailFormat.safeParse(email.trim()).success) {
      showError(t('contacts.form.emailInvalid'));
      focus('email');
      return;
    }
    const json: NewContactInput = {
      name: shown,
      companyId: company.id,
      phone: phone.trim() || null,
      email: email.trim() || null,
      jobTitle: jobTitle.trim() || null,
      gender: 'unknown',
      primary: false,
      portalAccess: false,
    };
    if (JSON.stringify(outcome.original?.input) !== JSON.stringify(json))
      letGoOfUnknown();
    setSaving(true);
    try {
      const created = await outcome.run(json, (key) =>
        api.request<{ data: { readonly name: string } }>({
          path: 'contacts',
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (created === undefined) return;
      toaster.show({
        type: 'success',
        title: t('contacts.create.success', { name: created.data.name }),
      });
      onCreated(company);
    } catch (error: unknown) {
      const reason = reasonOf(error);
      const fields = violatedFields(error);
      const status = statusOf(error);
      if (reason === 'COMPANY_INACTIVE') {
        showError(t('contacts.form.companyInactive'));
        focus('company');
      } else if (reason === 'COMPANY_NOT_FOUND') {
        showError(t('contacts.form.companyNotFound'));
        focus('company');
      } else if (reason === 'EMAIL_TAKEN') {
        showError(t('contacts.form.emailTaken'));
        focus('email');
      } else if (reason === 'PHONE_INVALID' || fields.includes('phone')) {
        showError(t('contacts.form.phoneInvalid'));
        focus('phone');
      } else if (fields.includes('email')) {
        showError(t('contacts.form.emailInvalid'));
        focus('email');
      } else if (fields.includes('jobTitle')) {
        showError(t('support.tooLong', { max: 255 }));
        focus('job-title');
      } else if (fields.includes('name')) {
        showError(t('support.nameTooLong', nameLimit(RECORD_NAME_MAX)));
      } else if (status === 401) showError(t('status.sessionExpired'));
      else if (status === 403) showError(t('support.error.forbidden'));
      else showError(t('contacts.form.createFailed'));
    } finally {
      setSaving(false);
      onChanged();
      nameRef.current?.focus();
    }
  }

  function onNameKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    // Enter while an input method is composing picks its candidate; it does not send.
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      void create();
    } else if (event.key === 'Escape') {
      // Only a name is little to lose; with more written, Cancel says so on purpose.
      if (
        !email.trim() &&
        !phone.trim() &&
        !jobTitle.trim() &&
        company === initialCompany
      )
        close();
    }
  }

  // Each of the other fields creates on Enter too, once there is a name.
  const onFieldKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing || event.key !== 'Enter') return;
    event.preventDefault();
    void create();
  };

  return (
    <QuickCreateFrame
      label={t('contacts.create.title')}
      mark={
        <ContactIcon
          aria-hidden
          className='size-4 shrink-0 text-muted-foreground'
        />
      }
      title={
        <>
          <InputGroupInput
            ref={nameRef}
            autoFocus
            value={name}
            maxLength={nameMaxLength(RECORD_NAME_MAX, 255)}
            aria-label={t('contacts.fields.name')}
            aria-describedby={`${FORM_ID}-name-count`}
            placeholder={t('contacts.quickCreate.placeholder')}
            className={cn(QUICK_CREATE_TITLE, 'h-auto w-auto px-0 py-0')}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={onNameKeyDown}
          />
          <NameCounter
            id={`${FORM_ID}-name-count`}
            max={RECORD_NAME_MAX}
            value={name}
          />
        </>
      }
      fields={
        <>
          <div className={companyFixed ? 'hidden' : 'w-full sm:w-52'}>
            <label htmlFor={`${FORM_ID}-company`} className='sr-only'>
              {t('contacts.fields.company')}
            </label>
            <RemotePicker
              id={`${FORM_ID}-company`}
              name='company'
              path='companyOptions'
              mark={companyMark}
              value={company}
              // Named as its column is, as the other fields of the row are.
              placeholder={t('contacts.fields.company')}
              onChange={setCompany}
            />
          </div>
          <Input
            id={`${FORM_ID}-email`}
            type='email'
            value={email}
            maxLength={320}
            autoComplete='off'
            aria-label={t('contacts.fields.email')}
            placeholder={t('contacts.fields.email')}
            className='w-full sm:w-52'
            onChange={(event) => setEmail(event.target.value)}
            onKeyDown={onFieldKeyDown}
          />
          <Input
            id={`${FORM_ID}-phone`}
            type='tel'
            value={phone}
            maxLength={64}
            autoComplete='off'
            aria-label={t('contacts.fields.phone')}
            placeholder={t('contacts.fields.phone')}
            className='w-full sm:w-48'
            onChange={(event) => setPhone(event.target.value)}
            onKeyDown={onFieldKeyDown}
          />
          <Input
            id={`${FORM_ID}-job-title`}
            value={jobTitle}
            maxLength={255}
            autoComplete='off'
            aria-label={t('contacts.fields.jobTitle')}
            placeholder={t('contacts.fields.jobTitle')}
            className='w-full sm:w-48'
            onChange={(event) => setJobTitle(event.target.value)}
            onKeyDown={onFieldKeyDown}
          />
        </>
      }
      saving={saving}
      onMore={more}
      onCancel={close}
      onCreate={() => void create()}
    />
  );
}
