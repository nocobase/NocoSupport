import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// When incoming mail was ignored, by a person or by the automatic filter, so the ignored list can say and sort by it.
// Mail ignored before this has no such time: it takes the time it was recorded, the closest known.
const migration: MigrationDefinition = defineMigration({
  name: '202611070110_add_support_mail_ignored_at',
  async up({ builder, query }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.datetimeTz('ignoredAt', { nullable: true });
    });
    const rows = await query
      .selectFrom('supportMailMessages')
      .select(['id', 'createdAt'])
      .where('state', '=', 'ignored')
      .execute();
    for (const row of rows)
      await query
        .updateTable('supportMailMessages')
        .set({ ignoredAt: row.createdAt })
        .where('id', '=', row.id)
        .execute();
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.dropField('ignoredAt');
    });
  },
});

export default migration;
