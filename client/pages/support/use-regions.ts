import { useLocale } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import { COUNTRY_CODES } from './values.js';

export interface Regions {
  /** A country or region's name in the current language, or its code when the browser has no name for it. */
  readonly nameOf: (code: string) => string;
  /** Every code the server accepts, with its name, sorted by name in the current language. */
  readonly options: readonly {
    readonly value: string;
    readonly label: string;
  }[];
}

/** Country and region names come from the browser (`Intl.DisplayNames`) in the current language (design §2). */
export function useRegions(): Regions {
  const { locale } = useLocale();
  return useMemo(() => {
    let names: Intl.DisplayNames | undefined;
    try {
      names = new Intl.DisplayNames([locale], { type: 'region' });
    } catch {
      names = undefined;
    }
    const nameOf = (code: string): string => {
      try {
        return names?.of(code) ?? code;
      } catch {
        return code;
      }
    };
    const collator = new Intl.Collator(locale);
    const options = COUNTRY_CODES.map((code) => ({
      value: code,
      label: nameOf(code),
    })).sort((a, b) => collator.compare(a.label, b.label));
    return { nameOf, options };
  }, [locale]);
}
