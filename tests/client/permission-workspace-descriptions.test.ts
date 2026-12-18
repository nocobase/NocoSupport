import { APP_NS } from '@nocobase/i18n/client';
import { describe, expect, it } from 'vitest';

import clientLocales from '../../client/locales/index.ts';
import { permissionWorkspaceSelection } from '../../client/pages/settings/permission-workspace.js';

/**
 * The role editor shows each business action's description through its translation key, and i18next shows the key
 * itself when a language lacks it. Every key the selection names must resolve, in every language, to real words.
 */

type Tree = { readonly [key: string]: unknown };

/** Every string in a locale by its dotted key, whether the file nests it or spells the dots out. */
function flatten(tree: Tree, prefix = '', found = new Map<string, string>()) {
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object') flatten(value as Tree, path, found);
    else found.set(path, String(value));
  }
  return found;
}

const descriptions = permissionWorkspaceSelection.business.flatMap((entry) =>
  entry.actions.map((action) => ({
    id: `${entry.id}.${action}`,
    text: entry.actionDescriptions?.[action],
  })),
);

describe('the role editor’s action descriptions', () => {
  it('name an application translation key for every selected action', () => {
    const unnamed = descriptions.filter(
      ({ text }) => typeof text !== 'object' || !text.key || text.ns !== APP_NS,
    );
    expect(unnamed.map(({ id }) => id)).toEqual([]);
  });

  it.each(Object.keys(clientLocales))(
    'resolve to words in %s',
    async (locale) => {
      const module = (await clientLocales[locale]!()) as { default: Tree };
      const words = flatten(module.default);
      const missing = descriptions.filter(({ text }) => {
        const key = typeof text === 'object' ? text.key : undefined;
        return !key || !words.get(key)?.trim();
      });
      expect(missing.map(({ id }) => id)).toEqual([]);
    },
  );
});
