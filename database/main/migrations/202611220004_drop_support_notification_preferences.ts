import {
  defineMigration,
  type CollectionBuilder,
  type MigrationDefinition,
} from '@nocobase/db';

// Each colleague's choice of which support notification types reached their inbox was kept in
// `notificationPreferences`. The support types are now the notification plugin's kinds `support.<type>`, which the
// plugin always delivers in the inbox, so there is no choice left to keep; and its
// `202611220005_notification_kinds_and_preferences` takes the name `notificationPreferences` for its own table, of
// person, kind and channel. The old table is dropped first, so that migration finds the name free on every database:
// pending migrations run ordered by name across the application and its plugins. `down` makes the table again, empty,
// field for field as `202610300011_create_support_inbox` made it: the choices dropped are not restored.

const createPreferences = (builder: {
  createCollection: CollectionBuilder['createCollection'];
}) =>
  builder.createCollection('notificationPreferences', (collection) => {
    collection.string('id', { length: 36, nullable: false });
    collection.string('userId', { length: 64, nullable: false });
    // `{ [type]: boolean }`; a type left out is on.
    collection.json('types', { nullable: false });
    collection.datetimeTz('createdAt', { nullable: false });
    collection.datetimeTz('updatedAt', { nullable: false });
    collection.integer('version', { nullable: false, defaultValue: 1 });
    collection.optimisticLock('version');
    collection.primary('id', { name: 'pk_notification_preferences' });
    collection.unique('userId', { name: 'uq_notification_preferences_user' });
  });

const migration: MigrationDefinition = defineMigration({
  name: '202611220004_drop_support_notification_preferences',
  async up({ builder }) {
    await builder.dropCollection('notificationPreferences');
  },
  async down({ builder }) {
    await createPreferences(builder);
  },
});

export default migration;
