import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { resolveAppRuntime } from '@nocobase/app-client/runtime';
import type { ResourceDefinition } from '@nocobase/authorization/core';
import { APP_NS } from '@nocobase/i18n/client';
import { describe, expect, it } from 'vitest';

import clientLocales from '../../client/locales/index.ts';
import appRuntime from '../../client/runtime.js';
import {
  approvalsResource,
  companiesResource,
  companyServicesResource,
  contactsResource,
  tasksResource,
  ticketsResource,
} from '../../server/support/resources.js';

/**
 * The role editor shows the business objects as the server declares them: their titles and descriptions through
 * translation keys, which i18next shows as they are when a language lacks one, and each on the pages it names, a stale
 * page id silently showing it nowhere.
 */

const resources: readonly ResourceDefinition[] = [
  ticketsResource,
  tasksResource,
  approvalsResource,
  companiesResource,
  contactsResource,
  companyServicesResource,
];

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

const texts = resources.flatMap((resource) => [
  { id: resource.id, text: resource.title },
  ...Object.entries(resource.actions).flatMap(([action, definition]) => [
    { id: `${resource.id}.${action}`, text: definition.title },
    {
      id: `${resource.id}.${action} description`,
      text: definition.description,
    },
  ]),
]);

describe('the business objects in the role editor', () => {
  it('name an application translation key for every title and description', () => {
    const unnamed = texts.filter(
      ({ text }) => typeof text !== 'object' || !text.key || text.ns !== APP_NS,
    );
    expect(unnamed.map(({ id }) => id)).toEqual([]);
  });

  it.each(Object.keys(clientLocales))(
    'resolve to words in %s',
    async (locale) => {
      const module = (await clientLocales[locale]!()) as { default: Tree };
      const words = flatten(module.default);
      const missing = texts.filter(({ text }) => {
        const key = typeof text === 'object' ? text.key : undefined;
        return !key || !words.get(key)?.trim();
      });
      expect(missing.map(({ id }) => id)).toEqual([]);
    },
  );

  it('are used only on pages this application grants', async () => {
    const { routes } = await resolveAppRuntime(appRuntime);
    const pages = new Set<string>();
    const collect = (list: readonly AppClientRegisteredRoute[]): void => {
      for (const route of list) {
        for (const check of [route.authz].flat())
          if (typeof check === 'object' && check.resource.type === 'page')
            pages.add(check.resource.id);
        collect(route.children ?? []);
      }
    };
    collect(routes);
    const used = resources.flatMap(({ usedOn }) => usedOn ?? []);
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((page) => !pages.has(page))).toEqual([]);
  });
});
