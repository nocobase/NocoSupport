import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-agent-skills-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611080040_create_support_agent_skills', {
  sources,
  up: async ({ connection }) => {
    const row = {
      slug: 'ticket-triage',
      skillId: 'skill-1',
      shippedHash: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await connection.query
      .insertInto('supportAgentSkills')
      .values(row)
      .execute();
    // One row per shipped skill.
    await expect(
      connection.query
        .insertInto('supportAgentSkills')
        .values({ ...row, skillId: 'skill-2' })
        .execute(),
    ).rejects.toThrow();
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportAgentSkills')
        .select('slug')
        .execute(),
    ).rejects.toThrow();
  },
});
