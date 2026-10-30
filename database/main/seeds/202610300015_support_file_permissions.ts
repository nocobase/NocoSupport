import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Lets support supervisors read and change the upload policy and see the storage status (the `support.attachments`
// settings item of server/support/resources.ts), as the assignment seed did for its rules. A set that already holds
// the item was edited by an administrator and is left as it is, so is a set that no longer exists. Nobody is
// assigned.

const SETTINGS = 'support.attachments';

const grant = {
  resource: { type: 'settings', id: SETTINGS },
  actions: [{ action: 'read' }, { action: 'update' }],
};

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

function holds(grants: readonly unknown[]): boolean {
  return grants.some((entry) => {
    const resource = (entry as { resource?: { type?: unknown; id?: unknown } })
      .resource;
    return resource?.type === 'settings' && resource.id === SETTINGS;
  });
}

export default defineSeed({
  name: '202610300015_support_file_permissions',
  transaction: true,
  async run({ query }) {
    const row = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .where('key', '=', 'support-supervisor')
      .executeTakeFirst();
    if (!row) return;
    const stored = decode(row.grants);
    // An unreleased development version of this seed granted the item as `support.files`; it never shipped.
    const current: unknown[] = (
      Array.isArray(stored) ? (stored as unknown[]) : []
    ).filter((entry) => {
      const resource = (entry as { resource?: { type?: unknown; id?: unknown } })
        .resource;
      return !(resource?.type === 'settings' && resource.id === 'support.files');
    });
    const next = holds(current) ? current : [...current, grant];
    if (JSON.stringify(next) === JSON.stringify(stored)) return;
    await query
      .updateTable('authorizationPermissionSets')
      .set({
        grants: JSON.stringify(next),
        revision: randomUUID(),
        updatedAt: new Date(),
      })
      .where('key', '=', 'support-supervisor')
      .execute();
  },
});
