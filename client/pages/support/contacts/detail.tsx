import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Outlet,
  useLocation,
  useOutlet,
  useOutletContext,
  useParams,
} from 'react-router';

import {
  PropertyCard,
  PropertyRow,
  PropertySelect,
  PropertyText,
} from '#components/property-fields';
import { RecordLink } from '#components/record-link';
import { RouteDrawer } from '#components/route-drawer';
import { Button } from '#components/ui/button';
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';
import { TicketIcon } from 'lucide-react';
import { useRouteOverlay } from '#components/use-route-overlay';

import { DeleteDialog } from '../delete-dialog.js';
import { statusOf } from '../errors.js';
import { InlineSwitch, RowError, RowLabel } from '../inline-fields.js';
import { LoadError } from '../load-error.js';
import { DetailSkeleton } from '../skeletons.js';
import { TicketStatusBadge } from '../badges.js';
import { useTicketFormat } from '../tickets/format.js';
import type { TicketSummary } from '../tickets/types.js';
import type {
  Contact,
  ContactDetail,
  ContactsOutletContext,
  Named,
} from '../types.js';
import { useAssigneeOptions, useCopyToast } from '../use-assignee-options.js';
import { useInlineSave } from '../use-inline-save.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { usePropertyLabels } from '../use-property-labels.js';
import {
  type IssuedPassword,
  IssuedPasswordDialog,
  PortalAccessControl,
} from './portal-access.js';
import { GENDERS } from '../values.js';

const ID = 'contact-card';

/**
 * Route `:contactId` under the contacts list and under a company's Contacts tab: the contact's drawer, over the view
 * that opened it (design I-5). Its particulars are edited in place (I-6); "Delete" sits at the bottom (T2.2).
 */
export default function ContactDrawerPage(): ReactElement {
  const { contactId = '' } = useParams();
  const child = useOutlet();
  const { reload } = useOutletContext<ContactsOutletContext>();
  // Back from a ticket opened from the drawer: focus its line in Recent tickets again, else the drawer itself (A6).
  const focusDrawer = useCallback(
    () => document.querySelector<HTMLElement>('[role="dialog"]')?.focus(),
    [],
  );
  useFocusOnReturn(child !== null, focusDrawer, 'tickets');
  // A ticket opened from the drawer covers the view as a page of its own; the drawer comes back when it closes (I9).
  if (child) return <Outlet context={{ reload }} />;
  return <ContactDrawer key={contactId} contactId={contactId} />;
}

function ContactDrawer({
  contactId,
}: {
  readonly contactId: string;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { reload: reloadView, afterDelete } =
    useOutletContext<ContactsOutletContext>();
  const deletePermission = useCan({
    resource: { type: 'composite', id: 'support.contacts' },
    action: 'delete',
  });

  const [reloadCount, setReloadCount] = useState(0);
  const requestKey = `${contactId}:${reloadCount}`;
  const [result, setResult] = useState<{
    readonly key: string;
    readonly contact?: ContactDetail;
    readonly error?: unknown;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    const key = `${contactId}:${reloadCount}`;
    api
      .request<{ data: ContactDetail }>({
        path: `contacts/${encodeURIComponent(contactId)}`,
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setResult({ key, contact: data });
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          setResult({ key, error });
          // Gone: the list behind may still show it (guideline R3, design D14).
          if (statusOf(error) === 404) reloadView();
        },
      );
    return () => controller.abort();
  }, [api, contactId, reloadCount, reloadView]);

  const loading = result?.key !== requestKey;
  const error = loading ? undefined : result?.error;
  const [saved, setSaved] = useState<Contact>();
  const [gone, setGone] = useState(false);
  const notFound = gone || statusOf(error) === 404;
  const loaded = result?.contact;
  const contact: ContactDetail | undefined =
    notFound || !loaded
      ? undefined
      : saved && saved.version >= loaded.version
        ? { ...loaded, ...saved }
        : loaded;

  const onSaved = useCallback(
    (record: Contact) => {
      setSaved(record);
      reloadView();
    },
    [reloadView],
  );
  const onNotFound = useCallback(() => {
    setGone(true);
    reloadView();
  }, [reloadView]);

  let body: ReactElement;
  if (notFound || error) {
    body = (
      <LoadError
        error={error}
        notFound={notFound}
        onRetry={() => setReloadCount((count) => count + 1)}
      />
    );
  } else if (!contact) {
    body = <DetailSkeleton rows={8} />;
  } else {
    body = (
      <div className='flex flex-col gap-6'>
        <ContactCard
          contact={contact}
          onSaved={onSaved}
          onNotFound={onNotFound}
        />
        <RecentTickets contactId={contact.id} />
      </div>
    );
  }

  const canDelete = Boolean(contact?.can.delete && deletePermission.can);
  return (
    <RouteDrawer
      title={contact?.name ?? t('contacts.detail.title')}
      description={contact?.company?.name}
      footer={
        notFound ? (
          // "Close" is the next step for a record that is gone (design §5).
          <CloseButton />
        ) : contact && canDelete ? (
          <DeleteContact
            contact={contact}
            onDeleted={afterDelete}
            onUncertain={reloadView}
          />
        ) : undefined
      }
    >
      {body}
    </RouteDrawer>
  );
}

