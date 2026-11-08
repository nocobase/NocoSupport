import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-knowledge-gaps-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611070030_create_support_knowledge_gaps', {
  sources,
  up: async ({ connection }) => {
    await connection.query
      .selectFrom('supportKnowledgeGaps')
      .select(['ticketId', 'runId', 'question', 'status', 'resolvedById'])
      .execute();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportKnowledgeGaps')
        .select('id')
        .execute(),
    ).rejects.toThrow();
  },
});
