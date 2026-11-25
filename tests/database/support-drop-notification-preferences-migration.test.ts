import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 25, 9));

// The support feature's own preferences table goes, rows and all, so the notification plugin can take its name right
// after; `down` makes it again, empty, one row per person.
describeMigration('202611220004_drop_support_notification_preferences', {
  sources: [
    {
      packageName: 'support-drop-notification-preferences-test',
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
  up: async ({ expectCollection }) => {
    await expectCollection('notificationPreferences').not.toExist();
  },
  down: async ({ connection, expectCollection }) => {
    await expectCollection('notificationPreferences').toExist();
    expect(
      await connection.query
        .selectFrom('notificationPreferences')
        .select('id')
        .execute(),
    ).toEqual([]);
    const row = (id: string) => ({
      id,
      userId: 'u1',
      types: '{}',
      createdAt: now,
      updatedAt: now,
      version: 1,
    });
    await connection.query
      .insertInto('notificationPreferences')
      .values(row('p1'))
      .execute();
    await expect(
      connection.query
        .insertInto('notificationPreferences')
        .values(row('p2'))
        .execute(),
    ).rejects.toThrow();
  },
});
