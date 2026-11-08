import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Supervisors turn the agents on and read what they did. Model services hold keys and stay with administrators. Nobody
// is assigned here, and a set that already has the item stays as it is.

const AGENT = {
  resource: { type: 'settings', id: 'support.agent' },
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
  name: '202611070011_support_agent_permissions',
  transaction: true,
  async run({ query }) {
    const row = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .where('key', '=', 'support-supervisor')
      .executeTakeFirst();
    if (!row) return;
    const stored = decode(row.grants);
    const grants = (Array.isArray(stored) ? stored : []) as StoredGrant[];
    if (
      grants.some(
        ({ resource }) =>
          resource?.type === AGENT.resource.type &&
          resource.id === AGENT.resource.id,
      )
    )
      return;
    await query
      .updateTable('authorizationPermissionSets')
      .set({
        grants: JSON.stringify([...grants, AGENT]),
        revision: randomUUID(),
        updatedAt: new Date(),
      })
      .where('id', '=', row.id)
      .execute();
  },
});
