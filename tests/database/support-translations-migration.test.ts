import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-translations-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611111000_create_support_translations', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('supportTranslations').toHaveField('sourceKey', {
      nullable: false,
    });
    await expectCollection('supportTranslations').toHaveField('text', {
      nullable: true,
    });
    await expectCollection('tickets').toHaveField('customerLanguage', {
      nullable: true,
    });
    await expectCollection('tickets').toHaveField('customerLanguageSource', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    const tickets = await expectCollection('tickets').toExist();
    expect(Object.keys(tickets.fields)).not.toContain('customerLanguage');
    expect(Object.keys(tickets.fields)).not.toContain('customerLanguageSource');
  },
});
