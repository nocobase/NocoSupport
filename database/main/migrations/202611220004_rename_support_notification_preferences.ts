import {
  defineMigration,
  type CollectionBuilder,
  type MigrationDefinition,
} from '@nocobase/db';

// Each colleague's choice of which support notification types they receive was kept in `notificationPreferences`, a
// name the notification plugin's `202611220005_notification_kinds_and_preferences` now takes for its own table, of
// person, kind and channel. Moved first, so that migration finds the name free on every database, new or upgraded:
// pending migrations run ordered by name across the application and its plugins. The table is made again under the new
// name, every field spelled out, its rows copied and the old one dropped, as the builder does not rename a collection
// whose metadata it cannot move with it; `down` is the same in reverse.

/** The preferences table, field for field as `202610300011_create_support_inbox` made it. */
const preferences =
  (builder: { createCollection: CollectionBuilder['createCollection'] }) =>
  async (name: string, constraints: { pk: string; uq: string }) =>
    builder.createCollection(name, (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('userId', { length: 64, nullable: false });
      // `{ [type]: boolean }`; a type left out is on.
      collection.json('types', { nullable: false });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('id', { name: constraints.pk });
      collection.unique('userId', { name: constraints.uq });
    });

const COLUMNS = [
  'id',
  'userId',
  'types',
  'createdAt',
  'updatedAt',
  'version',
] as const;

const migration: MigrationDefinition = defineMigration({
  name: '202611220004_rename_support_notification_preferences',
  async up({ builder, query }) {
    await preferences(builder)('supportNotificationPreferences', {
      pk: 'pk_support_notification_preferences',
      uq: 'uq_support_notification_preferences_user',
    });
    const rows = await query
      .selectFrom('notificationPreferences')
      .select([...COLUMNS])
      .execute();
    if (rows.length)
      await query
        .insertInto('supportNotificationPreferences')
        .values(rows)
        .execute();
    await builder.dropCollection('notificationPreferences');
  },
  async down({ builder, query }) {
    await preferences(builder)('notificationPreferences', {
      pk: 'pk_notification_preferences',
      uq: 'uq_notification_preferences_user',
    });
    const rows = await query
      .selectFrom('supportNotificationPreferences')
      .select([...COLUMNS])
      .execute();
    if (rows.length)
      await query
        .insertInto('notificationPreferences')
        .values(rows)
        .execute();
    await builder.dropCollection('supportNotificationPreferences');
  },
});

export default migration;
