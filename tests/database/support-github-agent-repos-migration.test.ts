import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-github-agent-repos-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611190200_add_github_agent_repos', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('supportGithubApps').toHaveField('agentRepos', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    const apps = await expectCollection('supportGithubApps').toExist();
    expect(Object.keys(apps.fields)).not.toContain('agentRepos');
    expect(Object.keys(apps.fields)).toContain('defaultRepo');
  },
});
