import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Attachments: the File Repository collection of `@nocobase/app-plugin-file` (its fixed columns, id to updatedAt),
// with what the support feature adds. `uploadedById` is stamped by the upload's Policy; `ownerType`/`ownerId` name
// the record a file was attached to (null while it waits, for its uploader alone, to be attached or to expire). Every
// field is spelled out here.
const migration: MigrationDefinition = defineMigration({
  name: '202610300014_create_support_files',
  async up({ builder }) {
    await builder.createCollection('supportFiles', (collection) => {
      collection.uuid('id').primary().notNull();
      collection.string('disk', { length: 255 }).notNull();
      collection.text('key').notNull();
      collection.text('filename').notNull();
      collection.string('ext', { length: 32 }).notNull();
      collection.string('mimeType', { length: 255 }).notNull();
      collection.bigInt('size').notNull();
      collection.datetimeTz('createdAt').notNull();
      collection.datetimeTz('updatedAt').notNull();
      collection.string('uploadedById', { length: 64 }).nullable();
      collection.string('ownerType', { length: 16 }).nullable();
      collection.string('ownerId', { length: 64 }).nullable();
      collection.datetimeTz('attachedAt').nullable();
      collection.index(['ownerType', 'ownerId'], {
        name: 'ix_support_files_owner',
      });
      collection.index('uploadedById', { name: 'ix_support_files_uploader' });
      collection.index('createdAt', { name: 'ix_support_files_created' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportFiles');
  },
});

export default migration;
