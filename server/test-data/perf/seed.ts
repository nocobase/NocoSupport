import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { createWork, insert } from './lifecycles.js';
import { imConnectionId } from '../../support/channel-connection.js';
import { initialAdministrator } from '../../providers/support-sample-data.js';
import { routeParams, type Entities } from './params.js';
import { records, platforms, SCALE, SEED } from './records.js';

const MARKER = 'performance-dataset-v1';
type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

function bindings(tables: Tables): Entities {
  const entities: Entities = {};
  for (const [table, rows] of Object.entries(tables)) {
    const fields = Object.keys(rows[0]).filter(
      (key) =>
        key === 'id' ||
        key.endsWith('Id') ||
        ['number', 'platform', 'evalSet', 'capability'].includes(key),
    );
    entities[table] = rows.map((row) =>
      Object.fromEntries(
        fields.map((key) => [key, row[key] as string | number | null]),
      ),
    );
  }
  for (const key of entities.apiKeySystemKeys) key.id = key.identityId;
  return entities;
}

function refuse(table: string): never {
  throw new Error(
    `Performance test data requires an isolated database without other business data (${table}).`,
  );
}

// Check all destinations before the first write. A marker never authorizes unrelated rows, even on a restart.
async function checkDatabase(
  db: DatabaseConnection,
  entities: Entities,
  admin: string,
) {
  const marker = await db.query
    .selectFrom('supportSettings')
    .select('key')
    .where('key', '=', MARKER)
    .executeTakeFirst();
  if (
    await db.query
      .selectFrom('supportSettings')
      .select('key')
      .where('key', '!=', MARKER)
      .limit(1)
      .executeTakeFirst()
  )
    refuse('supportSettings');
  if (!marker) {
    if (
      await db.query
        .selectFrom('supportCounters')
        .select('key')
        .where('value', '!=', 0)
        .limit(1)
        .executeTakeFirst()
    )
      refuse('supportCounters');
    for (const table of [
      'lifecycleTransitions',
      'lifecycleParameterSnapshots',
      'lifecycleParameterUsages',
    ]) {
      if (
        await db.query
          .selectFrom(table)
          .select('id')
          .limit(1)
          .executeTakeFirst()
      )
        refuse(table);
    }
  }
  for (const table of [
    'lifecycleParameterHeads',
    'supportDemoRecords',
    'supportDemoState',
    'supportFiles',
    'supportCustomerAccounts',
    'supportMailDeliveries',
    'supportMailThreads',
    'supportMailFollowers',
    'supportAgentGroups',
    'supportImPeople',
    'supportKnowledgePages',
    'supportTranslations',
    'supportTextTranslations',
    'supportNotices',
    'ticketNextResponses',
    'portalTicketReads',
    'supportAgentSuggestions',
    'supportEvalJobs',
    'supportInsights',
    'issueLinks',
    'messagingThreads',
    'messagingInbound',
    'messagingOutbound',
    'supportWebhookDeliveries',
    'approvalActivities',
    'approvalComments',
    'supportAssistantSessions',
  ]) {
    if (
      await db.query.selectFrom(table).selectAll().limit(1).executeTakeFirst()
    )
      refuse(table);
  }
  for (const [table, rows] of Object.entries(entities)) {
    let query = db.query.selectFrom(table);
    if (table === 'user') query = query.where('id', '!=', admin);
    if (!marker) {
      if (
        await query
          .select(table === 'apiKeySystemKeys' ? 'identityId' : 'id')
          .limit(1)
          .executeTakeFirst()
      )
        refuse(table);
      continue;
    }
    const fields = Object.keys(rows[0]);
    const columns =
      table === 'apiKeySystemKeys'
        ? fields.map((f) => (f === 'id' ? 'identityId as id' : f))
        : fields;
    const existing = await query
      .select(columns)
      .limit(rows.length + 1)
      .execute();
    if (existing.length !== rows.length) refuse(table);
    const expected = new Map(rows.map((row) => [row.id, row]));
    for (const record of existing) {
      const row = expected.get(String(record.id));
      if (!row || fields.some((key) => record[key] !== row[key])) refuse(table);
    }
  }
  return !!marker;
}

export async function seedPerformanceData(app: Application) {
  const admin = await initialAdministrator(app);
  if (!admin)
    throw new Error('Performance test data requires an initial administrator.');
  const database = app.container.resolve(databaseManagerToken);
  // Platform services resolve their installation-specific connection slots before ready().
  const channels = new Map<string, string>();
  for (const platform of platforms)
    channels.set(
      platform,
      await imConnectionId(database.connection(), platform),
    );
  const tables: Tables = records(admin, channels);
  const entities = bindings(tables);
  const skill = await database
    .query()
    .selectFrom('supportAgentSkills')
    .select('skillId')
    .where('slug', '=', 'ticket-triage')
    .executeTakeFirstOrThrow();
  const reused = await database.transaction(async (db) => {
    if (await checkDatabase(db, entities, admin)) return true;
    for (const [table, rows] of Object.entries(tables)) {
      if (table === 'tickets') await createWork(database, db, tables, admin);
      if (!['tickets', 'tasks', 'approvals'].includes(table))
        await insert(db, table, rows);
    }
    const now = new Date();
    await db.query
      .insertInto('supportSettings')
      .values({
        key: MARKER,
        values: { seed: SEED },
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    return false;
  });
  entities.user.push({ id: admin });
  const params = routeParams(entities, admin, String(skill.skillId));
  const counts = Object.fromEntries(
    Object.entries(entities).map(([name, items]) => [name, items.length]),
  );
  return {
    reused,
    params,
    manifest: {
      scale: SCALE,
      seed: SEED,
      counts,
      identities: [{ key: 'administrator', role: 'root', id: admin }],
      projects: [],
      entities,
    },
  };
}
