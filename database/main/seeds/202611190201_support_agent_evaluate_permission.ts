import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Supervisors may start evaluations from the Evaluations page, as the server's `support.agent` `evaluate` action
// allows: they call the real model and are charged, so whoever may only read the results may not. Spelled out as the
// stored form, so the seed loads wherever seeds run. A set whose Agent settings grant is gone was edited by an
// administrator and is left as it is; nobody is assigned here. Unrestricted administrators need no grant.

const SUPERVISOR = 'support-supervisor';
const AGENT = 'support.agent';

interface StoredGrant {
  readonly resource?: { readonly type?: unknown; readonly id?: unknown };
  readonly actions?: readonly { readonly action?: unknown }[];
}

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

export default defineSeed({
  name: '202611190201_support_agent_evaluate_permission',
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
    const agent = grants.find(
      ({ resource }) => resource?.type === 'settings' && resource.id === AGENT,
    );
    if (!agent || agent.actions?.some(({ action }) => action === 'evaluate'))
      return;
    await query
      .updateTable('authorizationPermissionSets')
      .set({
        grants: JSON.stringify(
          grants.map((grant) =>
            grant === agent
              ? {
                  ...grant,
                  actions: [...(grant.actions ?? []), { action: 'evaluate' }],
                }
              : grant,
          ),
        ),
        revision: randomUUID(),
        updatedAt: new Date(),
      })
      .where('id', '=', row.id)
      .execute();
  },
});
