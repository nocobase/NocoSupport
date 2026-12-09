import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router';

import {
  PropertyCard,
  PropertyRow,
  PropertySelect,
  PropertyText,
} from '#components/property-fields';
import { Button } from '#components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';

import { CompanyLogo } from '../companies/company-logo.js';
import { EmptyValue } from '../empty-value.js';
import { TicketChannelIcon } from '../tickets/channel.js';
import { TICKET_SOURCES, type TicketSource } from '../tickets/types.js';

import { PersonName } from '../initial-avatar.js';
import { withPersonMarks } from '../option-marks.js';
import { RowError, RowLabel } from '../inline-fields.js';
import type { ChannelPerson, Contact, ContactDetail, Named } from '../types.js';
import { RemotePicker } from '../remote-picker.js';
import { useAssigneeOptions, useCopyToast } from '../use-assignee-options.js';
import { NameCounter } from '../name-input.js';
import { nameLimit, nameMaxLength, RECORD_NAME_MAX } from '../name-width.js';
import { useInlineSave } from '../use-inline-save.js';
import { usePropertyLabels } from '../use-property-labels.js';
import {
  type IssuedPassword,
  IssuedPasswordDialog,
  PortalAccessControl,
  PortalAccessNote,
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
    // As close as the cards of every side column (styles.css).
    <div className='flex flex-col gap-4'>
      <PropertyCard
        title={t('contacts.detail.card')}
        variant='inline'
        // The side column holds only these groups, so they need no frame of their own.
        framed={false}
        labels={labels}
      >
        {/* Fixed once created (design §2). Shown as a ticket's customer card shows it: the logo and the short name on
            one line, the full name under them when they differ. */}
        <PropertyRow label={t('contacts.fields.company')}>
          <span className='flex flex-col gap-1 py-1 break-words'>
            <span className='flex items-start gap-1.5'>
              {/* As tall as a line of the name, so it sits level with the first line however the name wraps. */}
              {contact.company ? (
                <CompanyLogo
                  company={contact.company}
                  size='sm'
                  className='size-5 [&_svg]:size-3'
                />
              ) : null}
              <span className='min-w-0'>
                {contact.company && companyTo ? (
                  <Link to={companyTo} className='hover:text-primary'>
                    {contact.company.shortName || contact.company.name}
                  </Link>
                ) : (
                  contact.company?.shortName ||
                  contact.company?.name || <EmptyValue />
                )}
              </span>
            </span>
            {contact.company?.shortName ? (
              <span className='text-xs text-muted-foreground'>
                {contact.company.name}
              </span>
            ) : null}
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
            // Copied far more often than changed: a click copies it, the pencil edits it.
            copyOnClick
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
            // Copied far more often than changed: a click copies it, the pencil edits it.
            copyOnClick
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
      {/* How the contact reaches support, under the particulars: the customer portal, and who they are in group
          channels. */}
      <PropertyCard
        title={t('contacts.detail.channels')}
        variant='inline'
        framed={false}
        labels={labels}
      >
        <PropertyRow
          htmlFor={`${ID}-portal`}
          label={
            <RowLabel saving={saving === 'portalAccess'}>
              <ChannelName source='portal'>
                {t('contacts.detail.portal')}
              </ChannelName>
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
        <PortalAccessNote contact={contact} />
        <ChannelPeople
          contact={contact}
          editable={editable}
          onSaved={onSaved}
        />
      </PropertyCard>
    </div>
  );
}

