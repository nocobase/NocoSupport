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

/** A person as an option shows them: their avatar beside their name. */
export function personMark(person: Named): ReactElement {
  return (
    <InitialAvatar
      id={person.id}
      name={person.name}
      size='sm'
      className='data-[size=sm]:size-5 [&_[data-slot=avatar-fallback]]:text-[0.625rem]'
    />
  );
}
