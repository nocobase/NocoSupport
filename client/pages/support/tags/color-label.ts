import { useTranslation } from '@nocobase/i18n/client';
import { useCallback } from 'react';

import { isPresetTagColor, type TagColor } from '../tickets/types.js';

/** A tag colour's name: a preset's in the reader's language, a colour of one's own as its code. */
export function useTagColorLabel(): (color: TagColor) => string {
  const { t } = useTranslation();
  // Stable, as the list's columns depend on it and a new column renders its cells anew.
  return useCallback(
    (color) =>
      isPresetTagColor(color) ? t(`tags.colors.${color}`) : color.toUpperCase(),
    [t],
  );
}
