import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';
import { useOutletContext, useParams } from 'react-router';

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
import { RemotePicker } from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import type { Named } from '../types.js';
import type { FeishuGroup, FeishuOutletContext } from './types.js';

const FORM_ID = 'feishu-binding-form';
const LOCALES = ['zh-CN', 'en-US'] as const;

/** Route `/settings/feishu/groups/:groupId/binding`: the company and contact a group's tickets belong to. */
export default function FeishuBindingPage(): ReactElement {
  const { t } = useTranslation();
  const { groupId = '' } = useParams();
  const { groups } = useOutletContext<FeishuOutletContext>();
  const group = groups?.find(({ id }) => id === groupId);
  return (
    <RouteDialog
      title={t('feishu.bindTitle', {
        name: group?.name ?? t('feishu.unnamed'),
      })}
      className='sm:max-w-md'
      footer={<Footer />}
    >
      {group ? <BindingForm group={group} /> : <TableSkeleton />}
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

function BindingForm({ group }: { readonly group: FeishuGroup }): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const { reload } = useOutletContext<FeishuOutletContext>();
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
      company: company ? undefined : t('feishu.companyRequired'),
      contact: contact ? undefined : t('feishu.contactRequired'),
    };
    if (next.company || next.contact) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.request({
        path: `supportFeishu/groups/${encodeURIComponent(group.id)}/binding`,
        method: 'PUT',
        json: { companyId: company?.id, contactId: contact?.id, locale },
      });
      toaster.show({ type: 'success', title: t('feishu.saved') });
      reload();
      void close();
    } catch (failure: unknown) {
      if (reasonOf(failure) === 'FEISHU_BINDING_INVALID') {
        setErrors(
          violatedFields(failure).includes('contactId')
            ? { contact: t('feishu.contactRequired') }
            : { company: t('feishu.companyRequired') },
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
    <form
      id={FORM_ID}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void save();
      }}
    >
      <FieldGroup>
        <FieldDescription>{t('feishu.bindHint')}</FieldDescription>
        <Field data-invalid={Boolean(errors.company)}>
          <FieldLabel htmlFor={`${FORM_ID}-company`}>
            {t('feishu.company')}
            <RequiredMark />
          </FieldLabel>
          <RemotePicker
            id={`${FORM_ID}-company`}
            name='companyId'
            path='supportFeishu/companyOptions'
            value={company}
            onChange={(value) => {
              setCompany(value);
              setContact(null);
              setErrors((current) => ({ ...current, company: undefined }));
            }}
            placeholder={t('feishu.companyPlaceholder')}
            invalid={Boolean(errors.company)}
          />
          <FieldError
            errors={[errors.company ? { message: errors.company } : undefined]}
          />
        </Field>
        <Field data-invalid={Boolean(errors.contact)}>
          <FieldLabel htmlFor={`${FORM_ID}-contact`}>
            {t('feishu.contact')}
            <RequiredMark />
          </FieldLabel>
          <RemotePicker
            key={company?.id ?? 'none'}
            id={`${FORM_ID}-contact`}
            name='contactId'
            path='supportFeishu/contactOptions'
            query={{ companyId: company?.id ?? '' }}
            disabled={!company}
            value={contact}
            onChange={(value) => {
              setContact(value);
              setErrors((current) => ({ ...current, contact: undefined }));
            }}
            placeholder={t('feishu.contactPlaceholder')}
            invalid={Boolean(errors.contact)}
          />
          <FieldError
            errors={[errors.contact ? { message: errors.contact } : undefined]}
          />
        </Field>
        <Field>
          <FieldLabel>{t('feishu.locale')}</FieldLabel>
          <Select
            value={locale}
            items={Object.fromEntries(
              LOCALES.map((value) => [value, t(`feishu.locales.${value}`)]),
            )}
            onValueChange={(value) => {
              if (value === 'zh-CN' || value === 'en-US') setLocale(value);
            }}
          >
            <SelectTrigger aria-label={t('feishu.locale')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LOCALES.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`feishu.locales.${value}`)}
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
    </form>
  );
}
