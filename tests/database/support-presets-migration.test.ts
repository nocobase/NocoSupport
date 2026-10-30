import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-presets-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202610300012_create_support_presets', {
  sources,
  up: async ({ expectCollection }) => {
    const rules = await expectCollection('assignmentRules').toExist();
    for (const field of [
      'name',
      'sort',
      'enabled',
      'serviceIds',
      'tagIds',
      'sources',
      'priorities',
      'weekdays',
      'timeFrom',
      'timeTo',
      'timezone',
      'strategy',
      'assigneeIds',
      'version',
    ])
      expect(Object.keys(rules.fields)).toContain(field);
    await expectCollection('assignmentRules').toHaveField('weekdays', {
      nullable: true,
    });
    await expectCollection('assignmentRules').toHaveField('name', {
      nullable: false,
    });
    await expectCollection('assignmentRules').toHaveField('assigneeIds', {
      nullable: false,
    });
    await expectCollection('supportSettings').toHaveField('version', {
      nullable: false,
    });
    await expectCollection('supportSettingChanges').toHaveField('previous', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    for (const name of [
      'assignmentRules',
      'supportSettings',
      'supportSettingChanges',
    ])
      await expectCollection(name).not.toExist();
    await expectCollection('supportNotices').toExist();
  },
});
