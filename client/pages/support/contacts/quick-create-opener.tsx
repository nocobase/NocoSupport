import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { QuickCreateRow } from '../quick-create-row.js';
import type { Named } from '../types.js';
import { loadedOnOpen, useLoadedOnOpen } from '../use-loaded-on-open.js';

const form = loadedOnOpen(() =>
  import('./quick-create.js').then((module) => module.QuickCreateContactForm),
);

/**
 * New contact at the head of the list, as New task heads the tasks: clicked, the row opens in place for the name, the
 * company, the email, the phone and the job title, and Enter in the name creates it, ready for the next one. The owner
 * is the company's, as the server chooses; portal access and the rest are set on the contact's page.
 */
export function QuickCreateContact({
  onChanged,
  company: fixedCompany,
}: {
  /** A contact may have been created: the list reads again. */
  readonly onChanged: () => void;
  /** On a company's own page: every new contact is the company's, and the row asks no company. */
  readonly company?: Named;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Each new contact starts from a fresh form, at the company of the one before.
  const [round, setRound] = useState<{
    readonly key: number;
    readonly company: Named | null;
  }>({ key: 0, company: fixedCompany ?? null });
  const loaded = useLoadedOnOpen(form);
  const Form = loaded.Form;
  if (!open || !Form)
    return (
      <QuickCreateRow
        label={t('contacts.create.action')}
        onApproach={loaded.preload}
        onOpen={() => loaded.open(() => setOpen(true))}
      />
    );
  return (
    <Form
      key={round.key}
      company={round.company}
      companyFixed={Boolean(fixedCompany)}
      onChanged={onChanged}
      onCreated={(company) =>
        setRound((current) => ({ key: current.key + 1, company }))
      }
      onClose={() => setOpen(false)}
    />
  );
}
