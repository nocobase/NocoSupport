import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-entry-originals-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611112000_add_ticket_entry_originals', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('ticketEntries').toHaveField('originalContent', {
      nullable: true,
    });
    await expectCollection('ticketEntries').toHaveField('originalLanguage', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    const entries = await expectCollection('ticketEntries').toExist();
    expect(Object.keys(entries.fields)).not.toContain('originalContent');
    expect(Object.keys(entries.fields)).not.toContain('originalLanguage');
  },
});
