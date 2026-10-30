import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Adds what the approvals feature lets support agents and supervisors do to their permission sets, as the ticket and
// task seeds did. The grants are spelled out as the stored rows they become; the names are those of
// server/support/resources.ts, and the startup scan of stored permission sets reports any that drift from it. A set
// that already holds an approvals grant was edited by an administrator and is left as it is, so is a set that no
// longer exists. Nobody is assigned here.

const all = 'allRecords';
/** Approvals assigned to the person for a decision (`support.approvalsAssigned`). */
const assigned = 'support.approvalsAssigned';
/** Approvals the person applied for (`support.approvalsApplied`). */
const applied = 'support.approvalsApplied';
const APPROVALS = 'support.approvals';

const approvals = (actions: Record<string, string>) => ({
  resource: { type: 'composite', id: APPROVALS },
  actions: Object.entries(actions).map(([action, scope]) => ({
    action,
    policy: { type: 'composite', scopes: { approvals: scope } },
  })),
});

const page = {
  resource: { type: 'page', id: 'support.approvals' },
  actions: [{ action: 'access' }],
};

const settings = (id: string) => ({
  resource: { type: 'settings', id },
  actions: [{ action: 'read' }, { action: 'update' }],
});

const additions: Record<string, unknown[]> = {
  'support-agent': [
    page,
    approvals({ view: all, create: all, decide: assigned, delete: applied }),
  ],
  'support-supervisor': [
    page,
    approvals({ view: all, create: all, decide: assigned, delete: all }),
    settings('support.approvalItems'),
    settings('support.approvalRules'),
  ],
};

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

function holdsApprovals(grants: readonly unknown[]): boolean {
  return grants.some((grant) => {
    const resource = (grant as { resource?: { type?: unknown; id?: unknown } })
      .resource;
    return resource?.type === 'composite' && resource.id === APPROVALS;
  });
}

export default defineSeed({
  name: '202610300010_support_approval_permissions',
  transaction: true,
  async run({ query }) {
    for (const [key, grants] of Object.entries(additions)) {
      const row = await query
        .selectFrom('authorizationPermissionSets')
        .select(['id', 'grants'])
        .where('key', '=', key)
        .executeTakeFirst();
      if (!row) continue;
      const stored = decode(row.grants);
      const current: unknown[] = Array.isArray(stored)
        ? (stored as unknown[])
        : [];
      if (holdsApprovals(current)) continue;
      await query
        .updateTable('authorizationPermissionSets')
        .set({
          grants: JSON.stringify([...current, ...grants]),
          revision: randomUUID(),
          updatedAt: new Date(),
        })
        .where('key', '=', key)
        .execute();
    }
  },
});
