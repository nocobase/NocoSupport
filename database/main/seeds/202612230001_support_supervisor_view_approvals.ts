import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Supervisors see every submitted business approval (the All tab), as they did before approvals became the approvals
// plugin's; at the user's request (2026-12-23) agents do not. A draft stays its applicant's alone.

const ROLE = 'support-supervisor';
const DOCUMENTS = 'approvalFlows.documents';

interface StoredGrant {
  readonly resource: { readonly type: string; readonly id: string };
  readonly actions: readonly { readonly action: string }[];
}

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

export default defineSeed({
  name: '202612230001_support_supervisor_view_approvals',
  transaction: true,
  async run({ query }) {
    const set = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .where('key', '=', ROLE)
      .executeTakeFirst();
    if (!set) return;
    const stored = decode(set.grants);
    const grants = Array.isArray(stored) ? (stored as StoredGrant[]) : [];
    const view = { action: 'view' };
    const isDocuments = ({ resource }: StoredGrant) =>
      resource.type === 'resource' && resource.id === DOCUMENTS;
    const known = grants.find(isDocuments);
    if (known?.actions.some(({ action }) => action === 'view')) return;
    // What an administrator already granted on them stays.
    const next = known
      ? grants.map((grant) =>
          grant === known
            ? { ...grant, actions: [...grant.actions, view] }
            : grant,
        )
      : [
          ...grants,
          { resource: { type: 'resource', id: DOCUMENTS }, actions: [view] },
        ];
    await query
      .updateTable('authorizationPermissionSets')
      .set({
        grants: JSON.stringify(next),
        revision: randomUUID(),
        updatedAt: new Date(),
      })
      .where('id', '=', set.id)
      .execute();
  },
});
