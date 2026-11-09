import type { ReactElement } from 'react';

import { CompanyLogo } from './companies/company-logo.js';
import { InitialAvatar } from './initial-avatar.js';
import type { CompanySummary, Named } from './types.js';

/** A company as an option shows it: its logo beside its name, or the building icon for one without. */
export function companyMark(
  company: Named & Partial<Pick<CompanySummary, 'logo'>>,
): ReactElement {
  return (
    <CompanyLogo
      company={{ id: company.id, logo: company.logo ?? null }}
      size='sm'
      className='size-5 [&_svg]:size-3'
    />
  );
}

/** People as a menu's options, each with their avatar before the name, as the chosen value shows them. */
export function withPersonMarks<
  T extends { readonly value: string; readonly label: string },
>(options: readonly T[]): (T & { readonly icon: ReactElement })[] {
  return options.map((option) => ({
    ...option,
    icon: personMark({ id: option.value, name: option.label }),
  }));
}

/** A person as an option shows them: their avatar beside their name. */
export function personMark(person: Named): ReactElement {
  return (
    <InitialAvatar
      id={person.id}
      name={person.name}
      size='sm'
      className='data-[size=sm]:size-5'
    />
  );
}
