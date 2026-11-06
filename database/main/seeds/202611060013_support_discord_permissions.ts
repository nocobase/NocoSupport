import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Supervisors manage the Discord connection and which channel is which company, as they do the other support settings.
// Nobody is assigned here, and a set that already has the item stays as it is.

const SUPERVISOR = 'support-supervisor';
const GRANT = {
  resource: { type: 'settings', id: 'support.discord' },
  actions: [{ action: 'read' }, { action: 'update' }],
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
  name: '202611060013_support_discord_permissions',
  transaction: true,
  async run({ query }) {
    const row = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .where('key', '=', SUPERVISOR)
      .executeTakeFirst();
    if (!row) return;
    const stored = decode(row.grants);
    const grants = (Array.isArray(stored) ? stored : []) as StoredGrant[];
    if (
      grants.some(
        ({ resource }) =>
          resource?.type === GRANT.resource.type &&
          resource.id === GRANT.resource.id,
      )
    )
      return;
    await query
      .updateTable('authorizationPermissionSets')
      .set({
        grants: JSON.stringify([...grants, GRANT]),
        revision: randomUUID(),
        updatedAt: new Date(),
      })
      .where('id', '=', row.id)
      .execute();
  },
});
