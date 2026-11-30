import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// The attachments settings item is gone with its page (the upload policy is fixed now), so no permission set should
// go on granting it. 202610300015 and 202610300016 still grant it on a new installation; this runs after and takes it
// out.

const REMOVED_SETTINGS_ITEM = 'support.attachments';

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
  name: '202611300400_support_drop_attachments_grant',
  transaction: true,
  async run({ query }) {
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
          updatedAt: new Date(),
        })
        .where('id', '=', set.id)
        .execute();
    }
  },
});
