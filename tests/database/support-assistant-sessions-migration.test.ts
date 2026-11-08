import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-assistant-sessions-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611070050_create_support_assistant_sessions', {
  sources,
  up: async ({ connection }) => {
    await connection.query
      .selectFrom('supportAssistantSessions')
      .select(['ticketId', 'userId', 'sessionId'])
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportAssistantSessions')
        .select('id')
        .execute(),
    ).rejects.toThrow();
  },
});