function CloseButton(): ReactElement {
  const { t } = useTranslation();
  const { close, isClosing } = useRouteOverlay();
  return (
    <Button variant='outline' disabled={isClosing} onClick={() => void close()}>
      {t('actions.close')}
    </Button>
  );
}

/** The drawer's "Delete", at its bottom; closes the drawer once the contact is gone. */
function DeleteContact({
  contact,
  onDeleted,
  onUncertain,
}: {
  readonly contact: ContactDetail;
  readonly onDeleted: () => void;
  readonly onUncertain: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant='destructive' onClick={() => setOpen(true)}>
        {t('support.actions.delete')}
      </Button>
      <DeleteDialog
        open={open}
        onOpenChange={setOpen}
        target={{
          name: contact.name,
          path: `contacts/${encodeURIComponent(contact.id)}`,
        }}
        title={(name) => t('contacts.delete.title', { name })}
        description={t('contacts.delete.description')}
        success={(name) => t('contacts.delete.success', { name })}
        onDeleted={() => {
          // Refresh the view behind and arrange its focus first, then close (design §6).
          onDeleted();
          void close();
        }}
        onUncertain={onUncertain}
      />
    </>
  );
}

function ContactCard({
  contact,
  onSaved,
  onNotFound,
}: {
  readonly contact: ContactDetail;
  readonly onSaved: (contact: Contact) => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const labels = usePropertyLabels();
  const onCopy = useCopyToast();
  // Set while the primary switch is being turned on, so its success, and only its, raises the toast (design I-8).
  const pendingPrimaryRef = useRef(false);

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
      if (field === 'name') return t('contacts.form.nameRequired');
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

  return (
    <PropertyCard
      title={t('contacts.detail.title')}
      variant='inline'
      labels={labels}
    >
      <PropertyRow label={t('contacts.fields.company')}>
        {/* Fixed once created (design §2). */}
        <span className='block py-1 break-words'>
          {contact.company?.name ?? '—'}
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
          value={contact.name}
          disabled={!editable}
          error={errors.name}
          onChange={(value) => save('name', value ?? '')}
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
        <InlineSwitch
          id={`${ID}-employed`}
          label={t('contacts.fields.employed')}
          checked={contact.employed}
          editable={editable}
          onSave={(checked) => save('employed', checked)}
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
        <InlineSwitch
          id={`${ID}-primary`}
          label={t('contacts.fields.primary')}
          checked={contact.primary}
          editable={editable}
          onSave={(checked) => {
            pendingPrimaryRef.current = checked;
            return save('primary', checked);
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
          options={ownerOptions}
          value={contact.ownerId}
          disabled={!editable}
          onChange={(value) => {
            if (value) void save('ownerId', value);
          }}
        />
        <RowError message={errors.ownerId} />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-portal`}
        label={
          <RowLabel saving={saving === 'portalAccess'}>
            {t('contacts.fields.portalAccess')}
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
  );
}

const RECENT = 10;

/** The contact's latest tickets under their card (design §3.6), each opening over the drawer's view. */
function RecentTickets({
  contactId,
}: {
  readonly contactId: string;
}): ReactElement | null {
  const { t } = useTranslation();
  const location = useLocation();
  const format = useTicketFormat();
  const view = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'view',
  });
  const query = new URLSearchParams({
    contactId,
    pageSize: String(RECENT),
    sort: 'updatedAt',
    order: 'desc',
  });
  const request = useListData<{
    data: TicketSummary[];
    meta: { total: number };
  }>(`tickets?${query}`, { active: view.can });
  if (!view.can) return null;
  const rows = request.data?.data;
  const total = request.data?.meta.total ?? 0;
  let content: ReactElement;
  if (request.error) {
    content = <LoadError error={request.error} onRetry={request.reload} />;
  } else if (!rows) {
    content = (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-2'
      >
        <Skeleton className='h-5 w-full' />
        <Skeleton className='h-5 w-full' />
        <Skeleton className='h-5 w-2/3' />
      </div>
    );
  } else if (rows.length === 0) {
    content = (
      <Empty className='min-h-40 border border-dashed p-6 md:p-6'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <TicketIcon />
          </EmptyMedia>
          <EmptyTitle>{t('tickets.empty.contactNone')}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  } else {
    content = (
      <div className='flex flex-col gap-2'>
        <ul className='flex flex-col divide-y rounded-lg border'>
          {rows.map((ticket) => (
            <li
              key={ticket.id}
              className='flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:gap-3'
            >
              <RecordLink
                to={{
                  pathname: `tickets/${encodeURIComponent(ticket.id)}`,
                  search: location.search,
                }}
                className='shrink-0 whitespace-nowrap'
              >
                {format.number(ticket.number)}
              </RecordLink>
              <span className='min-w-0 flex-1 text-sm line-clamp-1'>
                {ticket.title}
              </span>
              <span className='flex shrink-0 items-center gap-2'>
                <TicketStatusBadge status={ticket.status} size='sm' />
                <span className='text-xs whitespace-nowrap text-muted-foreground'>
                  {format.date(ticket.updatedAt)}
                </span>
              </span>
            </li>
          ))}
        </ul>
        {total > RECENT ? (
          <p className='text-xs text-muted-foreground'>
            {t('tickets.empty.contactTotal', { count: total })}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <section className='flex flex-col gap-3'>
      <h3 className='text-base font-medium'>
        {t('tickets.empty.contactSection')}
      </h3>
      {content}
    </section>
  );
}
