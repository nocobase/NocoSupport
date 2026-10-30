import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-files-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202610300014_create_support_files', {
  sources,
  up: async ({ expectCollection }) => {
    const files = await expectCollection('supportFiles').toExist();
    for (const field of [
      'id',
      'disk',
      'key',
      'filename',
      'ext',
      'mimeType',
      'size',
      'createdAt',
      'updatedAt',
      'uploadedById',
      'ownerType',
      'ownerId',
      'attachedAt',
    ])
      expect(Object.keys(files.fields)).toContain(field);
    await expectCollection('supportFiles').toHaveField('ownerId', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('supportFiles').not.toExist();
    await expectCollection('assignmentRules').toExist();
  },
});
