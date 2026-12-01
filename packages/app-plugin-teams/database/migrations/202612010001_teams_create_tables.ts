import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Where each Teams channel is served from, by connection: Microsoft sends a service address with every activity, says to
// keep it for sending into that channel, and may change it. The team a channel belongs to is kept too, for the
// lifecycle events that name only the team.

const migration: MigrationDefinition = defineMigration({
  name: '202612010001_teams_create_tables',
  async up({ builder }) {
    await builder.createCollection('teamsChannels', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('connectionId', { length: 64, nullable: false });
      c.string('chatId', { length: 255, nullable: false });
      c.string('serviceUrl', { length: 512, nullable: false });
      c.string('teamId', { length: 255, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.unique(['connectionId', 'chatId']);
      c.index(['connectionId', 'teamId']);
    });
  },
  async down({ builder }) {
    await builder.dropCollection('teamsChannels');
  },
});

export default migration;
