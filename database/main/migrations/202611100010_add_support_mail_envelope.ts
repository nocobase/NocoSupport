import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Who a mail that went into a ticket came from and who it was copied to, as its message there shows them:
// `{ from: { address, name? } | null, cc: { address, name? }[] }`. Kept apart from the mail's snapshot, which holds its
// whole text and can be large, so the ticket reads only this. Filled from the snapshot for mail already in tickets;
// null for mail that went into none.
type Address = { address: string; name?: string };

const addressOf = (value: unknown): Address | null => {
  const item = value as { address?: unknown; name?: unknown } | null | undefined;
  const address = typeof item?.address === 'string' ? item.address.trim() : '';
  if (!address) return null;
  const name = typeof item?.name === 'string' ? item.name.trim() : '';
  return name ? { address, name } : { address };
};

const envelopeOf = (snapshot: unknown) => {
  const item = (typeof snapshot === 'string' ? JSON.parse(snapshot) : snapshot) as {
    message?: { from?: unknown; cc?: unknown };
  } | null;
  const cc = Array.isArray(item?.message?.cc) ? item.message.cc : [];
  return {
    from: addressOf(item?.message?.from),
    cc: cc.map(addressOf).filter((value): value is Address => value !== null),
  };
};

const migration: MigrationDefinition = defineMigration({
  name: '202611100010_add_support_mail_envelope',
  async up({ builder, query }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.json('envelope', { nullable: true });
    });
    const rows = await query
      .selectFrom('supportMailMessages')
      .select(['id', 'snapshot'])
      .where('outcome', 'in', ['created', 'added'])
      .execute();
    for (const row of rows)
      await query
        .updateTable('supportMailMessages')
        .set({ envelope: JSON.stringify(envelopeOf(row.snapshot)) })
        .where('id', '=', row.id)
        .execute();
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.dropField('envelope');
    });
  },
});

export default migration;
