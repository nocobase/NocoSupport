import { MAIL_REASONS, useMailReason } from './use-mail-reason.js';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { useTranslation } from '@nocobase/i18n/client';
import { useId, type ReactNode } from 'react';
import { Field, FieldDescription, FieldLabel } from '#components/ui/field';
import { Input } from '#components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { reasonOf, statusOf } from '../errors.js';

export function TextField({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  disabled = false,
  description,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  disabled?: boolean;
  /** Below the input, inside the field, so it takes the field's spacing. */
  description?: ReactNode;
}) {
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        disabled={disabled}
      />
      {description ? (
        <FieldDescription aria-live='polite'>{description}</FieldDescription>
      ) : null}
    </Field>
  );
}
export function Choice({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        value={value}
        onValueChange={(v) => {
          if (v) onChange(v);
        }}
        items={options}
        disabled={disabled}
      >
        <SelectTrigger id={id} className='w-full'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}
export function MailFailure({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const reason = useMailReason();
  if (statusOf(error) === 401) return <SessionExpiredAlert />;
  return error ? (
    <p role='alert' className='text-sm text-destructive'>
      {statusOf(error) === 403
        ? t('support.saveError.forbidden')
        : reasonOf(error) && MAIL_REASONS.has(reasonOf(error)!)
          ? reason(reasonOf(error))
          : t('mail.failed')}
    </p>
  ) : null;
}
