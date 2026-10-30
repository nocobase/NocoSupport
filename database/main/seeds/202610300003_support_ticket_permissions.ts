import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Adds what the tickets feature lets support agents and supervisors do to their permission sets, which
// 202610290003_support_permission_sets created. The grants are spelled out as the stored rows they become rather
// than imported from the server's declarations, so the seed loads wherever seeds run; the names are those of
// server/support/resources.ts, and the startup scan of stored permission sets reports any that drift from it.
// A set that already holds a tickets grant was edited by an administrator and is left as it is, so is a set that no
// longer exists. Nobody is assigned here.

const all = 'allRecords';
/** Tickets the person owns or takes part in (`support.ticketsInvolved` in server/support/resources.ts). */
const involved = 'support.ticketsInvolved';
const TICKETS = 'support.tickets';

const page = (id: string) => ({
  resource: { type: 'page', id },
  actions: [{ action: 'access' }],
});

const tickets = (actions: Record<string, string>) => ({
  resource: { type: 'composite', id: TICKETS },
  actions: Object.entries(actions).map(([action, scope]) => ({
    action,
    policy: { type: 'composite', scopes: { tickets: scope } },
  })),
});

const settings = (id: string) => ({
  resource: { type: 'settings', id },
  actions: [{ action: 'read' }, { action: 'update' }],
});

const pages = [page('support.tickets'), page('support.myTickets')];

const additions: Record<string, unknown[]> = {
  'support-agent': [
    ...pages,
    tickets({ view: all, create: all, handle: involved }),
  ],
  'support-supervisor': [
    ...pages,
    tickets({ view: all, create: all, handle: all, assign: all }),
    settings('support.tags'),
    settings('support.ticketStatuses'),
    settings('support.workflows'),
  ],
};

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

function holdsTickets(grants: unknown[]): boolean {
  return grants.some((grant) => {
    const resource = (grant as { resource?: { type?: unknown; id?: unknown } })
      .resource;
    return resource?.type === 'composite' && resource.id === TICKETS;
  });
}

export default defineSeed({
  name: '202610300003_support_ticket_permissions',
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
      if (holdsTickets(current)) continue;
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
