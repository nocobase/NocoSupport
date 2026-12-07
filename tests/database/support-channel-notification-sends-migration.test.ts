import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

// The application's earlier migrations move data into these plugins' tables, so they run beside them.
const plugin = (name: string) =>
  path.resolve(
    import.meta.dirname,
    `../../packages/${name}/database/migrations`,
  );
const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-channel-notification-sends-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
  ...[
    'app-plugin-messaging',
    'app-plugin-connections',
    'app-plugin-teams',
    'app-plugin-issue-tracking',
  ].map((name) => ({
    packageName: `@nocobase/${name}`,
    directory: plugin(name),
  })),
];

const send = (id: string, ruleId: string, factKey: string) => ({
  id,
  ruleId,
  factKey,
  notificationId: null,
  createdAt: new Date(),
});

describeMigration('202612070030_add_support_channel_notification_sends', {
  sources,
  before: async ({ connection }) => {
    await connection.query
      .insertInto('channelNotificationRules')
      .values({
        id: 'r-1',
        event: 'ticketCreated',
        connectionId: 'connection-1',
        channelId: '100000000000000001',
        enabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
  },
  up: async ({ connection }) => {
    // A rule from before waits no minutes; a new one may. (The migration runs up again after its down, which kept r-2.)
    const before = await connection.query
      .selectFrom('channelNotificationRules')
      .select(['id', 'delayMinutes'])
      .where('id', '=', 'r-1')
      .execute();
    expect(before).toEqual([{ id: 'r-1', delayMinutes: null }]);
    await connection.query
      .deleteFrom('channelNotificationRules')
      .where('id', '=', 'r-2')
      .execute();
    await connection.query
      .insertInto('channelNotificationRules')
      .values({
        id: 'r-2',
        event: 'ticketUnassigned',
        connectionId: 'connection-1',
        channelId: '100000000000000001',
        delayMinutes: 30,
        enabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
    const sends = () => connection.query.insertInto('channelNotificationSends');
    await sends()
      .values(send('s-1', 'r-2', 'ticket-1'))
      .execute();
    await sends()
      .values(send('s-2', 'r-1', 'ticket-1'))
      .execute();
    // A fact is recorded once per rule.
    await expect(
      sends()
        .values(send('s-3', 'r-2', 'ticket-1'))
        .execute(),
    ).rejects.toThrow();
    const stored = await connection.query
      .selectFrom('channelNotificationSends')
      .select(['id', 'notificationId'])
      .orderBy('id', 'asc')
      .execute();
    expect(stored).toEqual([
      { id: 's-1', notificationId: null },
      { id: 's-2', notificationId: null },
    ]);
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('channelNotificationSends')
        .select('id')
        .execute(),
    ).rejects.toThrow();
    await expect(
      connection.query
        .selectFrom('channelNotificationRules')
        .select('delayMinutes')
        .execute(),
    ).rejects.toThrow();
    // The rules stay.
    const rules = await connection.query
      .selectFrom('channelNotificationRules')
      .select('id')
      .orderBy('id', 'asc')
      .execute();
    expect(rules.map((rule) => rule.id)).toEqual(['r-1', 'r-2']);
  },
});
