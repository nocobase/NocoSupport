import { approvalDefinitionsServiceToken } from '@nocobase/app-plugin-approvals/server/tokens';
import { userAdministrationServiceToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import {
  checkRule,
  getRules,
} from '@nocobase/app-plugin-authz-default-access/server/route-kit';
import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { createWork, insert } from './lifecycles.js';
import { imConnectionId } from '../../support/channel-connection.js';
import { SUPPORT_APPROVAL_KEY } from '../../support/approval-flow.js';
import { ticketRefKey } from '../../support/approval-ref.js';
import { startSupportApproval } from '../approval.js';
import { initialAdministrator } from '../../providers/support-sample-data.js';
import { routeParams, type Entities } from './params.js';
import { records, platforms, SCALE, SEED } from './records.js';

const MARKER = 'performance-dataset-v1';
/** The private password both datasets' people sign in with (server/config/app.ts). */
const PASSWORD_ENV = 'QUALITY_SEED_PASSWORD';
type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

/** The tables whose rows are named by another column than `id`; the manifest gives them an `id` all the same. */
const KEYS: Record<string, string> = {
  apiKeySystemKeys: 'identityId',
  supportCustomerAccounts: 'userId',
};
const DRAFT = { approvalKey: SUPPORT_APPROVAL_KEY, refKey: ticketRefKey(1) };
/** Grants nothing: a rule adds records to the actions it lists, and this one lists none. */
const DEFAULT_ACCESS = {
  key: 'performance-no-access',
  resource: { type: 'resource', id: 'support.companies' },
  actions: [],
};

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
  for (const [table, column] of Object.entries(KEYS))
    for (const row of entities[table]) row.id = row[column];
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
          .select(KEYS[table] ?? 'id')
          .limit(1)
          .executeTakeFirst()
      )
        refuse(table);
      continue;
    }
    const fields = Object.keys(rows[0]);
    const columns = fields.map((field) =>
      field === 'id' && KEYS[table] ? `${KEYS[table]} as id` : field,
    );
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
  const drafts = await db.query
    .selectFrom('approvalFlowDocuments')
    .select(['approvalKey', 'refKey', 'applicantId'])
    .limit(2)
    .execute();
  // The draft is made after the marker, so a start cut short in between finds none yet.
  if (
    drafts.length > (marker ? 1 : 0) ||
    drafts.some(
      (row) =>
        row.approvalKey !== DRAFT.approvalKey ||
        row.refKey !== DRAFT.refKey ||
        row.applicantId !== admin,
    )
  )
    refuse('approvalFlowDocuments');
  const rules = await db.query
    .selectFrom('authorizationDefaultAccessRules')
    .select(['key', 'actions'])
    .limit(2)
    .execute();
  if (
    rules.length !== (marker ? 1 : 0) ||
    rules.some((row) => {
      const actions: unknown =
        typeof row.actions === 'string' ? JSON.parse(row.actions) : row.actions;
      return (
        row.key !== DEFAULT_ACCESS.key ||
        !Array.isArray(actions) ||
        actions.length > 0
      );
    })
  )
    refuse('authorizationDefaultAccessRules');
  return !!marker;
}

/** The draft on the first ticket, which only its applicant may edit: made once, by the plugin, which numbers it. */
async function approvalDraft(
  app: Application,
  admin: string,
  ticketId: string,
) {
  const { container } = app;
  const existing = await container
    .resolve(databaseManagerToken)
    .query()
    .selectFrom('approvalFlowDocuments')
    .select('id')
    .where('approvalKey', '=', DRAFT.approvalKey)
    .where('refKey', '=', DRAFT.refKey)
    .where('applicantId', '=', admin)
    .executeTakeFirst();
  const id = existing
    ? String(existing.id)
    : await startSupportApproval(app, {
        applicantId: admin,
        ticketId,
        description: 'Performance approval draft',
        submit: false,
      });
  const definitions = container.resolve(approvalDefinitionsServiceToken);
  const flow = await definitions.flow(SUPPORT_APPROVAL_KEY);
  if (!flow?.currentVersionId)
    throw new Error(
      'Performance test data needs the support approval enabled.',
    );
  const version = await definitions.version(flow.currentVersionId);
  return { id, version: String(version?.no) };
}

/**
 * The portal contact's password, once, when the start names one. Without it the account has no credential, and an
 * administrator gives it one on the contact (`POST /api/contacts/{contactId}/portalPassword`).
 */
async function portalPassword(
  app: Application,
  userId: string,
  password: string | undefined,
) {
  if (!password) return;
  if (password.length < 12 || password.length > 128)
    throw new Error(
      `Set ${PASSWORD_ENV} to a private 12–128 character test password, or leave it unset.`,
    );
  const { container } = app;
  const known = await container
    .resolve(databaseManagerToken)
    .query()
    .selectFrom('account')
    .select('id')
    .where('userId', '=', userId)
    .limit(1)
    .executeTakeFirst();
  if (!known)
    await container
      .resolve(userAdministrationServiceToken)
      .resetPassword(userId, password);
}

export async function seedPerformanceData(app: Application, password?: string) {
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
      if (!['tickets', 'tasks'].includes(table)) await insert(db, table, rows);
    }
    const authorization = app.container.resolve(authorizationToken);
    // The approval's flow lets only a holder of a support role start one, the unrestricted set not counting as one.
    await authorization.permissionSets
      .withTransaction(db)
      .replaceSubjectAssignments({
        subject: { type: 'user', id: admin },
        managedPermissionSets: ['support-agent'],
        permissionSets: ['support-agent'],
      });
    const rules = getRules(authorization);
    if (!rules)
      throw new Error('Performance test data needs the default access plugin.');
    await rules
      .withTransaction(db)
      .create(checkRule(authorization, DEFAULT_ACCESS));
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
  const draft = await approvalDraft(app, admin, String(entities.tickets[0].id));
  // Numbered by the installation, like the connections above.
  entities.approvalFlowDocuments = [
    { id: draft.id, ...DRAFT, applicantId: admin },
  ];
  const rule = await database
    .query()
    .selectFrom('authorizationDefaultAccessRules')
    .select(['id', 'key', 'resourceType', 'resourceId'])
    .where('key', '=', DEFAULT_ACCESS.key)
    .executeTakeFirstOrThrow();
  entities.authorizationDefaultAccessRules = [
    {
      id: String(rule.id),
      key: String(rule.key),
      resourceType: String(rule.resourceType),
      resourceId: String(rule.resourceId),
    },
  ];
  const contact = tables.contacts.find((row) => row.portalAccess)!;
  const portal = {
    userId: String(contact.userId),
    contactId: String(contact.id),
    ticketId: String(
      tables.tickets.find(
        (row) => row.source === 'portal' && row.contactId === contact.id,
      )!.id,
    ),
  };
  await portalPassword(app, portal.userId, password);
  const params = routeParams(entities, admin, String(skill.skillId), {
    version: draft.version,
    portalTicketId: portal.ticketId,
  });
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
      identities: [
        { key: 'administrator', role: 'root,support-agent', id: admin },
        {
          key: 'portalContact',
          role: 'customer',
          id: portal.userId,
          contactId: portal.contactId,
          companyId: String(contact.companyId),
          ticketId: portal.ticketId,
          // Its password is the start's own, named here and never written.
          signIn: { email: String(contact.email), secretEnv: PASSWORD_ENV },
        },
      ],
      projects: [],
      entities,
    },
  };
}
