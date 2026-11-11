import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Who owns a new NocoBase Studio issue when the task's owner has no account there with the same email: a Studio user's
// id, picked in settings. A service account's key (an organization key) owns nothing on Studio, so an issue it opens
// names a person; a person's key owns its issues itself. Empty on the row before this.
const migration: MigrationDefinition = defineMigration({
  name: '202611110200_add_studio_default_owner',
  async up({ builder }) {
    await builder.alterCollection('supportStudioApps', (c) => {
      c.string('defaultOwner', { length: 64, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportStudioApps', (c) => {
      c.dropField('defaultOwner');
    });
  },
});

export default migration;
