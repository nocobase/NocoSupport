import { describe, expect, it } from 'vitest';

import clientLocales from '../../client/locales/index.ts';
import serverLocales from '../../server/locales/index.ts';

/**
 * Every language the application offers says what English says: the same keys (a plural group may add the forms its
 * language counts in), the same `{{placeholders}}`, and no empty words. The type check catches a missing key in the
 * client's and server's locale files; this also catches a placeholder lost in translation, and Russian's plurals.
 */

type Tree = { readonly [key: string]: unknown };

const PLURAL = /_(?:zero|one|two|few|many|other)$/u;

function leaves(tree: Tree, prefix = ''): Map<string, string> {
  const found = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    if (!prefix && key === 'overrides') continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object')
      for (const [leaf, words] of leaves(value as Tree, path))
        found.set(leaf, words);
    else found.set(path, String(value));
  }
  return found;
}

/** The placeholders a string fills in. */
function placeholders(words: string): Set<string> {
  return new Set(
    [...words.matchAll(/\{\{\s*([^}\s,]+)[^}]*\}\}/gu)].map(
      (match) => match[1],
    ),
  );
}

/**
 * Whether a translation fills in what English does: the same placeholders, or for a plural form any of those its group
 * uses in English (a one form may say its number in words, or name what only English's other form names).
 */
function keepsPlaceholders(
  key: string,
  english: ReadonlyMap<string, string>,
  words: string,
): boolean {
  const used = placeholders(words);
  if (!PLURAL.test(key)) {
    const source = placeholders(english.get(key) ?? '');
    return (
      used.size === source.size && [...used].every((name) => source.has(name))
    );
  }
  const stem = key.replace(PLURAL, '');
  const group = new Set(
    [...english]
      .filter(
        ([other]) => other.replace(PLURAL, '') === stem && PLURAL.test(other),
      )
      .flatMap(([, source]) => [...placeholders(source)]),
  );
  return [...used].every((name) => group.has(name));
}

async function load(
  loader: () => Promise<{ default: unknown }>,
): Promise<Tree> {
  return (await loader()).default as Tree;
}

for (const [side, locales] of [
  ['client', clientLocales],
  ['server', serverLocales],
] as const) {
  describe(`${side} locales`, () => {
    const languages = Object.keys(locales).filter((tag) => tag !== 'en-US');

    it('offers the twelve languages', () => {
      expect(Object.keys(locales)).toHaveLength(12);
    });

    it.each(languages)('%s says what English says', async (tag) => {
      const english = leaves(await load(locales['en-US']));
      const words = leaves(await load(locales[tag]));
      const missing = [...english.keys()].filter((key) => !words.has(key));
      const extra = [...words.keys()].filter(
        (key) =>
          !english.has(key) &&
          !(PLURAL.test(key) && english.has(key.replace(PLURAL, '_other'))),
      );
      const lost = [...words].filter(
        ([key, text]) =>
          english.has(key.replace(PLURAL, '_other')) &&
          !keepsPlaceholders(key, english, text),
      );
      const empty = [...words].filter(
        ([key, text]) => english.get(key)?.trim() && !text.trim(),
      );
      expect({ missing, extra, lost: lost.map(([key]) => key), empty }).toEqual(
        { missing: [], extra: [], lost: [], empty: [] },
      );
    });
  });
}

// Russian counts in one, few, many and other while the copy has one and other: i18next shows English for a form it
// does not find (2 and 5 among them), so every `_other` also stands for few and many, worded to fit any number.
it('gives every Russian plural its few and many forms', async () => {
  for (const loader of [clientLocales['ru-RU'], serverLocales['ru-RU']]) {
    const words = leaves(await load(loader));
    const stems = [...words.keys()]
      .filter((key) => key.endsWith('_other'))
      .map((key) => key.slice(0, -'_other'.length));
    for (const stem of stems) {
      expect(words.get(`${stem}_few`)).toBe(words.get(`${stem}_other`));
      expect(words.get(`${stem}_many`)).toBe(words.get(`${stem}_other`));
    }
  }
});
