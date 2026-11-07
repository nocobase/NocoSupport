import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { Button } from '#components/ui/button';

import {
  type Preset,
  type PresetKey,
  presetTitleKey,
} from './presets-model.js';

/**
 * The line a preset's Card keeps while its last switch save's outcome is unknown, with Retry (design §3.3). Shared by
 * the reminders on the Notifications page and the Auto-assignment Card on Assignment rules.
 */
export function UnknownLine({
  preset,
  unknown,
  onSave,
}: {
  readonly preset: Preset;
  readonly unknown: Partial<Record<PresetKey, boolean | undefined>>;
  readonly onSave: (preset: Preset, wish: boolean) => Promise<void>;
}): ReactElement | null {
  const { t } = useTranslation();
  const wish = unknown[preset.key];
  if (wish === undefined) return null;
  return (
    <p className='flex flex-wrap items-center gap-2 text-sm text-destructive'>
      {t('workflowPresets.unknown', {
        preset: t(presetTitleKey(preset.key)),
      })}
      <Button
        variant='outline'
        size='sm'
        onClick={() => void onSave(preset, wish)}
      >
        {t('status.retry')}
      </Button>
    </p>
  );
}
