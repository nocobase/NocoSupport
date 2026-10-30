import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Adds what the tasks feature lets support agents and supervisors do to their permission sets, as
// 202610300003_support_ticket_permissions did for tickets. The grants are spelled out as the stored rows they
// become; the names are those of server/support/resources.ts, and the startup scan of stored permission sets
// reports any that drift from it. A set that already holds a tasks grant was edited by an administrator and is left
// as it is, so is a set that no longer exists. Nobody is assigned here.

const all = 'allRecords';
/** Tasks the person owns or created (`support.tasksInvolved` in server/support/resources.ts). */
const involved = 'support.tasksInvolved';
const TASKS = 'support.tasks';

const tasks = (actions: Record<string, string>) => ({
  resource: { type: 'composite', id: TASKS },
  actions: Object.entries(actions).map(([action, scope]) => ({
    action,
    policy: { type: 'composite', scopes: { tasks: scope } },
  })),
});

const page = {
  resource: { type: 'page', id: 'support.tasks' },
  actions: [{ action: 'access' }],
};

const additions: Record<string, unknown[]> = {
  'support-agent': [page, tasks({ view: all, create: all, handle: involved })],
  'support-supervisor': [
    page,
    tasks({ view: all, create: all, handle: all, delete: all }),
  ],
};

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

function holdsTasks(grants: readonly unknown[]): boolean {
  return grants.some((grant) => {
    const resource = (grant as { resource?: { type?: unknown; id?: unknown } })
      .resource;
    return resource?.type === 'composite' && resource.id === TASKS;
  });
}

export default defineSeed({
  name: '202610300005_support_task_permissions',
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
      if (holdsTasks(current)) continue;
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
