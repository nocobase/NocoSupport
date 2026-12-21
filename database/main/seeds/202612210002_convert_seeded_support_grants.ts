import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// The permission seeds before this one write the old form of the support and knowledge permissions, and on a fresh
// installation they run after the migrations that convert it (`202612210001_convert_support_grants` and the
// authorization plugin's). So what they wrote is converted here; where nothing old is left, nothing changes. Seeds from
// now on write `resource` grants.

const OBJECTS = [
  'support.tickets',
  'support.tasks',
  'support.approvals',
  'support.companies',
  'support.contacts',
  'support.companyServices',
];

interface StoredAction {
  readonly action: string;
  readonly policy?: {
    readonly type?: unknown;
    readonly scopes?: Readonly<Record<string, unknown>>;
  };
}
interface StoredGrant {
  readonly resource: { readonly type: string; readonly id: string };
  readonly actions: readonly StoredAction[];
}

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

const isOld = ({ resource: { type, id } }: StoredGrant): boolean =>
  (type === 'composite' && OBJECTS.includes(id)) ||
  (type === 'settings' && id.startsWith('support.')) ||
  (type === 'kb' && id === 'kb.knowledge');

/** Create selects no record of the object it creates, and a grant that names a scope for it is refused. */
function converted(id: string, entry: StoredAction): StoredAction {
  const object = id.replace(/^support\./, '');
  if (
    !OBJECTS.includes(id) ||
    entry.action !== 'create' ||
    !entry.policy?.scopes ||
    !Object.hasOwn(entry.policy.scopes, object)
  )
    return entry;
  const { [object]: _own, ...scopes } = entry.policy.scopes;
  return Object.keys(scopes).length
    ? { ...entry, policy: { ...entry.policy, scopes } }
    : { action: entry.action };
}

export default defineSeed({
  name: '202612210002_convert_seeded_support_grants',
  transaction: true,
  async run({ query }) {
    const sets = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .execute();
    for (const set of sets) {
      const stored = decode(set.grants);
      if (!Array.isArray(stored) || !(stored as StoredGrant[]).some(isOld))
        continue;
      const grants: StoredGrant[] = [];
      for (const grant of stored as StoredGrant[]) {
        const next = isOld(grant)
          ? {
              resource: { type: 'resource', id: grant.resource.id },
              actions: grant.actions.map((entry) =>
                converted(grant.resource.id, entry),
              ),
            }
          : grant;
        const at = grants.findIndex(
          ({ resource }) =>
            resource.type === next.resource.type &&
            resource.id === next.resource.id,
        );
        if (at < 0) {
          grants.push(next);
          continue;
        }
        // A set already converted keeps what it says; only actions it lacks are added.
        const known = grants[at];
        grants[at] = {
          ...known,
          actions: [
            ...known.actions,
            ...next.actions.filter(
              ({ action }) => !known.actions.some((one) => one.action === action),
            ),
          ],
        };
      }
      await query
        .updateTable('authorizationPermissionSets')
        .set({
          grants: JSON.stringify(grants),
          revision: randomUUID(),
          updatedAt: new Date(),
        })
        .where('id', '=', set.id)
        .execute();
    }
  },
});
