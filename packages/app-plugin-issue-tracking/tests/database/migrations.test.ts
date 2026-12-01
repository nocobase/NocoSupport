import { fileURLToPath } from 'node:url';

import { validateMigrations } from '@nocobase/db';
import { describeMigration } from '@nocobase/app-testing/server';
import { describe, expect, it } from 'vitest';

const directory = fileURLToPath(
  new URL('../../database/migrations', import.meta.url),
);
const sources = [
  { packageName: '@nocobase/app-plugin-issue-tracking', directory },
];

describe('@nocobase/app-plugin-issue-tracking migrations', () => {
  it('loads its migrations', async () => {
    await expect(validateMigrations(directory)).resolves.toHaveLength(1);
  });
});

describeMigration('202612010900_issue_tracking_create_tables', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('issueLinks').toHaveField('key', {
      type: 'string',
      nullable: false,
      length: 255,
    });
    await expectCollection('issueLinks').toHaveField('externalUpdatedAt', {
      type: 'datetimeTz',
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('issueLinks').not.toExist();
  },
});
