import { encodeAuthorizationTitle } from '@nocobase/authorization/core';
import { defineSeed } from '@nocobase/db';

// The support agent and supervisor permission sets, as the stored rows their grants become. The seed spells them
// out rather than importing the server's declarations, so it loads wherever seeds run. The resource, action and
// data scope names are those of server/support/resources.ts; the startup scan of stored permission sets reports any
// that drift from it. An existing set of the same key is an administrator's and is left as it is. Nobody is
// assigned: an administrator gives people these sets under Users.

const APP_NS = '@nocobase/i18n/application';
const all = 'allRecords';

const page = (id: string) => ({
  resource: { type: 'page', id },
  actions: [{ action: 'access' }],
});

const composite = (id: string, actions: Record<string, Record<string, string>>) => ({
  resource: { type: 'composite', id },
  actions: Object.entries(actions).map(([action, scopes]) => ({
    action,
    policy: { type: 'composite', scopes },
  })),
});

const pages = [page('support.companies'), page('support.contacts')];
const companies = { companies: all };
const contacts = { contacts: all, companies: all };
const services = { companyServices: all, services: all };

const sets = [
  {
    key: 'support-agent',
    title: { key: 'authz.permissionSets.agent', ns: APP_NS },
    grants: [
      ...pages,
      composite('support.companies', {
        view: companies,
        create: companies,
        edit: companies,
      }),
      composite('support.contacts', {
        view: contacts,
        create: contacts,
        edit: contacts,
      }),
      composite('support.companyServices', {
        view: { ...services, companies: all },
      }),
    ],
  },
  {
    key: 'support-supervisor',
    title: { key: 'authz.permissionSets.supervisor', ns: APP_NS },
    grants: [
      ...pages,
      composite('support.companies', {
        view: companies,
        create: companies,
        edit: companies,
        delete: companies,
      }),
      composite('support.contacts', {
        view: contacts,
        create: contacts,
        edit: contacts,
        delete: { contacts: all },
      }),
      composite('support.companyServices', {
        view: { ...services, companies: all },
        create: { ...services, companies: all },
        edit: services,
        delete: services,
      }),
      {
        resource: { type: 'settings', id: 'support.services' },
        actions: [{ action: 'read' }, { action: 'update' }],
      },
    ],
  },
];

export default defineSeed({
  name: '202610290003_support_permission_sets',
  transaction: true,
  async run({ query }) {
    const now = new Date();
    for (const set of sets) {
      const existing = await query
        .selectFrom('authorizationPermissionSets')
        .select('id')
        .where('key', '=', set.key)
        .executeTakeFirst();
      if (existing) continue;
      await query
        .insertInto('authorizationPermissionSets')
        .values({
          id: set.key,
          key: set.key,
          title: encodeAuthorizationTitle(set.title),
          grants: JSON.stringify(set.grants),
          createdAt: now,
          updatedAt: now,
        })
        .execute();
    }
  },
});
