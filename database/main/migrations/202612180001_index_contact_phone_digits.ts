import { defineMigration, type MigrationDefinition } from '@nocobase/db';

const index = 'ix_contacts_phone_digits';

const migration: MigrationDefinition = defineMigration({
  name: '202612180001_index_contact_phone_digits',
  // SQLite rebuilds this referenced table on rollback. Allow a partially applied upgrade to resume.
  transaction: false,
  async up({ builder, query }) {
    const contacts = await builder.getCollection('contacts');
    if (!contacts?.fields?.some((field) => field.name === 'phoneDigits'))
      await builder.alterCollection('contacts', (c) => {
        c.string('phoneDigits', { length: 64, nullable: true });
      });
    let after: string | undefined;
    for (;;) {
      let page = query
        .selectFrom('contacts')
        .select(['id', 'phone'])
        .where('phone', 'is not', null)
        .where('phoneDigits', 'is', null);
      if (after !== undefined) page = page.where('id', '>', after);
      const rows = await page.orderBy('id', 'asc').limit(500).execute();
      if (!rows.length) break;
      for (const row of rows) {
        const digits = String(row.phone).replace(/\D/gu, '');
        if (digits)
          await query
            .updateTable('contacts')
            .set({ phoneDigits: digits })
            .where('id', '=', row.id)
            .where('phone', '=', row.phone)
            .execute();
      }
      after = String(rows[rows.length - 1].id);
    }
    if (!contacts?.indexes?.some((item) => item.name === index))
      await builder.alterCollection('contacts', (c) => {
        c.index(['phoneDigits', 'employed', 'id'], { name: index });
      });
  },
  async down({ builder }) {
    const contacts = await builder.getCollection('contacts');
    if (contacts?.indexes?.some((item) => item.name === index))
      await builder.alterCollection('contacts', (c) => {
        c.dropIndex(index);
      });
    if (contacts?.fields?.some((field) => field.name === 'phoneDigits'))
      await builder.alterCollection('contacts', (c) => {
        c.dropField('phoneDigits');
      });
  },
});
export default migration;
