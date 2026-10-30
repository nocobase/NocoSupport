import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-inbox-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202610300011_create_support_inbox', {
  sources,
  up: async ({ connection, expectCollection }) => {
    const notices = await expectCollection('supportNotices').toExist();
    for (const field of [
      'factKey',
      'userId',
      'kind',
      'type',
      'subjectType',
      'subjectId',
      'decisionKey',
      'data',
      'title',
      'body',
      'targetPath',
      'status',
      'attempts',
      'notificationId',
      'resolvedAt',
      'outcome',
    ])
      expect(Object.keys(notices.fields)).toContain(field);
    await expectCollection('supportNotices').toHaveField('notificationId', {
      nullable: true,
    });
    await expectCollection('notificationPreferences').toExist();
    const now = new Date();
    // A fact is recorded once.
    const notice = (id: string) => ({
      id,
      factKey: 'ticketAssigned:entry-1',
      userId: 'u1',
      kind: 'info',
      type: 'ticketAssigned',
      title: 'Assigned',
      body: 'NS-1001',
      status: 'pending',
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    });
    await connection.query
      .insertInto('supportNotices')
      .values(notice('a'))
      .execute();
    await expect(
      connection.query
        .insertInto('supportNotices')
        .values(notice('b'))
        .execute(),
    ).rejects.toThrow();
    // One preferences row per person.
    const preferences = (id: string) => ({
      id,
      userId: 'u1',
      types: JSON.stringify({ ticketAssigned: false }),
      createdAt: now,
      updatedAt: now,
      version: 1,
    });
    await connection.query
      .insertInto('notificationPreferences')
      .values(preferences('p1'))
      .execute();
    await expect(
      connection.query
        .insertInto('notificationPreferences')
        .values(preferences('p2'))
        .execute(),
    ).rejects.toThrow();
  },
  down: async ({ expectCollection }) => {
    for (const name of ['supportNotices', 'notificationPreferences'])
      await expectCollection(name).not.toExist();
    await expectCollection('approvals').toExist();
  },
});
