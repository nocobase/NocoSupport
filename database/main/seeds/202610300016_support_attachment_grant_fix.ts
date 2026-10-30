import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Makes sure support supervisors hold the `support.attachments` settings item (read/update) and nothing of the
// item's unreleased development name `support.files`, which an earlier version of seed 202610300015 granted on
// development databases. On an install where 202610300015 already granted the right item, it changes nothing.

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
  name: '202610300016_support_attachment_grant_fix',
  transaction: true,
  async run({ query }) {
    const row = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .where('key', '=', 'support-supervisor')
      .executeTakeFirst();
    if (!row) return;
    const stored = decode(row.grants);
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
