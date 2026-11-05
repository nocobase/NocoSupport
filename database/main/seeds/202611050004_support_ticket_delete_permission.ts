import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Supervisors may delete tickets entered by hand, as the server's `support.tickets` `delete` action allows. Spelled out
// as the stored form, so the seed loads wherever seeds run. A set whose tickets grant is gone was edited by an
// administrator and is left as it is; nobody is assigned here. Unrestricted administrators need no grant.

const SUPERVISOR = 'support-supervisor';
const TICKETS = 'support.tickets';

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
  name: '202611050004_support_ticket_delete_permission',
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
    const tickets = grants.find(
      ({ resource }) =>
        resource?.type === 'composite' && resource.id === TICKETS,
    );
    if (
      !tickets ||
      tickets.actions?.some(({ action }) => action === 'delete')
    )
      return;
    await query
      .updateTable('authorizationPermissionSets')
      .set({
        grants: JSON.stringify(
          grants.map((grant) =>
            grant === tickets
              ? {
                  ...grant,
                  actions: [
                    ...(grant.actions ?? []),
                    {
                      action: 'delete',
                      policy: {
                        type: 'composite',
                        scopes: { tickets: 'allRecords' },
                      },
                    },
                  ],
                }
              : grant,
          ),
        ),
        revision: randomUUID(),
        updatedAt: new Date(),
      })
      .where('key', '=', SUPERVISOR)
      .execute();
  },
});
