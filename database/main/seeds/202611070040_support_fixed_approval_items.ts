import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Approval items are fixed in code now, with no settings page. What an administrator changed goes back to the built-in
// names and order; an item they added is disabled rather than deleted, because approvals and rules may still name it.
// This self-contained copy of the keys and order is what this seed ran with; never import an evolving list here.

const items = ['refund', 'discount', 'extendService', 'outOfScope', 'other'];

const REMOVED_SETTINGS_ITEM = 'support.approvalItems';

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

function namesRemovedItem(grant: unknown): boolean {
  const resource = (grant as { resource?: { type?: unknown; id?: unknown } })
    .resource;
  return resource?.type === 'settings' && resource.id === REMOVED_SETTINGS_ITEM;
}

export default defineSeed({
  name: '202611070040_support_fixed_approval_items',
  transaction: true,
  async run({ query }) {
    const now = new Date();
    for (const [index, key] of items.entries())
      await query
        .updateTable('approvalItems')
        .set({
          name: null,
          sort: (index + 1) * 10,
          enabled: true,
          updatedAt: now,
        })
        .where('key', '=', key)
        .execute();
    await query
      .updateTable('approvalItems')
      .set({ enabled: false, updatedAt: now })
      .where('key', 'not in', items)
      .where('enabled', '=', true)
      .execute();

    // The settings item is gone, so no permission set should go on granting it.
    const sets = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .execute();
    for (const set of sets) {
      const stored = decode(set.grants);
      if (!Array.isArray(stored) || !stored.some(namesRemovedItem)) continue;
      await query
        .updateTable('authorizationPermissionSets')
        .set({
          grants: JSON.stringify(
            stored.filter((grant) => !namesRemovedItem(grant)),
          ),
          revision: randomUUID(),
          updatedAt: now,
        })
        .where('id', '=', set.id)
        .execute();
    }
  },
});
