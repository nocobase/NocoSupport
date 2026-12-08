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
    packageName: 'support-channel-notification-channel-test',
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

const FEISHU_GROUP = 'oc_0123456789abcdef0123456789abcdef';

const rule = (id: string, channelId: string) => ({
  id,
  event: 'ticketCreated',
  connectionId: 'connection-1',
  channelId,
  enabled: true,
  createdAt: new Date(),
  updatedAt: new Date(),
});

describeMigration('202612070040_widen_support_channel_notification_channel', {
  sources,
  before: async ({ connection }) => {
    await connection.query
      .insertInto('channelNotificationRules')
      .values(rule('r-1', '100000000000000001'))
      .execute();
  },
  up: async ({ connection }) => {
    await connection.query
      .deleteFrom('channelNotificationRules')
      .where('id', '=', 'r-2')
      .execute();
    await connection.query
      .insertInto('channelNotificationRules')
      .values(rule('r-2', FEISHU_GROUP))
      .execute();
    await connection.query
      .insertInto('channelNotificationSends')
      .values({
        id: 's-1',
        ruleId: 'r-2',
        factKey: 'ticket-1',
        notificationId: null,
        createdAt: new Date(),
      })
      .execute();
    const rules = await connection.query
      .selectFrom('channelNotificationRules')
      .select(['id', 'channelId'])
      .orderBy('id', 'asc')
      .execute();
    expect(rules).toEqual([
      { id: 'r-1', channelId: '100000000000000001' },
      { id: 'r-2', channelId: FEISHU_GROUP },
    ]);
    // The same event and target is still stored once.
    await expect(
      connection.query
        .insertInto('channelNotificationRules')
        .values(rule('r-3', FEISHU_GROUP))
        .execute(),
    ).rejects.toThrow();
  },
  down: async ({ connection }) => {
    // A Feishu group's rule no longer fits, and goes with what it recorded; a Discord channel's stays.
    const rules = await connection.query
      .selectFrom('channelNotificationRules')
      .select('id')
      .orderBy('id', 'asc')
      .execute();
    expect(rules.map((row) => row.id)).toEqual(['r-1']);
    const sends = await connection.query
      .selectFrom('channelNotificationSends')
      .select('id')
      .execute();
    expect(sends).toEqual([]);
  },
});
