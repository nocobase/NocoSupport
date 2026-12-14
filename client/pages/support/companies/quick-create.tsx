import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Building2Icon } from 'lucide-react';
import { type KeyboardEvent, type ReactElement, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { InputGroupInput } from '#components/ui/input-group';
import { cn } from 'cn';

import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { NameCounter, NameInput } from '../name-input.js';
import {
  nameLimit,
  nameMaxLength,
  nameWidth,
  RECORD_NAME_MAX,
  SHORT_NAME_MAX,
} from '../name-width.js';
import { personMark } from '../option-marks.js';
import {
  QUICK_CREATE_TITLE,
  QuickCreateFrame,
  QuickCreateRow,
} from '../quick-create-row.js';
import { RegionPicker } from '../region-picker.js';
import { RemotePicker } from '../remote-picker.js';
import type { Named } from '../types.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import { COMPANY_TYPES, INDUSTRIES } from '../values.js';

const FORM_ID = 'company-quick-create';

/** What the New row had, handed to the full create dialog as its starting values (router state `draft`). */
export interface CompanyDraft {
  readonly name: string;
  readonly shortName: string;
  readonly type: string | null;
  readonly industry: string | null;
  readonly owner: Named | null;
}

interface NewCompanyInput {
  readonly name: string;
  readonly shortName: string | null;
  readonly type: string | null;
  readonly industry: string | null;
  readonly ownerId: string;
}

/**
 * New company at the head of the list, as New task heads the tasks: clicked, the row opens in place for the name, the
 * short name, the type, the industry and the owner, and Enter in the name creates it, ready for the next one. The rest
 * of a company's particulars are set on its page.
 */
export function QuickCreateCompany({
  onChanged,
}: {
  /** A company may have been created: the list reads again. */
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Each new company starts from a fresh form.
  const [round, setRound] = useState(0);
  if (!open)
    return (
      <QuickCreateRow
        label={t('companies.create.action')}
        onOpen={() => setOpen(true)}
      />
    );
  return (
    <QuickCreateCompanyForm
      key={round}
      onChanged={onChanged}
      onCreated={() => setRound((current) => current + 1)}
      onClose={() => setOpen(false)}
    />
  );
}

function QuickCreateCompanyForm({
  onChanged,
  onCreated,
  onClose,
}: {
  readonly onChanged: () => void;
  readonly onCreated: () => void;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useAuthentication();
  const outcome = usePendingOutcome<NewCompanyInput>(
    `${session?.user.id}:support:${FORM_ID}`,
  );
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [type, setType] = useState<string | null>(null);
  const [industry, setIndustry] = useState<string | null>(null);
  // Everyone starts as the owner of what they create (design §2), until they pick another.
  const [picked, setPicked] = useState<{ readonly owner: Named | null }>();
  const me = session
    ? { id: session.user.id, name: session.user.name ?? '' }
    : null;
  const owner = picked ? picked.owner : me;
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const showError = (message: string): void => {
    toaster.show({ type: 'error', title: message });
  };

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
    const draft: CompanyDraft = { name, shortName, type, industry, owner };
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
    if (nameWidth(shortName.trim()) > SHORT_NAME_MAX) {
      showError(t('support.nameTooLong', nameLimit(SHORT_NAME_MAX)));
      document.getElementById(`${FORM_ID}-short-name`)?.focus();
      return;
    }
    if (!owner) {
      showError(t('companies.form.ownerRequired'));
      return;
    }
    const json: NewCompanyInput = {
      name: shown,
      shortName: shortName.trim() || null,
      type,
      industry,
      ownerId: owner.id,
    };
    if (JSON.stringify(outcome.original?.input) !== JSON.stringify(json))
      letGoOfUnknown();
    setSaving(true);
    try {
      const created = await outcome.run(json, (key) =>
        api.request<{ data: { readonly name: string } }>({
          path: 'companies',
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (created === undefined) return;
      toaster.show({
        type: 'success',
        title: t('companies.create.success', { name: created.data.name }),
      });
      onCreated();
    } catch (error: unknown) {
      const fields = violatedFields(error);
      const status = statusOf(error);
      if (reasonOf(error) === 'OWNER_INVALID' || fields.includes('ownerId'))
        showError(t('support.ownerInvalid'));
      else if (fields.includes('name'))
        showError(t('support.nameTooLong', nameLimit(RECORD_NAME_MAX)));
      else if (fields.includes('shortName'))
        showError(t('support.nameTooLong', nameLimit(SHORT_NAME_MAX)));
      else if (status === 401) showError(t('status.sessionExpired'));
      else if (status === 403) showError(t('support.error.forbidden'));
      else showError(t('companies.form.createFailed'));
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
      // Only a name is little to lose; with more chosen, Cancel says so on purpose.
      if (!shortName.trim() && !type && !industry && !picked) close();
    }
  }

  return (
    <QuickCreateFrame
      label={t('companies.create.title')}
      mark={
        <Building2Icon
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
            aria-label={t('companies.fields.name')}
            aria-describedby={`${FORM_ID}-name-count`}
            placeholder={t('companies.quickCreate.placeholder')}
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
          {/* Held to its width as in the full form; with no label to carry the counter, it shows at the field's end. */}
          <NameInput
            id={`${FORM_ID}-short-name`}
            value={shortName}
            max={SHORT_NAME_MAX}
            counterInside
            autoComplete='off'
            aria-label={t('companies.fields.shortName')}
            placeholder={t('companies.quickCreate.shortNamePlaceholder')}
            className='w-full sm:w-60'
            onChange={(event) => setShortName(event.target.value)}
          />
          <Choice
            id={`${FORM_ID}-type`}
            label={t('companies.fields.type')}
            items={COMPANY_TYPES.map((value) => ({
              value,
              label: t(`companies.type.${value}`),
            }))}
            value={type}
            onChange={setType}
          />
          <Choice
            id={`${FORM_ID}-industry`}
            label={t('companies.fields.industry')}
            items={INDUSTRIES.map((value) => ({
              value,
              label: t(`companies.industry.${value}`),
            }))}
            value={industry}
            onChange={setIndustry}
          />
          <div className='w-full sm:w-44'>
            <label htmlFor={`${FORM_ID}-owner`} className='sr-only'>
              {t('companies.fields.owner')}
            </label>
            <RemotePicker
              id={`${FORM_ID}-owner`}
              name='owner'
              path='supportAssignees'
              mark={personMark}
              value={owner}
              placeholder={t('companies.form.ownerPlaceholder')}
              onChange={(value) => setPicked({ owner: value })}
            />
          </div>
        </>
      }
      saving={saving}
      onMore={more}
      onCancel={close}
      onCreate={() => void create()}
    />
  );
}

/** A choice of a fixed list named by its placeholder, filtered as it is typed, cleared by its clear button. */
function Choice({
  id,
  label,
  items,
  value,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly items: readonly { readonly value: string; readonly label: string }[];
  readonly value: string | null;
  readonly onChange: (value: string | null) => void;
}): ReactElement {
  return (
    <div className='w-full sm:w-40'>
      <label htmlFor={id} className='sr-only'>
        {label}
      </label>
      <RegionPicker
        id={id}
        options={items}
        value={value}
        placeholder={label}
        onChange={onChange}
      />
    </div>
  );
}
