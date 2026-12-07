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
    packageName: 'support-channel-notification-rules-test',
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

const row = (id: string, channelId: string | null) => ({
  id,
  event: 'ticketCreated',
  connectionId: 'connection-1',
  channelId,
  createdAt: new Date(),
  updatedAt: new Date(),
});

describeMigration('202612070010_create_support_channel_notification_rules', {
  sources,
  up: async ({ connection }) => {
    const rules = () => connection.query.insertInto('channelNotificationRules');
    await rules().values(row('r-1', '100000000000000001')).execute();
    await rules().values(row('r-2', '100000000000000002')).execute();
    await rules().values(row('r-3', null)).execute();
    // The same event to the same channel is stored once.
    await expect(
      rules().values(row('r-4', '100000000000000001')).execute(),
    ).rejects.toThrow();
    const stored = await connection.query
      .selectFrom('channelNotificationRules')
      .select(['id', 'enabled', 'channelId'])
      .orderBy('id', 'asc')
      .execute();
    expect(stored.map((rule) => rule.id)).toEqual(['r-1', 'r-2', 'r-3']);
    // Enabled unless said otherwise; a webhook's rule has no channel.
    expect(stored.every((rule) => Boolean(rule.enabled))).toBe(true);
    expect(stored[2]!.channelId).toBeNull();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('channelNotificationRules')
        .select('id')
        .execute(),
    ).rejects.toThrow();
  },
});
