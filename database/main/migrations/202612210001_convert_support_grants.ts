import { defineAuthorizationMigrationV1 } from '@nocobase/app-plugin-authorization/server';
import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The support permissions become plain resources: what was stored as `composite:support.<object>` and
// `settings:support.<item>` is `resource:support.<…>`, in roles, API keys and data rules. Ids and action names stay, and
// so do record scopes, with two differences of the new form that would otherwise change what a role may do:
//
// - an action has no default record scope, so a role that never chose one gets the default it had, spelled out;
// - Create has no scope over the object it creates (there is no record to select yet), and a grant that still names one
//   is refused as a whole, so that entry is taken out. Scopes over the other objects Create reads stay.
//
// The ids are spelled out: this must not follow what the application declares later. Fresh installations get the old
// form from the permission seeds, which run after migrations; `202612210002_convert_seeded_support_grants` converts it.

const name = '202612210001_convert_support_grants';
const journal = 'supportAuthorizationJournal';

const objects: Readonly<Record<string, readonly string[]>> = {
  tickets: ['view', 'create', 'handle', 'assign', 'delete'],
  tasks: ['view', 'create', 'handle', 'delete'],
  approvals: ['view', 'create', 'decide', 'delete'],
  companies: ['view', 'create', 'edit', 'delete'],
  contacts: ['view', 'create', 'edit', 'delete'],
  companyServices: ['view', 'create', 'edit', 'delete'],
};
const settings: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(
    [
      'services',
      'tags',
      'assignmentRules',
      'channelNotifications',
      'workflows',
      'apiClients',
      'imGroups',
      'feishu',
      'slack',
      'whatsapp',
      'discord',
      'teams',
      'wechat',
      'github',
      'linear',
      'jira',
      'studio',
      'helpCenter',
      'webForm',
    ].map((item) => [item, ['read', 'update']]),
  ),
  agent: ['read', 'update', 'evaluate'],
  mailboxes: ['read', 'update', 'connect'],
  pendingMail: ['read', 'claim', 'ignore'],
  mailOperations: ['retry', 'merge'],
  formRequests: ['read', 'convert', 'ignore'],
};
/** The record scope an action had when a role chose none, by `<object>/<action>`. */
const defaults: Readonly<Record<string, string>> = {
  'tickets/handle': 'support.ticketsInvolved',
  'tasks/handle': 'support.tasksInvolved',
  'approvals/decide': 'support.approvalsAssigned',
  'approvals/delete': 'support.approvalsApplied',
};

interface StoredAction {
  readonly action: string;
  readonly policy?: unknown;
}
interface StoredGrant {
  readonly resource: { readonly type: string; readonly id: string };
  readonly actions: readonly StoredAction[];
}
interface StoredPolicy {
  readonly type?: unknown;
  readonly scopes?: Readonly<Record<string, unknown>>;
}

const mapped = (
  type: string,
  items: Readonly<Record<string, readonly string[]>>,
) =>
  Object.entries(items).flatMap(([item, actions]) =>
    actions.map((action) => ({
      from: { type, id: `support.${item}`, action },
      to: [{ type: 'resource', id: `support.${item}`, action }],
    })),
  );

/** The object a stored grant is about, or undefined for anything else. */
function objectOf(resource: StoredGrant['resource']): string | undefined {
  const object = resource.id.replace(/^support\./, '');
  return resource.type === 'composite' &&
    resource.id.startsWith('support.') &&
    Object.hasOwn(objects, object)
    ? object
    : undefined;
}

/** The policy of a Create without a scope over the object itself; nothing when no other scope is left. */
function createPolicy(object: string, stored: unknown): unknown {
  const policy = stored as StoredPolicy | null | undefined;
  if (!policy?.scopes || !Object.hasOwn(policy.scopes, object)) return stored;
  const { [object]: _own, ...scopes } = policy.scopes;
  return Object.keys(scopes).length ? { ...policy, scopes } : undefined;
}

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

const conversion = defineAuthorizationMigrationV1({
  name,
  journal,
  mappings: [...mapped('composite', objects), ...mapped('settings', settings)],
  prepareGrants: (grants) =>
    grants.map((grant) => {
      const object = objectOf(grant.resource);
      if (!object) return grant;
      return {
        ...grant,
        actions: grant.actions.map((entry) => {
          if (entry.action !== 'create') return entry;
          const policy = createPolicy(object, entry.policy);
          return policy === undefined
            ? { action: entry.action }
            : { ...entry, policy };
        }),
      };
    }),
  // Two entries of one rule that select over the same action would clash once the created object's own scope is gone,
  // and a rule never limited what may be created, so those entries go.
  prepareRule: (rule) => {
    const object = objectOf({ type: rule.resourceType, id: rule.resourceId });
    return object
      ? {
          ...rule,
          actions: rule.actions.filter(
            (entry) => entry.action !== 'create' || entry.scopeKey !== object,
          ),
        }
      : rule;
  },
});

const migration: MigrationDefinition = defineMigration({
  name,

  async up(context) {
    const { builder, query } = context;
    if (!(await builder.hasCollection(journal)))
      await builder.createCollection(journal, (c) => {
        c.string('key', { length: 128 }).primary().notNull();
        c.json('value').notNull();
        c.datetime('updatedAt').notNull();
      });

    // Roles only: a key that names no scope follows its owner's, which this must not narrow. Reversing the migration
    // leaves these spelled out, which means the same in the old form.
    const sets = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .execute();
    for (const set of sets) {
      const stored = decode(set.grants);
      if (!Array.isArray(stored)) continue;
      let changed = false;
      const grants = (stored as StoredGrant[]).map((grant) => {
        const object = objectOf(grant.resource);
        if (!object) return grant;
        return {
          ...grant,
          actions: grant.actions.map((entry) => {
            const scope = defaults[`${object}/${entry.action}`];
            const policy = entry.policy as StoredPolicy | null | undefined;
            if (!scope || (policy?.scopes && Object.hasOwn(policy.scopes, object)))
              return entry;
            changed = true;
            return {
              ...entry,
              policy: {
                type: 'composite',
                scopes: { ...policy?.scopes, [object]: scope },
              },
            };
          }),
        };
      });
      if (changed)
        await query
          .updateTable('authorizationPermissionSets')
          .set({ grants: JSON.stringify(grants) })
          .where('id', '=', set.id)
          .execute();
    }
    await conversion.up(context);
  },

  async down(context) {
    await conversion.down?.(context);
    await context.builder.dropCollection(journal);
  },
});

export default migration;
