import { randomUUID } from 'node:crypto';
import { defineSeed } from '@nocobase/db';

// Add only new mail operations to supervisors. Assignment stays explicit in User management.
const grants = [
  { resource: { type: 'settings', id: 'support.mailboxes' }, actions: ['read', 'update', 'connect'].map((action) => ({ action })) },
  { resource: { type: 'settings', id: 'support.pendingMail' }, actions: ['read', 'claim', 'ignore'].map((action) => ({ action })) },
  { resource: { type: 'settings', id: 'support.mailOperations' }, actions: ['retry', 'merge'].map((action) => ({ action })) },
];
function decode(value: unknown): unknown { let current = value; while (typeof current === 'string') current = JSON.parse(current) as unknown; return current; }

export default defineSeed({
  name: '202611050004_support_mail_permissions',
  transaction: true,
  async run({ query }) {
    for (const role of ['support-supervisor', 'support-agent']) {
    const row = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .where('key', '=', role)
      .executeTakeFirst();
    if (!row) continue;
    const stored = decode(row.grants);
    const current: unknown[] = Array.isArray(stored) ? (stored as unknown[]) : [];
    const additions = grants.filter((grant) => (role === 'support-supervisor' || grant.resource.id !== 'support.mailboxes') && !current.some((entry) => {
      const resource = (entry as { resource?: { type?: unknown; id?: unknown } })
        .resource;
      return resource?.type === 'settings' && resource.id === grant.resource.id;
    }));
    if (!additions.length) continue;
    await query
      .updateTable('authorizationPermissionSets')
      .set({
        grants: JSON.stringify([...current, ...additions]),
        revision: randomUUID(),
        updatedAt: new Date(),
      })
      .where('key', '=', role)
      .execute();
    }
  },
});
