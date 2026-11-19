import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

describeMigration('202611190200_create_support_api_rate_windows', {
  sources: [
    {
      packageName: 'support-api-rate-windows-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ connection, expectCollection }) => {
    const table = 'supportApiRateWindows';
    await expectCollection(table).toExist();
    const id = 'test:read:1800000000000';
    await connection.query
      .insertInto(table)
      .values({ id, count: 1, windowStart: new Date(1_800_000_000_000) })
      .execute();
    const counter = await connection.query
      .selectFrom(table)
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(counter).toMatchObject({ id, count: 1, noted: false });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('supportApiRateWindows').not.toExist();
    await expectCollection('supportApiClients').toExist();
  },
});
