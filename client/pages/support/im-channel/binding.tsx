import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';
import { useOutletContext, useParams } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
import { RouteDialog } from '#components/route-dialog';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';

import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { companyMark, personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import type { Named } from '../types.js';
import type { ImGroup, ImOutletContext } from './types.js';

const FORM_ID = 'im-binding-form';
const LOCALES = ['zh-CN', 'en-US'] as const;

/** A channel's `groups/:groupId/binding` route: the company and contact a group's tickets belong to. */
export function ImBindingPage({
  base,
  personal = false,
}: {
  /** The channel's path under the API, such as `supportFeishu`. */
  readonly base: string;
  /**
   * A channel where one customer talks to you alone: the contact is that customer, so it is required. In a group each
   * writer's tickets go under the contact they are, and the default contact only stands in for someone unnamed.
   */
  readonly personal?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { groupId = '' } = useParams();
  const { groups } = useOutletContext<ImOutletContext>();
  const group = groups?.find(({ id }) => id === groupId);
  return (
    <RouteDialog
      title={t('imChannel.bindTitle', {
        name: group?.name ?? t('imChannel.unnamed'),
      })}
      className='sm:max-w-md'
      footer={<Footer />}
    >
      {group ? (
        <BindingForm group={group} base={base} personal={personal} />
      ) : (
        <TableSkeleton />
      )}
    </RouteDialog>
  );
}

function Footer(): ReactElement {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
  return (
    <>
      <Button type='button' variant='outline' onClick={() => void close()}>
        {t('actions.cancel')}
      </Button>
      <Button type='submit' form={FORM_ID}>
        {t('actions.save')}
      </Button>
    </>
  );
}

function BindingForm({
  group,
  base,
  personal,
}: {
  readonly group: ImGroup;
  readonly base: string;
  readonly personal: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const { reload } = useOutletContext<ImOutletContext>();
  const [company, setCompany] = useState<Named | null>(group.company);
  const [contact, setContact] = useState<Named | null>(group.contact);
  const [locale, setLocale] = useState(group.locale);
  const [errors, setErrors] = useState<{
    company?: string;
    contact?: string;
    root?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    const next = {
      company: company ? undefined : t('imChannel.companyRequired'),
      contact:
        contact || !personal ? undefined : t('imChannel.contactRequired'),
    };
    if (next.company || next.contact) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.request({
        path: `${base}/groups/${encodeURIComponent(group.id)}/binding`,
        method: 'PUT',
        json: {
          companyId: company?.id,
          contactId: contact?.id ?? null,
          locale,
        },
      });
      toaster.show({ type: 'success', title: t('imChannel.saved') });
      reload();
      // Within the save, so leaving does not ask to discard the binding just saved.
      await close();
    } catch (failure: unknown) {
      if (reasonOf(failure) === 'IM_BINDING_INVALID') {
        setErrors(
          violatedFields(failure).includes('contactId')
            ? { contact: t('imChannel.contactRequired') }
            : { company: t('imChannel.companyRequired') },
        );
      } else
        setErrors({
          root:
            statusOf(failure) === 403
              ? t('support.saveError.forbidden')
              : t('supportEdit.saveFailed'),
        });
    } finally {
      setBusy(false);
    }
  }

  return (
    // A FeedbackForm, so the dialog knows what is unsaved and that a save is under way: the close after it does not ask
    // to discard, and leaving untouched does not either.
    <FeedbackForm
      id={FORM_ID}
      noValidate
      submitting={busy}
      values={() => ({
        companyId: company?.id,
        contactId: contact?.id,
        locale,
      })}
      savedValues={{
        companyId: group.company?.id,
        contactId: group.contact?.id,
        locale: group.locale,
      }}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!busy) await save();
      }}
    >
      <FieldGroup>
        <FieldDescription>
          {t(personal ? 'imChannel.bindHintPerson' : 'imChannel.bindHint')}
        </FieldDescription>
        <Field data-invalid={Boolean(errors.company)}>
          <FieldLabel htmlFor={`${FORM_ID}-company`}>
            {t('imChannel.company')}
            <RequiredMark />
          </FieldLabel>
          <RemotePicker
            id={`${FORM_ID}-company`}
            name='companyId'
            path={`${base}/companyOptions`}
            mark={companyMark}
            value={company}
            onChange={(value) => {
              setCompany(value);
              setContact(null);
              setErrors((current) => ({ ...current, company: undefined }));
            }}
            placeholder={t('imChannel.companyPlaceholder')}
            invalid={Boolean(errors.company)}
          />
          <FieldError
            errors={[errors.company ? { message: errors.company } : undefined]}
          />
        </Field>
        <Field data-invalid={Boolean(errors.contact)}>
          <FieldLabel htmlFor={`${FORM_ID}-contact`}>
            {t('imChannel.contact')}
            {personal ? <RequiredMark /> : null}
          </FieldLabel>
          <RemotePicker
            key={company?.id ?? 'none'}
            id={`${FORM_ID}-contact`}
            name='contactId'
            path={`${base}/contactOptions`}
            mark={personMark}
            query={{ companyId: company?.id ?? '' }}
            disabled={!company}
            value={contact}
            onChange={(value) => {
              setContact(value);
              setErrors((current) => ({ ...current, contact: undefined }));
            }}
            placeholder={t('imChannel.contactPlaceholder')}
            invalid={Boolean(errors.contact)}
          />
          {personal ? null : (
            <FieldDescription>{t('imChannel.contactHint')}</FieldDescription>
          )}
          <FieldError
            errors={[errors.contact ? { message: errors.contact } : undefined]}
          />
        </Field>
        <Field>
          <FieldLabel>{t('imChannel.locale')}</FieldLabel>
          <Select
            value={locale}
            items={Object.fromEntries(
              LOCALES.map((value) => [value, t(`imChannel.locales.${value}`)]),
            )}
            onValueChange={(value) => {
              if (value === 'zh-CN' || value === 'en-US') setLocale(value);
            }}
          >
            <SelectTrigger aria-label={t('imChannel.locale')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LOCALES.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`imChannel.locales.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {errors.root ? (
          <FieldError errors={[{ message: errors.root }]} />
        ) : null}
        {busy ? <Spinner /> : null}
      </FieldGroup>
    </FeedbackForm>
  );
}
