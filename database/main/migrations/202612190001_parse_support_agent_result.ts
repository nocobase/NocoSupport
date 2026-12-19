import { defineMigration, type MigrationDefinition } from '@nocobase/db';
import type { Knex } from 'knex';

const migration: MigrationDefinition = defineMigration({
  name: '202612190001_parse_support_agent_result',
  async up({ connection }) {
    if (connection.dialect !== 'postgres') return;
    const client = await connection.client<Knex>();
    // PostgreSQL before 16 has no input validation predicate. Keep the cast
    // and its error handler together so a bad legacy result affects only its row.
    // A managed schema reset removes migration history but retains functions.
    await client.raw(`
      create or replace function support_parse_agent_result(json) returns jsonb
      language plpgsql immutable strict as $$
      begin
        return ($1 #>> '{}')::jsonb;
      exception when data_exception then
        return null;
      end;
      $$
    `);
  },
  async down({ connection }) {
    if (connection.dialect !== 'postgres') return;
    const client = await connection.client<Knex>();
    await client.raw('drop function if exists support_parse_agent_result(json)');
  },
});
export default migration;
