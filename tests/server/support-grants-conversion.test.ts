import { randomUUID } from 'node:crypto';

import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';

import migration from '../../database/main/migrations/202612210001_convert_support_grants.js';
import seed from '../../database/main/seeds/202612210002_convert_seeded_support_grants.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

// Support's stored permissions in the new form: what an installation had in roles is converted once by the migration,
// and what the older seeds still write on a new installation by the last seed.

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

function decode(value: unknown): any {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

const OLD = [
  {
    resource: { type: 'composite', id: 'support.tickets' },
    actions: [
      {
        action: 'view',
        policy: {
          type: 'composite',
          scopes: { tickets: 'support.ticketsInvolved' },
        },
      },
      {
        action: 'create',
        policy: { type: 'composite', scopes: { tickets: 'allRecords' } },
      },
      { action: 'handle' },
    ],
  },
  {
    resource: { type: 'composite', id: 'support.contacts' },
    actions: [
      {
        action: 'create',
        policy: {
          type: 'composite',
          scopes: { contacts: 'allRecords', companies: 'allRecords' },
        },
      },
    ],
  },
  {
    resource: { type: 'settings', id: 'support.agent' },
    actions: [{ action: 'read' }, { action: 'evaluate' }],
  },
  {
    resource: { type: 'page', id: 'support.tickets' },
    actions: [{ action: 'access' }],
  },
];

const byId = (grants: any[], id: string, type = 'resource') =>
  grants.find((g) => g.resource.type === type && g.resource.id === id);

test('a new installation holds no old-form support or knowledge grant, and every stored one is valid', async ({
  testApp,
}) => {
  const { container } = testApp.application;
  const sets = await container
    .resolve(databaseManagerToken)
    .connection()
    .query.selectFrom('authorizationPermissionSets')
    .select(['key', 'grants'])
    .execute();
  const authorization = container.resolve(authorizationToken);
  let business = 0;
  for (const set of sets)
    for (const { resource, actions } of decode(set.grants)) {
      expect(['composite', 'settings', 'kb']).not.toContain(resource.type);
      if (resource.type !== 'resource') continue;
      business += 1;
      for (const { action, policy } of actions) {
        const definition = authorization.resources.getAction(
          resource.id,
          action,
        );
        expect(definition, `${set.key} ${resource.id}/${action}`).toBeDefined();
        const slots = new Set(
          authorization.resources
            .get(resource.id)!
            .actions[action]!.scopes?.filter(({ on }) => on !== 'create')
            .map(({ slot }) => slot),
        );
        for (const slot of Object.keys(policy?.scopes ?? {}))
          expect(slots, `${set.key} ${resource.id}/${action}`).toContain(slot);
      }
    }
  expect(business).toBeGreaterThan(0);
});

test('the migration converts a role and reverses it', async ({ testApp }) => {
  const connection = testApp.application.container
    .resolve(databaseManagerToken)
    .connection();
  const context = {
    builder: connection.builder,
    query: connection.query,
    connection,
  } as never;
  // As the application starts it has already run once, over a database without these.
  await migration.down!(context);
  const id = randomUUID();
  const now = new Date();
  await connection.query
    .insertInto('authorizationPermissionSets')
    .values({
      id,
      key: 'conversion-test',
      title: 'Conversion',
      grants: JSON.stringify(OLD),
      revision: randomUUID(),
      createdAt: now,
      updatedAt: now,
    } as never)
    .execute();
  const read = async () =>
    decode(
      (
        await connection.query
          .selectFrom('authorizationPermissionSets')
          .select('grants')
          .where('id', '=', id)
          .executeTakeFirstOrThrow()
      ).grants,
    );

  await migration.up(context);
  const grants = await read();
  expect(grants.some((g: any) => g.resource.type === 'composite')).toBe(false);
  const tickets = byId(grants, 'support.tickets').actions;
  const action = (name: string) => tickets.find((a: any) => a.action === name);
  expect(action('view').policy.scopes).toEqual({
    tickets: 'support.ticketsInvolved',
  });
  expect(action('create').policy).toBeUndefined();
  // The default the action had when a role chose no scope, spelled out.
  expect(action('handle').policy.scopes).toEqual({
    tickets: 'support.ticketsInvolved',
  });
  expect(byId(grants, 'support.contacts').actions[0].policy.scopes).toEqual({
    companies: 'allRecords',
  });
  expect(
    byId(grants, 'support.agent').actions.map((a: any) => a.action),
  ).toEqual(expect.arrayContaining(['read', 'evaluate']));
  expect(byId(grants, 'support.tickets', 'page')).toBeDefined();

  // The seed finds nothing old left to convert.
  await seed.run(context);
  expect(await read()).toEqual(grants);

  await migration.down!(context);
  const back = await read();
  expect(byId(back, 'support.tickets', 'composite')).toBeDefined();
  expect(byId(back, 'support.agent', 'settings')).toBeDefined();
  expect(byId(back, 'support.tickets')).toBeUndefined();

  // And the seed converts the old form to the same thing the migration does.
  await seed.run(context);
  const seeded = await read();
  expect(byId(seeded, 'support.tickets').actions).toEqual(tickets);
  await migration.up(context);
});
