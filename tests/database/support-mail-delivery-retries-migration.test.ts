import path from 'node:path';
import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

describeMigration('202612170001_add_support_mail_delivery_retries', {
  sources: [
    {
      packageName: 'support-mail-retries-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
    // Earlier application migrations transfer records into these plugins.
    ...[
      'app-plugin-messaging',
      'app-plugin-connections',
      'app-plugin-teams',
      'app-plugin-issue-tracking',
    ].map((name) => ({
      packageName: `@nocobase/${name}`,
      directory: path.resolve(
        import.meta.dirname,
        `../../packages/${name}/database/migrations`,
      ),
    })),
  ],
  up: async ({ expectCollection }) => {
    const { fields, indexes } = await expectCollection(
      'supportMailDeliveries',
    ).toExist();
    expect(fields.attempts).toMatchObject({ type: 'integer', nullable: false });
    expect(fields.nextAttemptAt).toMatchObject({ nullable: true });
    expect(indexes).toContainEqual({
      fields: ['mailboxId', 'status', 'createdAt', 'id'],
      unique: false,
    });
  },
  down: async ({ expectCollection }) => {
    const { fields } = await expectCollection(
      'supportMailDeliveries',
    ).toExist();
    expect(fields).not.toHaveProperty('attempts');
    expect(fields).not.toHaveProperty('nextAttemptAt');
  },
});
