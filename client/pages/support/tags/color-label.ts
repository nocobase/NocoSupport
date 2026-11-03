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

/** A CSS colour as `#RRGGBB`, as the browser paints it (a theme token resolves to the current theme's colour). */
function toHex(css: string): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = css;
  context.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((part) => part.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** A theme switch changes the root's class or data-theme, and with it what a preset resolves to. */
export function subscribeTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'style'],
  });
  return () => observer.disconnect();
}

/** A preset's code as the current theme paints it. */
export function presetHex(color: string): string | null {
  const token = getComputedStyle(document.documentElement)
    .getPropertyValue(`--tag-${color}`)
    .trim();
  return token ? toHex(token) : null;
}
