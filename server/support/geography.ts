import iso from 'iso-3166-2';

/** A country's first-level subdivision (a province, a state): its ISO 3166-2 code and English name. */
export interface Subdivision {
  readonly code: string;
  readonly name: string;
}

/**
 * A country's provinces or states, by code, as NocoCRM lists them. ISO 3166-2 names them in English only; the client
 * labels China's in Chinese from its locale files.
 */
export function subdivisionsOf(country: string): Subdivision[] {
  const entry = iso.data[country];
  if (!entry) return [];
  return Object.entries(entry.sub)
    .map(([code, value]) => ({ code, name: value.name }))
    .sort((left, right) => left.code.localeCompare(right.code));
}

/** Whether `code` is one of `country`'s subdivisions. */
export function isSubdivision(country: string, code: string): boolean {
  const entry = iso.data[country];
  return Boolean(entry && Object.hasOwn(entry.sub, code));
}
