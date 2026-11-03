import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import { COUNTRY_CODES } from './values.js';

export interface Regions {
  /** A country or region's name in the current language, or its code when the browser has no name for it. */
  readonly nameOf: (code: string) => string;
  /** The codes the server accepts that the browser names, with their names, sorted by name in the current language. */
  readonly options: readonly {
    readonly value: string;
    readonly label: string;
  }[];
}

/** Country and region names come from the browser (`Intl.DisplayNames`) in the current language (design §2). */
export function useRegions(): Regions {
  const { locale } = useLocale();
  const { t, i18n } = useTranslation();
  return useMemo(() => {
    let names: Intl.DisplayNames | undefined;
    try {
      names = new Intl.DisplayNames([locale], { type: 'region' });
    } catch {
      names = undefined;
    }
    const nameOf = (code: string): string => {
      // A name the application sets itself (Taiwan, Hong Kong and Macao as parts of China) comes first.
      const key = `companies.regionNames.${code}`;
      if (i18n.exists(key)) return t(key);
      try {
        return names?.of(code) ?? code;
      } catch {
        return code;
      }
    };
    const collator = new Intl.Collator(locale);
    // A code the browser has no name for (Western Sahara's EH in some) would show as the bare code: it is left out
    // of the choices, though a company that has it still shows it.
    const options = COUNTRY_CODES.map((code) => ({
      value: code,
      label: nameOf(code),
    }))
      .filter((option) => option.label !== option.value)
      .sort((a, b) => collator.compare(a.label, b.label));
    return { nameOf, options };
  }, [locale, t, i18n]);
}
