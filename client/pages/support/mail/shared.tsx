import { MAIL_REASONS, useMailReason } from './use-mail-reason.js';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { useTranslation } from '@nocobase/i18n/client';
import { useContext, useId, type ReactNode } from 'react';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '#components/ui/field';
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
import { MissingRequiredContext } from './required-fields.js';
import { RequiredMark } from '../required-mark.js';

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
  const { t } = useTranslation();
  const id = useId();
  const missing =
    useContext(MissingRequiredContext) && required && !disabled && value === '';
  return (
    <Field data-invalid={missing || undefined}>
      <FieldLabel htmlFor={id}>
        {label}
        {required ? <RequiredMark /> : null}
      </FieldLabel>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-required={required || undefined}
        aria-invalid={missing || undefined}
        aria-describedby={missing ? `${id}-error` : undefined}
        disabled={disabled}
      />
      {description ? (
        <FieldDescription aria-live='polite'>{description}</FieldDescription>
      ) : null}
      {missing ? (
        <FieldError id={`${id}-error`}>{t('formFeedback.required')}</FieldError>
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
  /** `icon` is drawn before the label, in the field and in the list, as the priority's mark is. */
  options: readonly { value: string; label: string; icon?: ReactNode }[];
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const shown = (option: { label: string; icon?: ReactNode }) =>
    option.icon ? (
      <span className='flex min-w-0 items-center gap-2'>
        {option.icon}
        {option.label}
      </span>
    ) : (
      option.label
    );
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
          <SelectValue>
            {(current: string) => {
              const option = options.find((o) => o.value === current);
              return option ? shown(option) : current;
            }}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {shown(o)}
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
