import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// An attachment the upload policy refuses is left out of a mail's ticket rather than keeping the whole mail out: what
// each was called and why it was left out, so the ticket can say so beside the message. Empty when nothing was left
// out, as for all mail processed before this, which a refused attachment kept out of its ticket altogether.
const migration: MigrationDefinition = defineMigration({
  name: '202611110400_add_support_mail_refused_files',
  async up({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.json('refusedFiles', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.dropField('refusedFiles');
    });
  },
});

export default migration;
