import path from 'node:path';
import { loadMigrations } from '@nocobase/db';
import { expect, it } from 'vitest';

it('keeps SQLite parent table rebuilds out of upgrade transactions', async () => {
  const migrations = await loadMigrations({
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  });
  const parents = new Set<string>();
  const unsafe: string[] = [];
  for (const { migration } of migrations) {
    const up = migration.up.toString();
    for (const [, parent] of up.matchAll(
      /references:\s*\{\s*collection:\s*['"]([^'"]+)['"]/gu,
    )) {
      parents.add(parent);
    }
    // Already shipped. The Knex patch uses native DROP COLUMN for these
    // fields, covered by support-mailbox-ack-migration.test.ts.
    if (migration.name === '202611070070_merge_support_mailbox_ack') continue;
    for (const change of up.split(/\.alterCollection\s*\(/u).slice(1)) {
      if (!/\.dropFields?\s*\(/u.test(change)) continue;
      const table = /^\s*['"]([^'"]+)['"]/u.exec(change)?.[1];
      if ((!table || parents.has(table)) && migration.transaction !== false) {
        unsafe.push(migration.name);
      }
    }
  }
  expect(unsafe).toEqual([]);
  expect(parents.has('supportMailboxes')).toBe(true);
});
