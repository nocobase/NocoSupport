import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A support mailbox's own sent copies were set aside as automatic mail is (`MAIL_FILTERED`), so one that did not map
// to its reply showed among ignored mail. They take a reason of their own (`MAIL_SENT`), listed nowhere; each is told
// by its sender being a support mailbox's address.
const senderOf = (snapshot: unknown): string => {
  const item = (typeof snapshot === 'string' ? JSON.parse(snapshot) : snapshot) as {
    message?: { from?: { address?: string } };
  } | null;
  return (item?.message?.from?.address ?? '').trim().toLowerCase();
};

const migration: MigrationDefinition = defineMigration({
  name: '202611080010_label_support_mail_sent_copies',
  async up({ query }) {
    const addresses = new Set(
      (await query.selectFrom('supportMailboxes').select(['address']).execute()).map(
        (row) => String(row.address).trim().toLowerCase(),
      ),
    );
    const rows = await query
      .selectFrom('supportMailMessages')
      .select(['id', 'snapshot'])
      .where('reason', '=', 'MAIL_FILTERED')
      .execute();
    for (const row of rows)
      if (addresses.has(senderOf(row.snapshot)))
        await query
          .updateTable('supportMailMessages')
          .set({ reason: 'MAIL_SENT' })
          .where('id', '=', row.id)
          .execute();
  },
  async down({ query }) {
    await query
      .updateTable('supportMailMessages')
      .set({ reason: 'MAIL_FILTERED' })
      .where('reason', '=', 'MAIL_SENT')
      .execute();
  },
});

export default migration;
