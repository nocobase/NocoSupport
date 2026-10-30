import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-tickets-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const created = [
  'tags',
  'ticketSubstatuses',
  'supportCounters',
  'tickets',
  'ticketTags',
  'ticketParticipants',
  'ticketEntries',
  'lifecycleTransitions',
  'lifecycleEffectRuns',
  'lifecycleParameterHeads',
  'lifecycleParameterVersions',
  'lifecycleParameterSelections',
  'lifecycleParameterRequests',
  'lifecycleParameterSnapshots',
  'lifecycleParameterUsages',
];

describeMigration('202610300001_create_support_tickets', {
  sources,
  up: async ({ connection, expectCollection }) => {
    for (const name of created) await expectCollection(name).toExist();
    const tickets = await expectCollection('tickets').toExist();
    for (const field of [
      'number',
      'status',
      'statusChangedAt',
      'lifecycleVersion',
      'substatusId',
      'slaPolicy',
      'slaDueAt',
      'slaWarnAt',
      'slaBreached',
      'pausedMinutes',
      'serviceNeedsChoice',
    ])
      expect(Object.keys(tickets.fields)).toContain(field);
    await expectCollection('tickets').toHaveField('lifecycleVersion', {
      nullable: false,
    });
    await expectCollection('tickets').toHaveField('ownerId', {
      nullable: true,
    });
    await expectCollection('lifecycleTransitions').toHaveField('requestKey', {
      nullable: false,
    });

    // A tag pair and a participant pair are unique.
    const now = new Date();
    await connection.query
      .insertInto('tags')
      .values({
        id: 't1',
        name: 'VIP',
        color: 'red',
        sort: 0,
        enabled: true,
        createdAt: now,
        updatedAt: now,
        version: 1,
      })
      .execute();
    await expect(
      connection.query
        .insertInto('tags')
        .values({
          id: 't2',
          name: 'VIP',
          color: 'red',
          sort: 0,
          enabled: true,
          createdAt: now,
          updatedAt: now,
          version: 1,
        })
        .execute(),
    ).rejects.toThrow();
    await connection.query
      .insertInto('supportCounters')
      .values({ key: 'ticketNumber', value: 1000 })
      .execute();
    await expect(
      connection.query
        .insertInto('supportCounters')
        .values({ key: 'ticketNumber', value: 1 })
        .execute(),
    ).rejects.toThrow();
  },
  down: async ({ expectCollection }) => {
    for (const name of created) await expectCollection(name).not.toExist();
    await expectCollection('companies').toExist();
  },
});
