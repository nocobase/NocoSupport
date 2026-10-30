import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, type ReactNode, useState } from 'react';

import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';

/** A row's label, with the small spinner beside it while its value saves (design I-6). */
export function RowLabel({
  children,
  saving,
}: {
  readonly children: ReactNode;
  readonly saving: boolean;
}): ReactElement {
  return (
    <span className='inline-flex items-center gap-1'>
      {children}
      {saving ? <Spinner className='size-3' /> : null}
    </span>
  );
}

/** A select's field error, under its value: a select leaves editing as soon as it is picked. */
export function RowError({
  message,
}: {
  readonly message: string | undefined;
}): ReactElement | null {
  if (!message) return null;
  return (
    <p role='alert' className='mt-1 text-xs text-destructive'>
      {message}
    </p>
  );
}

/**
 * A yes/no particular saved as soon as it is switched. Without permission it reads as text, like the card's other
 * values; while it saves it shows the new position and is disabled.
 */
export function InlineSwitch({
  id,
  label,
  checked,
  editable,
  onSave,
}: {
  readonly id: string;
  readonly label: string;
  readonly checked: boolean;
  readonly editable: boolean;
  /** Resolves once the save settled, whatever its outcome; the record then says where the switch stands. */
  readonly onSave: (checked: boolean) => Promise<unknown>;
}): ReactElement {
  const { t } = useTranslation();
  const [pending, setPending] = useState<boolean | null>(null);
  if (!editable)
    return (
      <span id={id} className='block py-1'>
        {checked ? t('support.yes') : t('support.no')}
      </span>
    );
  return (
    <div className='flex min-h-7 items-center'>
      <Switch
        id={id}
        aria-label={label}
        checked={pending ?? checked}
        disabled={pending !== null}
        onCheckedChange={(next: boolean) => {
          setPending(next);
          void onSave(next).finally(() => setPending(null));
        }}
      />
    </div>
  );
}
