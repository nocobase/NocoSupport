import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, type ReactNode, useEffect, useState } from 'react';

import { markFormSaved } from '#components/discard-guard';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';

import { DeleteDialog } from '../delete-dialog.js';
import { saveError } from './connection-errors.js';
import { RequiredMark } from '../required-mark.js';
import { settingsCard, twoColumnFields } from '../settings-layout.js';
import { ConnectionBadge } from './connection-badge.js';
import { ConnectionsNote } from './connections-note.js';
import type { ConnectionProps } from './settings-page.js';
import { IM_GROUP_BASES } from './types.js';

interface Connection {
  readonly configured: boolean;
  readonly connection: {
    readonly state: string;
    readonly error?: string | null;
  };
}

interface ConnectionField {
  readonly name: string;
  readonly label: string;
  readonly initial?: string | null;
  readonly hint?: string;
  readonly required?: string;
  /** Secrets are write-only. Blank means keep the stored value when editing. */
  readonly secretPlaceholder?: string;
  readonly validate?: (value: string) => string | undefined;
  readonly serialize?: (value: string) => string[];
}

function prepare(
  fields: readonly ConnectionField[],
  values: Record<string, string>,
  configured: boolean,
) {
  const errors: Record<string, string> = {};
  const json: Record<string, string | string[]> = {};
  for (const field of fields) {
    const raw = values[field.name] ?? field.initial ?? '';
    const value = field.secretPlaceholder !== undefined ? raw : raw.trim();
    if (field.secretPlaceholder !== undefined && configured && !value) continue;
    const error =
      !value && field.required ? field.required : field.validate?.(value);
    if (error) errors[field.name] = error;
    json[field.name] = field.serialize?.(value) ?? value;
  }
  return { errors, json };
}

export function ConnectionForm({
  app,
  channel,
  editable,
  onSaved,
  fields,
  badge,
  summary,
  beforeFields,
  children,
  extraValues,
  footer,
  refreshConnecting,
}: ConnectionProps<Connection> & {
  readonly fields: readonly ConnectionField[];
  readonly badge?: ReactNode;
  readonly summary?: string | null;
  readonly beforeFields?: ReactNode;
  readonly children?: ReactNode;
  readonly extraValues?: Record<string, boolean | string>;
  readonly footer?: ReactNode;
  readonly refreshConnecting?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const path = IM_GROUP_BASES[channel];
  const formId = `${channel}-app-form`;
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      fields.map((field) => [field.name, field.initial ?? '']),
    ),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  useEffect(() => {
    if (!refreshConnecting || app.connection.state !== 'connecting') return;
    const timer = window.setTimeout(onSaved, 2000);
    return () => window.clearTimeout(timer);
  }, [refreshConnecting, app.connection.state, onSaved]);

  async function save(form: HTMLFormElement): Promise<void> {
    if (!editable || busy) return;
    const next = prepare(fields, values, app.configured);
    setErrors(next.errors);
    if (Object.keys(next.errors).length) return;
    setBusy(true);
    try {
      await api.request({
        path,
        method: 'PUT',
        json: { ...next.json, ...extraValues, enabled: true },
      });
      setValues((current) => {
        const updated = { ...current };
        for (const field of fields)
          if (field.secretPlaceholder !== undefined) updated[field.name] = '';
        return updated;
      });
      toaster.show({ type: 'success', title: t(`${channel}.saved`) });
      markFormSaved(form);
      onSaved();
    } catch (failure: unknown) {
      setErrors({ root: saveError(channel, failure, t) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={settingsCard}>
      <div className='flex flex-wrap items-center gap-2'>
        <h2 className='text-base font-medium'>{t(`${channel}.connection`)}</h2>
        <ConnectionBadge state={app.connection.state} />
        {badge}
        {summary ? (
          <span className='text-sm text-muted-foreground'>{summary}</span>
        ) : null}
      </div>
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save(event.currentTarget);
        }}
      >
        <FieldGroup className={twoColumnFields}>
          {beforeFields}
          {fields.map((field) => {
            const id = `${formId}-${field.name}`;
            const error = errors[field.name];
            const secret = field.secretPlaceholder !== undefined;
            return (
              <Field key={field.name} data-invalid={Boolean(error)}>
                <FieldLabel htmlFor={id}>
                  {field.label}
                  {field.required && !(secret && app.configured) ? (
                    <RequiredMark />
                  ) : null}
                </FieldLabel>
                <Input
                  id={id}
                  type={secret ? 'password' : 'text'}
                  autoComplete={secret ? 'new-password' : 'off'}
                  disabled={!editable}
                  value={values[field.name]}
                  placeholder={
                    app.configured ? field.secretPlaceholder : undefined
                  }
                  aria-invalid={error ? true : undefined}
                  onChange={(event) =>
                    setValues({ ...values, [field.name]: event.target.value })
                  }
                />
                {field.hint ? (
                  <FieldDescription>{field.hint}</FieldDescription>
                ) : null}
                <FieldError errors={[error ? { message: error } : undefined]} />
              </Field>
            );
          })}
          {children}
          {errors.root ? (
            <FieldError errors={[{ message: errors.root }]} />
          ) : null}
          {refreshConnecting && app.connection.error ? (
            <FieldError errors={[{ message: app.connection.error }]} />
          ) : null}
          {editable ? (
            <div className='flex flex-wrap gap-2'>
              <Button type='submit' disabled={busy}>
                {busy ? <Spinner data-icon='inline-start' /> : null}
                {t(`${channel}.save`)}
              </Button>
              {app.configured ? (
                <Button
                  type='button'
                  variant='ghost'
                  className='text-destructive hover:text-destructive'
                  disabled={busy}
                  onClick={() => setDisconnecting(true)}
                >
                  {t(`${channel}.disconnect`)}
                </Button>
              ) : null}
            </div>
          ) : null}
        </FieldGroup>
      </form>
      <DeleteDialog
        open={disconnecting}
        onOpenChange={setDisconnecting}
        target={{ name: t(`${channel}.title`), path }}
        title={() => t(`${channel}.disconnectTitle`)}
        description={t(`${channel}.disconnectDescription`)}
        success={() => t(`${channel}.disconnected`)}
        actionLabel={t(`${channel}.disconnect`)}
        onDeleted={() => {
          setDisconnecting(false);
          onSaved();
        }}
        onUncertain={onSaved}
      />
      {app.configured ? <ConnectionsNote /> : null}
      {footer}
    </section>
  );
}
