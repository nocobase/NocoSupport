import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-ticket-activity-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
  {
    packageName: '@nocobase/app-plugin-authentication',
    directory: path.resolve(
      import.meta.dirname,
      '../../node_modules/@nocobase/app-plugin-authentication/dist/database/migrations',
    ),
  },
];

describeMigration('202610300007_add_ticket_customer_activity', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('tickets').toHaveField('customerActivityAt', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    const tickets = await expectCollection('tickets').toExist();
    expect(Object.keys(tickets.fields)).not.toContain('customerActivityAt');
  },
});
