import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { createSupportTestServer } from '../helpers/support-test-server.js';
import { permissionWorkspaceSelection } from '../../client/pages/settings/permission-workspace.js';

// The role editor lists a composite business object only when the application's selection names it, and only the
// actions the selection names. Read what the running application registers, as the editor does, and require the
// selection to cover it all: a composite added on the server without its entry fails here, not silently in the editor.

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

interface CatalogResource {
  type: string;
  id: string;
  actions: { name: string }[];
  dataScopes?: Record<
    string,
    { key: string; collection: string; recordAccess: string[] }[]
  >;
}

interface Catalog {
  sections: {
    name: string;
    subsections: { resources: CatalogResource[] }[];
  }[];
}

test('the role editor selection covers every registered business composite and its actions', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const response = await admin.fetch('/authorization/permissionSets/options', {
    headers: { origin: 'http://localhost' },
  });
  expect(response.status).toBe(200);
  const catalog = ((await response.json()) as { data: Catalog }).data;

  const composites = new Map<string, CatalogResource>();
  for (const section of catalog.sections)
    if (section.name === 'business')
      for (const sub of section.subsections)
        for (const resource of sub.resources)
          if (resource.type === 'composite')
            composites.set(resource.id, resource);
  // The six support objects are registered; a missing one here means the catalog moved, not that it is covered.
  expect([...composites.keys()]).toEqual(
    expect.arrayContaining([
      'support.tickets',
      'support.tasks',
      'support.approvals',
      'support.companies',
      'support.contacts',
      'support.companyServices',
    ]),
  );

  const selected = new Map(
    permissionWorkspaceSelection.business
      .filter((entry) => entry.type === 'composite')
      .map((entry) => [entry.id, entry]),
  );
  expect([...composites.keys()].filter((id) => !selected.has(id))).toEqual([]);
  expect([...selected.keys()].filter((id) => !composites.has(id))).toEqual([]);

  for (const [id, entry] of selected) {
    const resource = composites.get(id)!;
    const registered = resource.actions.map((action) => action.name);
    // Every registered action shows, and nothing the server does not register.
    expect({ id, actions: [...entry.actions].sort() }).toEqual({
      id,
      actions: [...registered].sort(),
    });
    for (const action of entry.actions)
      expect(
        entry.actionDescriptions?.[action],
        `${id}.${action} description`,
      ).toBeDefined();

    const scopes = resource.dataScopes ?? {};
    for (const [action, slots] of Object.entries(
      entry.hiddenActionScopes ?? {},
    ))
      for (const slot of slots)
        expect(
          scopes[action]?.map((scope) => scope.key),
          `${id}.${action} hides a registered slot`,
        ).toContain(slot);

    const accessKeys = new Set(
      Object.values(scopes).flatMap((slots) =>
        slots.flatMap((scope) => scope.recordAccess),
      ),
    );
    expect(
      (entry.scopeOrder ?? []).filter((key) => !accessKeys.has(key)),
      `${id} orders only its record access keys`,
    ).toEqual([]);
  }
});
