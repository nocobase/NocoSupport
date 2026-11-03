import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useMemo, useState } from 'react';

interface Subdivision {
  readonly code: string;
  readonly name: string;
}

// A country's list does not change while the page is open: read once per country.
const loaded = new Map<string, Promise<readonly Subdivision[]>>();

export interface Subdivisions {
  /** The country's provinces or states, by name; empty while loading, for no country, or for one without any. */
  readonly options: readonly {
    readonly value: string;
    readonly label: string;
  }[];
  /** A province's name: China's in the current language, others in English; a value that is no code, as it is. */
  readonly nameOf: (code: string) => string;
}

/** A country's provinces or states, chosen after the country (as NocoCRM chooses them). */
export function useSubdivisions(country: string | null): Subdivisions {
  const api = useApiClient();
  const { t, i18n } = useTranslation();
  const [list, setList] = useState<{
    readonly country: string;
    readonly items: readonly Subdivision[];
  }>();
  useEffect(() => {
    if (!country) return;
    let request = loaded.get(country);
    if (!request) {
      request = api
        .request<{ data: Subdivision[] }>({
          path: 'supportSubdivisions',
          query: { country },
        })
        .then(({ data }) => data);
      loaded.set(country, request);
      // A failed read is tried again next time.
      request.catch(() => loaded.delete(country));
    }
    let current = true;
    request.then(
      (items) => {
        if (current) setList({ country, items });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [api, country]);
  return useMemo(() => {
    const items = country && list?.country === country ? list.items : [];
    const names = new Map(items.map((item) => [item.code, item.name]));
    const nameOf = (code: string): string => {
      const key = `companies.subdivisions.${code}`;
      if (i18n.exists(key)) return t(key);
      return names.get(code) ?? code;
    };
    const collator = new Intl.Collator(i18n.language);
    const options = items
      .map((item) => ({ value: item.code, label: nameOf(item.code) }))
      // China's in the order of their codes, north to south as people know them; others by name.
      .sort((a, b) =>
        country === 'CN'
          ? a.value.localeCompare(b.value)
          : collator.compare(a.label, b.label),
      );
    return { options, nameOf };
  }, [list, country, t, i18n]);
}