/** Who the contact is in group channels, a row each, let go with a click when the match was wrong. */
function ChannelPeople({
  contact,
  editable,
  onSaved,
}: {
  readonly contact: ContactDetail;
  readonly editable: boolean;
  readonly onSaved: (contact: Contact) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [busy, setBusy] = useState<string | null>(null);
  async function letGo(personId: string): Promise<void> {
    setBusy(personId);
    try {
      await api.request({
        path: `contacts/${encodeURIComponent(contact.id)}/channelPeople/${encodeURIComponent(personId)}`,
        method: 'DELETE',
      });
      toaster.show({ type: 'success', title: t('contacts.detail.letGoDone') });
      // The page shows the record handed back over what it loaded: hand it back without the one let go.
      onSaved({
        ...contact,
        channelPeople: contact.channelPeople?.filter(
          (person) => person.id !== personId,
        ),
      } as ContactDetail);
    } catch {
      toaster.show({ type: 'error', title: t('contacts.detail.letGoFailed') });
    } finally {
      setBusy(null);
    }
  }
  const [adding, setAdding] = useState<string | null>(null);
  async function match(provider: string, picked: Named): Promise<void> {
    setBusy(provider);
    try {
      const { data } = await api.request<{ data: ChannelPerson }>({
        path: `contacts/${encodeURIComponent(contact.id)}/channelPeople`,
        method: 'POST',
        json: { provider, senderId: picked.id },
      });
      toaster.show({ type: 'success', title: t('contacts.detail.matched') });
      setAdding(null);
      onSaved({
        ...contact,
        channelPeople: [...(contact.channelPeople ?? []), data],
      } as ContactDetail);
    } catch {
      toaster.show({ type: 'error', title: t('contacts.detail.matchFailed') });
    } finally {
      setBusy(null);
    }
  }
  const matched = new Set(
    (contact.channelPeople ?? []).map((person) => person.provider),
  );
  // Every channel that is on has a row, matched or not, so someone there can be matched to the contact by hand.
  const unmatched = (contact.channelsOn ?? []).filter(
    (provider) => !matched.has(provider),
  );
  const channelLabel = (provider: string) => (
    <ChannelName source={provider as TicketSource}>
      {t(`tickets.source.${provider}`, { defaultValue: provider })}
    </ChannelName>
  );
  const unmatchedRow = (provider: string): ReactElement => (
    <PropertyRow key={provider} copyable={false} label={channelLabel(provider)}>
      {/* The row keeps its shape: the search opens under the link, as a picker of its own. */}
      <span className='flex items-center justify-end gap-3 py-1'>
        <span className='text-muted-foreground'>
          {t('contacts.detail.unmatched')}
        </span>
        {editable ? (
          <Popover
            open={adding === provider}
            onOpenChange={(open) => setAdding(open ? provider : null)}
          >
            <PopoverTrigger
              render={
                <Button
                  type='button'
                  variant='link'
                  size='sm'
                  className='h-auto shrink-0 p-0 text-muted-foreground hover:text-foreground hover:no-underline'
                  disabled={busy !== null}
                />
              }
            >
              {t('contacts.detail.match')}
            </PopoverTrigger>
            <PopoverContent align='end' className='w-64'>
              <RemotePicker
                aria-label={t('contacts.detail.matchPick')}
                path={`contacts/${encodeURIComponent(contact.id)}/channelCandidates/${provider}`}
                value={null}
                disabled={busy !== null}
                placeholder={t('contacts.detail.matchPick')}
                toOption={(row: {
                  id: string;
                  name: string;
                  group: string | null;
                  contact: Named | null;
                }) => {
                  // Two people of one name: the group each last wrote in tells them apart.
                  const name = row.group
                    ? t('contacts.detail.inGroup', {
                        name: row.name,
                        group: row.group,
                      })
                    : row.name;
                  return {
                    id: row.id,
                    name: row.contact
                      ? t('contacts.detail.matchedElsewhere', {
                          name,
                          contact: row.contact.name,
                        })
                      : name,
                  };
                }}
                onChange={(picked) => {
                  if (picked) void match(provider, picked);
                }}
              />
            </PopoverContent>
          </Popover>
        ) : null}
      </span>
    </PropertyRow>
  );
  const matchedRow = (person: ChannelPerson): ReactElement => (
    <PropertyRow
      key={person.id}
      // A name to read, and an action beside it: nothing to copy.
      copyable={false}
      label={channelLabel(person.provider)}
    >
      {/* On the label's line, as tall as it: the label's own padding, and an action that is a link, not a box. */}
      <span className='flex items-center justify-end gap-3 py-1'>
        <span className='min-w-0 truncate'>{person.name ?? '—'}</span>
        {editable ? (
          <Button
            type='button'
            variant='link'
            size='sm'
            className='h-auto shrink-0 p-0 text-muted-foreground hover:text-foreground hover:no-underline'
            disabled={busy !== null}
            onClick={() => void letGo(person.id)}
          >
            {t('contacts.detail.letGo')}
          </Button>
        ) : null}
      </span>
    </PropertyRow>
  );
  // Matched or not, in the order every list of channels follows (`TICKET_SOURCES`), a channel not among them last; the
  // sort is stable, so a channel's people keep the server's order.
  const orderOf = (provider: string) => {
    const index = (TICKET_SOURCES as readonly string[]).indexOf(provider);
    return index === -1 ? TICKET_SOURCES.length : index;
  };
  const rows = [
    ...unmatched.map((provider) => ({
      provider,
      node: unmatchedRow(provider),
    })),
    ...(contact.channelPeople ?? []).map((person) => ({
      provider: person.provider,
      node: matchedRow(person),
    })),
  ].sort((left, right) => orderOf(left.provider) - orderOf(right.provider));
  return <>{rows.map((row) => row.node)}</>;
}

/** A channel's name with its own mark before it, as the channels show themselves. */
function ChannelName({
  source,
  children,
}: {
  readonly source: TicketSource;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <span className='inline-flex items-center gap-1.5 whitespace-nowrap'>
      {/* In a ring, as at the top of a ticket. */}
      <span className='inline-flex size-5 shrink-0 items-center justify-center rounded-full border-[0.5px]'>
        <TicketChannelIcon source={source} colored className='size-3' />
      </span>
      {children}
    </span>
  );
}
