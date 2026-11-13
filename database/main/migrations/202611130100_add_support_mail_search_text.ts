import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// What a mail is found by in the support mail list's search: its subject and its sender's name and address, lower
// case, one line. Kept beside the snapshot, which is JSON no dialect searches alike. Filled from the snapshot for the
// mail already kept.
const searchTextOf = (snapshot: unknown): string => {
  const item = (typeof snapshot === 'string' ? JSON.parse(snapshot) : snapshot) as {
    message?: {
      subject?: unknown;
      from?: { name?: unknown; address?: unknown } | null;
    };
  } | null;
  const message = item?.message;
  return [message?.subject, message?.from?.name, message?.from?.address]
    .filter((part): part is string => typeof part === 'string' && part.trim() !== '')
    .map((part) => part.trim())
    .join(' ')
    .toLowerCase();
};

const migration: MigrationDefinition = defineMigration({
  name: '202611130100_add_support_mail_search_text',
  async up({ builder, query }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.text('searchText', { nullable: true });
    });
    const rows = await query
      .selectFrom('supportMailMessages')
      .select(['id', 'snapshot'])
      .execute();
    for (const row of rows)
      await query
        .updateTable('supportMailMessages')
        .set({ searchText: searchTextOf(row.snapshot) })
        .where('id', '=', row.id)
        .execute();
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.dropField('searchText');
    });
  },
});

export default migration;
