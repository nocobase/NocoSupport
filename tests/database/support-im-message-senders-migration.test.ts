import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-im-message-senders-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611121800_add_support_im_message_senders', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('supportImMessages').toHaveField('senderName', {
      nullable: true,
    });
    await expectCollection('supportImMessages').toHaveField('refusedFiles', {
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    const messages = await expectCollection('supportImMessages').toExist();
    expect(Object.keys(messages.fields)).not.toContain('senderName');
    expect(Object.keys(messages.fields)).not.toContain('refusedFiles');
  },
});
