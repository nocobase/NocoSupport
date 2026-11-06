import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Supervisors manage the web form. Whoever already answers pending mail also answers what the form brings in. Nobody is
// assigned here, and a set that already has an item stays as it is.

const FORM_REQUESTS = {
  resource: { type: 'settings', id: 'support.formRequests' },
  actions: [{ action: 'read' }, { action: 'convert' }, { action: 'ignore' }],
};
const WEB_FORM = {
  resource: { type: 'settings', id: 'support.webForm' },
  actions: [{ action: 'read' }, { action: 'update' }],
};
const GRANTS: Readonly<Record<string, readonly (typeof FORM_REQUESTS)[]>> = {
  'support-supervisor': [FORM_REQUESTS, WEB_FORM],
  'support-agent': [FORM_REQUESTS],
};

interface StoredGrant {
  readonly resource?: { readonly type?: unknown; readonly id?: unknown };
}

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

export default defineSeed({
  name: '202611060015_support_web_form_permissions',
  transaction: true,
  async run({ query }) {
    for (const [key, wanted] of Object.entries(GRANTS)) {
      const row = await query
        .selectFrom('authorizationPermissionSets')
        .select(['id', 'grants'])
        .where('key', '=', key)
        .executeTakeFirst();
      if (!row) continue;
      const stored = decode(row.grants);
      const grants = (Array.isArray(stored) ? stored : []) as StoredGrant[];
      const additions = wanted.filter(
        (grant) =>
          !grants.some(
            ({ resource }) =>
              resource?.type === grant.resource.type &&
              resource.id === grant.resource.id,
          ),
      );
      if (!additions.length) continue;
      await query
        .updateTable('authorizationPermissionSets')
        .set({
          grants: JSON.stringify([...grants, ...additions]),
          revision: randomUUID(),
          updatedAt: new Date(),
        })
        .where('id', '=', row.id)
        .execute();
    }
  },
});
