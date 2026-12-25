import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { QuickCreateRow } from '../quick-create-row.js';
import { loadedOnOpen, useLoadedOnOpen } from '../use-loaded-on-open.js';

const form = loadedOnOpen(() =>
  import('./quick-create.js').then((module) => module.QuickCreateCompanyForm),
);

/**
 * New company at the head of the list, as New task heads the tasks: clicked, the row opens in place for the name, the
 * short name, the type, the industry and the owner, and Enter in the name creates it, ready for the next one. The rest
 * of a company's particulars are set on its page.
 */
export function QuickCreateCompany({
  onChanged,
}: {
  /** A company may have been created: the list reads again. */
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Each new company starts from a fresh form.
  const [round, setRound] = useState(0);
  const loaded = useLoadedOnOpen(form);
  const Form = loaded.Form;
  if (!open || !Form)
    return (
      <QuickCreateRow
        label={t('companies.create.action')}
        onApproach={loaded.preload}
        onOpen={() => loaded.open(() => setOpen(true))}
      />
    );
  return (
    <Form
      key={round}
      onChanged={onChanged}
      onCreated={() => setRound((current) => current + 1)}
      onClose={() => setOpen(false)}
    />
  );
}
