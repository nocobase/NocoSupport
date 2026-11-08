import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A support mailbox sends one acknowledgement, in whatever language it is written in. It kept an English and a
// Chinese text and a language that chose between them; each mailbox keeps the text it was sending.
const migration: MigrationDefinition = defineMigration({
  name: '202611070070_merge_support_mailbox_ack',
  async up({ builder, query }) {
    await builder.alterCollection('supportMailboxes', (c) => {
      c.text('ack', { nullable: false, defaultValue: '' });
    });
    const rows = await query
      .selectFrom('supportMailboxes')
      .select(['id', 'ackEn', 'ackZh', 'locale'])
      .execute();
    for (const row of rows)
      await query
        .updateTable('supportMailboxes')
        .set({ ack: row.locale === 'zh-CN' ? row.ackZh : row.ackEn })
        .where('id', '=', row.id)
        .execute();
    await builder.alterCollection('supportMailboxes', (c) => {
      c.dropField('ackEn');
      c.dropField('ackZh');
      c.dropField('locale');
    });
  },
  async down({ builder, query }) {
    await builder.alterCollection('supportMailboxes', (c) => {
      c.text('ackEn', { nullable: false, defaultValue: '' });
      c.text('ackZh', { nullable: false, defaultValue: '' });
      c.string('locale', { length: 16, nullable: false, defaultValue: 'en-US' });
    });
    // Which language the text was in is not known: it goes back as both, sent as English.
    const rows = await query
      .selectFrom('supportMailboxes')
      .select(['id', 'ack'])
      .execute();
    for (const row of rows)
      await query
        .updateTable('supportMailboxes')
        .set({ ackEn: row.ack, ackZh: row.ack, locale: 'en-US' })
        .where('id', '=', row.id)
        .execute();
    await builder.alterCollection('supportMailboxes', (c) => {
      c.dropField('ack');
    });
  },
});

export default migration;
