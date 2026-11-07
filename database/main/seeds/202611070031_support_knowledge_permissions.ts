import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Colleagues read the knowledge base and propose changes; supervisors edit it, decide what is proposed, and open the
// help center. Nobody is assigned here, and a set that already has an item stays as it is.

const page = {
  resource: { type: 'page', id: 'knowledge' },
  actions: [{ action: 'access' }],
};
const knowledge = (actions: readonly string[]) => ({
  resource: { type: 'kb', id: 'kb.knowledge' },
  actions: actions.map((action) => ({ action })),
});
const GRANTS: Readonly<Record<string, readonly (typeof page)[]>> = {
  'support-agent': [page, knowledge(['read.all', 'propose.all'])],
  'support-supervisor': [
    page,
    knowledge(['read.all', 'propose.all', 'edit.all', 'manage.all']),
    {
      resource: { type: 'settings', id: 'support.helpCenter' },
      actions: [{ action: 'read' }, { action: 'update' }],
    },
  ],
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
  name: '202611070031_support_knowledge_permissions',
  transaction: true,
  async run({ query }) {
    for (const [key, wanted] of Object.entries(GRANTS)) {
      const row = await query
        .selectFrom('authorizationPermissionSets')
        .select(['id', 'grants'])
        .where('key', '=', key)
        .executeTakeFirst();
      if (!row) continue;
      const stored = decode(row.grants);
      const grants = (Array.isArray(stored) ? stored : []) as StoredGrant[];
      const additions = wanted.filter(
        (grant) =>
          !grants.some(
            ({ resource }) =>
              resource?.type === grant.resource.type &&
              resource.id === grant.resource.id,
          ),
      );
      if (!additions.length) continue;
      await query
        .updateTable('authorizationPermissionSets')
        .set({
          grants: JSON.stringify([...grants, ...additions]),
          revision: randomUUID(),
          updatedAt: new Date(),
        })
        .where('id', '=', row.id)
        .execute();
    }
  },
});
