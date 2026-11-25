import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Support agents handle every ticket, where they handled only those they own or take part in: whoever works on a
// ticket that is not theirs becomes one of its participants (server/support/tickets.ts), so a ticket still says who
// worked on it. The agents' `support.tickets` `handle` grant moves from `support.ticketsInvolved` to `allRecords`.
// Spelled out as the stored form, so the seed loads wherever seeds run. A set whose grant is not the one it was given
// was edited by an administrator and is left as it is; nobody is assigned here.

const AGENT = 'support-agent';
const TICKETS = 'support.tickets';
const INVOLVED = 'support.ticketsInvolved';

interface StoredAction {
  readonly action?: unknown;
  readonly policy?: {
    readonly type?: unknown;
    readonly scopes?: Record<string, unknown>;
  };
}
interface StoredGrant {
  readonly resource?: { readonly type?: unknown; readonly id?: unknown };
  readonly actions?: readonly StoredAction[];
}

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

const involvedHandle = (one: StoredAction): boolean =>
  one.action === 'handle' &&
  one.policy?.type === 'composite' &&
  one.policy.scopes?.tickets === INVOLVED &&
  Object.keys(one.policy.scopes).length === 1;

export default defineSeed({
  name: '202611250100_support_agent_handle_all_tickets',
  transaction: true,
  async run({ query }) {
    const row = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .where('key', '=', AGENT)
      .executeTakeFirst();
    if (!row) return;
    const stored = decode(row.grants);
    const grants = (Array.isArray(stored) ? stored : []) as StoredGrant[];
    const tickets = grants.find(
      ({ resource }) => resource?.type === 'composite' && resource.id === TICKETS,
    );
    if (!tickets?.actions?.some(involvedHandle)) return;
    await query
      .updateTable('authorizationPermissionSets')
      .set({
        grants: JSON.stringify(
          grants.map((grant) =>
            grant === tickets
              ? {
                  ...grant,
                  actions: grant.actions!.map((one) =>
                    involvedHandle(one)
                      ? {
                          ...one,
                          policy: {
                            type: 'composite',
                            scopes: { tickets: 'allRecords' },
                          },
                        }
                      : one,
                  ),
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
