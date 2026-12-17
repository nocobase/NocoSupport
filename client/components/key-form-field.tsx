import { type ReactElement, type ReactNode } from 'react';
import {
  Field,
  FieldError,
  FieldLabel,
  FieldTitle,
} from '#components/ui/field';

/**
 * One field of the API key create forms (personal and system keys): the label
 * above the control, a `*` after a required field's label, and the field's
 * error directly under the control.
 *
 * Application change: the API keys plugin lays its create forms out with the
 * label beside the control, no required marker, and every error at the foot of
 * the form. Its `Field` and `Row` take no error or required flag, so the ejected
 * create pages use this instead.
 */
export function KeyFormField({
  label,
  htmlFor,
  required = false,
  error,
  children,
}: {
  readonly label: string;
  readonly htmlFor?: string;
  readonly required?: boolean;
  readonly error?: string;
  readonly children: ReactNode;
}): ReactElement {
  const text = (
    <>
      {label}
      {required ? (
        <span aria-hidden='true' className='text-destructive'>
          *
        </span>
      ) : null}
    </>
  );
  return (
    <Field data-invalid={error ? true : undefined} className='min-w-0 gap-1.5'>
      {htmlFor ? (
        <FieldLabel htmlFor={htmlFor} className='gap-1'>
          {text}
        </FieldLabel>
      ) : (
        <FieldTitle className='gap-1'>{text}</FieldTitle>
      )}
      <div className='min-w-0'>{children}</div>
      {error ? (
        <FieldError id={htmlFor ? `${htmlFor}-error` : undefined}>
          {error}
        </FieldError>
      ) : null}
    </Field>
  );
}
