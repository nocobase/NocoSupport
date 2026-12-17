import type { ReactNode } from 'react';
import { Field, FieldError, FieldLabel } from '#components/ui/field';
import { RequiredMark } from '#pages/support/required-mark';

/**
 * One field of the API key create forms (system and personal keys, ejected from `@nocobase/app-plugin-api-keys`): the
 * label above the control (guideline T3.2), a `*` after it when the field is required, and the field's own error right
 * under it (T3.6). The plugin's rows put the label beside the control and the only error at the foot of the form.
 */
export function KeyFormField({
  label,
  htmlFor,
  required,
  error,
  errorId,
  children,
}: {
  readonly label: string;
  readonly htmlFor?: string;
  readonly required?: boolean;
  readonly error?: string | undefined;
  readonly errorId?: string;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <Field data-invalid={error ? true : undefined} className='min-w-0'>
      {htmlFor ? (
        <FieldLabel htmlFor={htmlFor}>
          {label}
          {required ? <RequiredMark /> : null}
        </FieldLabel>
      ) : (
        <span className='text-sm font-medium'>{label}</span>
      )}
      <div className='min-w-0'>{children}</div>
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </Field>
  );
}
