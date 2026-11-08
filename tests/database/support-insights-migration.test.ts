import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-insights-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611070100_create_support_insights', {
  sources,
  up: async ({ connection }) => {
    await connection.query
      .insertInto('supportInsights')
      .values({
        id: randomUUID(),
        runId: randomUUID(),
        periodStart: new Date('2026-11-01T00:00:00Z'),
        periodEnd: new Date('2026-11-08T00:00:00Z'),
        tickets: 12,
        previousTickets: 8,
        themes: '[]',
        spikes: '[]',
        createdAt: new Date(),
      })
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportInsights').select('id').execute(),
    ).rejects.toThrow();
  },
});
