import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { QuickCreateRow } from '../quick-create-row.js';
import type { Named } from '../types.js';
import { loadedOnOpen, useLoadedOnOpen } from '../use-loaded-on-open.js';

const form = loadedOnOpen(() =>
  import('./quick-create.js').then((module) => module.QuickCreateServiceForm),
);

/**
 * Add service at the head of a company's Services tab, as New contact heads its Contacts: clicked, the row opens in
 * place for the service and its term, starting today, and Create adds it. No dialog.
 */
export function QuickCreateService({
  company,
  onChanged,
}: {
  readonly company: Named;
  /** A service may have been added: the tab and the company's count read again. */
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Each new service starts from a fresh form.
  const [round, setRound] = useState(0);
  const loaded = useLoadedOnOpen(form);
  const Form = loaded.Form;
  if (!open || !Form)
    return (
      <QuickCreateRow
        label={t('companyServices.add')}
        onApproach={loaded.preload}
        onOpen={() => loaded.open(() => setOpen(true))}
      />
    );
  return (
    <Form
      key={round}
      company={company}
      onChanged={onChanged}
      onCreated={() => setRound((current) => current + 1)}
      onClose={() => setOpen(false)}
    />
  );
}
