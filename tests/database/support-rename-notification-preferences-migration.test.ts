import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 25, 9));

// A colleague's choice of support notification types moves to `supportNotificationPreferences`, with its rows, so the
// notification plugin can take `notificationPreferences` for its own table right after.
describeMigration('202611220004_rename_support_notification_preferences', {
  sources: [
    {
      packageName: 'support-rename-notification-preferences-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  before: async ({ connection }) => {
    await connection.query
      .insertInto('notificationPreferences')
      .values({
        id: 'p1',
        userId: 'u1',
        types: JSON.stringify({ ticketAssigned: false }),
        createdAt: now,
        updatedAt: now,
        version: 1,
      })
      .execute();
  },
  up: async ({ connection, expectCollection }) => {
    await expectCollection('notificationPreferences').not.toExist();
    await expectCollection('supportNotificationPreferences').toExist();
    const rows = await connection.query
      .selectFrom('supportNotificationPreferences')
      .select(['id', 'userId'])
      .execute();
    expect(rows).toEqual([{ id: 'p1', userId: 'u1' }]);
    // Still one row per person.
    await expect(
      connection.query
        .insertInto('supportNotificationPreferences')
        .values({
          id: 'p2',
          userId: 'u1',
          types: '{}',
          createdAt: now,
          updatedAt: now,
          version: 1,
        })
        .execute(),
    ).rejects.toThrow();
  },
  down: async ({ connection, expectCollection }) => {
    await expectCollection('supportNotificationPreferences').not.toExist();
    const rows = await connection.query
      .selectFrom('notificationPreferences')
      .select(['id'])
      .execute();
    expect(rows).toEqual([{ id: 'p1' }]);
  },
});
