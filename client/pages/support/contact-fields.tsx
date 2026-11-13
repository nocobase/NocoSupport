import type { ReactElement, ReactNode } from 'react';

import { FieldLabel } from '#components/ui/field';
import { Input } from '#components/ui/input';

// A contact's fields in a two-column form of labels beside controls, as the pending mail drawer and a web form
// request's drawer make a ticket for someone: each renders two grid cells, its label and its control.

/**
 * What the form shows but does not take: a field that cannot be edited, as the fields around it look, with a note under
 * it when there is one. Two grid cells.
 */
export function ReadOnlyField({
  id,
  label,
  value,
  children,
}: {
  id: string;
  label: string;
  value: string;
  children?: ReactNode;
}): ReactElement {
  return (
    <>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className='flex min-w-0 flex-col gap-1.5'>
        <Input id={id} value={value} readOnly disabled />
        {children}
      </div>
    </>
  );
}

/** A contact's detail: shown when it has one, otherwise a box to add it on claiming. Two grid cells. */
export function ContactDetail({
  id,
  label,
  known,
  value,
  onChange,
  disabled,
  type = 'text',
}: {
  id: string;
  label: string;
  known: string | null;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  type?: string;
}): ReactElement {
  return known ? (
    <ReadOnlyField id={id} label={label} value={known} />
  ) : (
    <>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      />
    </>
  );
}
