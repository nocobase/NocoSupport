/**
 * The quality dataset (APP_TEST_DATA=quality): the staff and portal customers on Support's permission ladder
 * (identities.ts), the companies, contacts, tickets and tasks between them, and the manifest a NocoBase
 * Studio quality test reads from application storage (quality/manifest.json). People are created through the users
 * plugin and the portal's own account sync, records through the services the routes use, so they carry the same
 * history, numbers, owners and lifecycle states as real ones.
 *
 * Ids come from the database, so they differ between fresh databases; a repeat start on the same database rebuilds
 * the manifest from the marker row without writing anything. Credentials and record content never enter the
 * manifest: only ids, relationships, synthetic markers and permission lists.
 */
import { createHash, randomUUID } from 'node:crypto';
import {
  scopedApiKeysToken,
  systemApiKeysToken,
} from '@nocobase/app-plugin-api-keys/server';
import { knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import { userAdministrationServiceToken } from '@nocobase/app-plugin-authentication';
import {
  authorizationToken,
  type AppAuthorization,
} from '@nocobase/app-plugin-authorization/server';
import type { ResourceRef } from '@nocobase/authorization';
import { actionAccess } from '@nocobase/authorization/core';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { apiDocsToken } from '@nocobase/app-server/router';
import { userManagementServiceToken } from '@nocobase/app-plugin-users/server/tokens';
import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { lifecycleRuntimeToken } from '../../providers/lifecycles.js';
import {
  markCustomerAccount,
  syncPortalAccount,
} from '../../support/portal.js';
import { SUPPORT_APPROVAL_KEY } from '../../support/approval-flow.js';
import { readerAuthorization } from '../../support/reader-authorization.js';
import { createTask } from '../../support/tasks.js';
import { createTicket } from '../../support/tickets.js';
import { HELP_SPACE } from '../../support/knowledge-spaces.js';
import { addDays, localDate } from '../../support/values.js';
import {
  type CompanyKey,
  type CustomerKey,
  QUALITY_AUTHENTICATION,
  QUALITY_COMPANIES,
  QUALITY_CUSTOMERS,
  QUALITY_DISPOSABLE_OPERATIONS,
  QUALITY_SEED,
  QUALITY_STAFF,
  type StaffKey,
  TASK_OWNERS,
  administrators,
  approvalReaders,
  managers,
  marker,
  portalReaders,
  staffReaders,
  taskHandlers,
} from './identities.js';
import {
  FORM_REQUEST_KEYS,
  QUALITY_APPROVALS,
  RECORD_KEYS,
  workflowRecords,
  type QualityWorkflowRecords,
} from './workflow-records.js';

/** The `supportSettings` row that records what the generator created; no setting of the application reads it. */
export const QUALITY_MARKER = 'quality-dataset-v1';

/** The tables whose rows the generator writes, which an isolated database holds no others of. */
const BUSINESS_TABLES = [
  'services',
  'companies',
  'contacts',
  'tickets',
  'tasks',
  'companyServices',
  'assignmentRules',
  'supportApiClients',
  'supportKnowledgeSources',
  'approvalFlowDocuments',
  'supportFormRequests',
  'supportMailboxes',
  'mailAccounts',
  'mailSyncRuns',
  'supportAgentRuns',
] as const;
type BusinessTable = (typeof BUSINESS_TABLES)[number];

/** Who owns the task only deleting reaches. */
const SPARE_TASK_OWNER: StaffKey = 'agent';

/** The marker row's shape; a database an earlier generator seeded is refused, not upgraded. */
const STATE_VERSION = 5;

/** What the marker row keeps: the ids the generator created. */
interface QualityState {
  version: typeof STATE_VERSION;
  staff: Record<StaffKey, string>;
  customers: Record<CustomerKey, { userId: string; contactId: string }>;
  companies: Record<CompanyKey, string>;
  /** A company with nothing in it and a contact with no tickets: what deleting either needs. */
  spareCompany: string;
  spareContact: string;
  /** A portal contact no identity signs in as: resetting its portal password locks nobody out. */
  sparePortal: { userId: string; contactId: string };
  /** A task that only deleting reaches, so a deleted record is never one other operations bind. */
  spareTask: string;
  /** A staff account no identity signs in as, for the user management operations that disable or reset one. */
  spareStaff: string;
  serviceId: string;
  /** One portal ticket per customer. */
  portalTickets: Record<CustomerKey, string>;
  /** Entered by hand: the tasks' ticket, and one that may be deleted. */
  staffTicket: string;
  manualTicket: string;
  tasks: Partial<Record<StaffKey, string>>;
  disposable: { operation: string; id: string; targetId?: string }[];
  /** One record for each settings and help page that opens a record by its id. */
  pages: QualityPageRecords;
  /** Approvals, form requests, mailboxes, failed agent runs and skills, with the ticket the first and the runs are on. */
  workflow: QualityWorkflowRecords;
}

/** The records the pages that open one by id need: an id each, and what the route also names. */
interface QualityPageRecords {
  companyService: string;
  assignmentRule: string;
  apiClient: { id: string; serviceUserId: string };
  helpArticle: string;
  knowledgeSource: string;
  systemKey: { identityId: string; keyId: string };
  personalKey: { userId: string; keyId: string };
}

type Boundary = 'container' | 'personal' | 'record-action';

interface ProtectedEntry {
  entity: string;
  id: string;
  markers: string[];
  read: string[];
  write: string[];
  readBack?: string;
  boundary: Boundary;
  on?: string[];
}

interface ConditionError {
  status?: number;
  reason?: string;
  message?: string;
}

interface ManifestIdentity {
  id: string;
  key: string;
  role: string;
  username: string | null;
  source: 'generated';
  purpose: string;
  signIn: { email: string };
  grants: string[];
}

export interface QualityManifest {
  seed: number;
  identities: ManifestIdentity[];
  authentication: typeof QUALITY_AUTHENTICATION;
  protected: ProtectedEntry[];
  bindings: {
    values: Record<string, string>;
    paths: Record<string, Record<string, string>>;
  };
  declarations: (
    | { on: string[]; action: string }
    | {
        on: string[];
        access: 'public' | 'signed-in' | 'own' | 'none' | 'external';
        reason: string;
      }
  )[];
  conditions: { on: string[]; reason: string; errors: ConditionError[] }[];
  projects: never[];
  entities: Record<string, Record<string, string | null>[]>;
  disposableIdentities: {
    id: string;
    username: string;
    source: 'generated';
    purpose: 'session-invalidation';
    operation: string;
    targetUserId?: string;
    targetUsername?: string;
    signIn: { email: string };
  }[];
}

export interface QualitySeedResult {
  seed: number;
  digest: string;
  durationMs: number;
  reused: boolean;
  counts: Record<string, number>;
  manifest: QualityManifest;
}

const username = (key: string) =>
  `quality_${key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}`;
const emailOf = (name: string) => `${name}@example.test`;
const text = (value: unknown) => String(value);

/**
 * Refuses a database that holds business data the generator did not write, or the demo dataset: configuration alone
 * cannot protect a real database an isolated process was pointed at by mistake.
 */
export async function assertQualityIsolation(
  connection: DatabaseConnection,
  state: QualityState | undefined,
): Promise<void> {
  const demo = await connection.query
    .selectFrom('supportDemoRecords')
    .select('id')
    .limit(1)
    .executeTakeFirst();
  if (demo)
    throw new Error(
      'Quality test data requires a database without the demo dataset.',
    );
  const own = state ? ownIds(state) : undefined;
  for (const table of BUSINESS_TABLES) {
    const ids = own?.[table] ?? [];
    let rows = connection.query.selectFrom(table).select('id');
    if (ids.length) rows = rows.where('id', 'not in', ids);
    if (await rows.limit(1).executeTakeFirst())
      throw new Error(
        `Quality test data requires an isolated database without other business data (${table}).`,
      );
  }
}

function ownIds(state: QualityState): Record<BusinessTable, string[]> {
  const { workflow } = state;
  const mailboxes = Object.values(workflow.mailboxes);
  return {
    services: [state.serviceId],
    companies: [...Object.values(state.companies), state.spareCompany],
    contacts: [
      ...Object.values(state.customers).map((c) => c.contactId),
      state.spareContact,
      state.sparePortal.contactId,
    ],
    tickets: [
      ...Object.values(state.portalTickets),
      state.staffTicket,
      state.manualTicket,
      workflow.ticket,
    ],
    tasks: [
      ...Object.values(state.tasks).filter((id): id is string => !!id),
      state.spareTask,
    ],
    companyServices: [state.pages.companyService],
    assignmentRules: [state.pages.assignmentRule],
    supportApiClients: [state.pages.apiClient.id],
    supportKnowledgeSources: [state.pages.knowledgeSource],
    approvalFlowDocuments: Object.values(workflow.approvals).map(
      ({ id }) => id,
    ),
    supportFormRequests: Object.values(workflow.formRequests),
    supportMailboxes: mailboxes.map((mailbox) => mailbox.id),
    mailAccounts: mailboxes.map((mailbox) => mailbox.accountId),
    mailSyncRuns: mailboxes.flatMap((mailbox) =>
      mailbox.syncRuns.map((run) => run.id),
    ),
    supportAgentRuns: workflow.agentRuns.map((run) => run.id),
  };
}

async function readState(
  connection: DatabaseConnection,
): Promise<QualityState | undefined> {
  const row = await connection.query
    .selectFrom('supportSettings')
    .select('values')
    .where('key', '=', QUALITY_MARKER)
    .executeTakeFirst();
  if (!row) return undefined;
  const value =
    typeof row.values === 'string'
      ? (JSON.parse(row.values) as { version?: unknown })
      : (row.values as { version?: unknown });
  if (value?.version !== STATE_VERSION)
    throw new Error(
      'Quality test data was generated here by an earlier version of the generator; start on a fresh isolated database.',
    );
  return value as unknown as QualityState;
}

/**
 * A person through the users plugin. User management never assigns the unrestricted root set, so a person who holds it
 * gets it from the permission sets directly, as the installation's first administrator does.
 */
async function createPerson(
  app: Application,
  name: string,
  roles: readonly string[],
  password: string,
): Promise<string> {
  const root = roles.includes('root');
  const created = await app.container
    .resolve(userManagementServiceToken)
    .create({
      name: `QUALITY-${QUALITY_SEED}-${name}`,
      username: name,
      email: emailOf(name),
      password,
      roleScopes: { app: roles.filter((role) => role !== 'root') },
    });
  const id = text(created.id);
  if (root)
    await app.container
      .resolve(authorizationToken)
      .permissionSets.replaceSubjectAssignments({
        subject: { type: 'user', id },
        managedPermissionSets: ['root'],
        permissionSets: ['root'],
      });
  return id;
}

async function generate(
  app: Application,
  password: string,
): Promise<QualityState> {
  const { container } = app;
  const database = container.resolve(databaseManagerToken);
  const runtime = container.resolve(lifecycleRuntimeToken);
  const authorization = container.resolve(authorizationToken);
  const accounts = container.resolve(userAdministrationServiceToken);
  const now = new Date();

  const staff = {} as Record<StaffKey, string>;
  for (const spec of QUALITY_STAFF)
    staff[spec.key] = await createPerson(
      app,
      username(spec.key),
      spec.roles,
      password,
    );
  const disposable: QualityState['disposable'] = [];
  for (const [index, operation] of QUALITY_DISPOSABLE_OPERATIONS.entries()) {
    const onUser = operation.includes('/users/');
    disposable.push({
      operation,
      // Acting on another account needs the administrator; ending one's own session needs nothing.
      id: await createPerson(
        app,
        `quality_disposable_${index}`,
        onUser ? ['root'] : ['member'],
        password,
      ),
      ...(onUser
        ? {
            targetId: await createPerson(
              app,
              `quality_target_${index}`,
              ['member'],
              password,
            ),
          }
        : {}),
    });
  }

  const spareStaff = await createPerson(
    app,
    'quality_spare_staff',
    ['member'],
    password,
  );

  const supervisor = staff.supervisor;
  // The catalog's one service, as an installation's first service becomes its default: a ticket takes its SLA.
  const serviceId = randomUUID();
  const companies = {} as Record<CompanyKey, string>;
  const spareCompany = randomUUID();
  const spareContact = randomUUID();
  await database.transaction(async (connection) => {
    const target = { firstResponse: 60, nextResponse: 240, resolution: 1440 };
    await connection.repository('services').createOne({
      values: {
        id: serviceId,
        name: marker('service', 'default'),
        sort: 10,
        isDefault: true,
        enabled: true,
        hoursMode: 'always',
        warnPercent: 20,
        targets: { urgent: target, high: target, normal: target, low: target },
        createdAt: now,
        updatedAt: now,
      },
    });
    for (const company of QUALITY_COMPANIES) {
      const id = randomUUID();
      await connection.repository('companies').createOne({
        values: {
          id,
          name: marker('company', company.key),
          ownerId: supervisor,
          status: 'active',
          shareTickets: company.shareTickets,
          createdById: supervisor,
          createdAt: now,
          updatedAt: now,
        },
      });
      companies[company.key] = id;
    }
    await connection.repository('companies').createOne({
      values: {
        id: spareCompany,
        name: marker('company', 'spare'),
        ownerId: supervisor,
        status: 'active',
        shareTickets: false,
        createdById: supervisor,
        createdAt: now,
        updatedAt: now,
      },
    });
    await connection.repository('contacts').createOne({
      values: {
        id: spareContact,
        name: marker('contact', 'spare'),
        companyId: companies.privateCompany,
        email: null,
        employed: true,
        primary: false,
        ownerId: supervisor,
        portalAccess: false,
        createdById: supervisor,
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  // A contact and its portal account, as turning portal access on makes it; a customer holds no role.
  const portalContact = (key: string, companyId: string) =>
    database.transaction(async (connection) => {
      const contactId = randomUUID();
      const email = emailOf(username(key));
      const values = {
        id: contactId,
        name: marker('contact', key),
        companyId,
        email,
        employed: true,
        primary: false,
        ownerId: supervisor,
        portalAccess: false,
        createdById: supervisor,
        createdAt: now,
        updatedAt: now,
      };
      await connection.repository('contacts').createOne({ values });
      const company = await connection
        .repository('companies')
        .findOne({ filter: { id: companyId } });
      const portal = await syncPortalAccount(
        accounts.withConnection(connection),
        {
          contact: { ...values, portalAccess: true, userId: null },
          previous: null,
          company: company!,
          requested: true,
          password,
        },
        async (userId) => {
          await authorization.permissionSets
            .withTransaction(connection)
            .replaceSubjectAssignments({
              subject: { type: 'user', id: userId },
              managedPermissionSets: ['member'],
              permissionSets: [],
            });
        },
      );
      if (!portal.userId)
        throw new Error(`Quality test data gave ${key} no portal account.`);
      await markCustomerAccount(connection, portal.userId);
      await connection.query
        .updateTable('contacts')
        .set({ portalAccess: true, userId: portal.userId })
        .where('id', '=', contactId)
        .execute();
      return { userId: portal.userId, contactId };
    });
  const customers = {} as QualityState['customers'];
  for (const spec of QUALITY_CUSTOMERS)
    customers[spec.key] = await portalContact(
      spec.key,
      companies[spec.company],
    );
  const sparePortal = await portalContact(
    'sparePortal',
    companies.privateCompany,
  );

  const ticketOptions = {
    autoAssign: false,
    agents: false,
    channelNotifications: false,
  } as const;
  const portalTickets = {} as Record<CustomerKey, string>;
  for (const spec of QUALITY_CUSTOMERS)
    await database.transaction(async (connection) => {
      const { id } = await createTicket(
        connection,
        runtime,
        {
          title: marker('ticket', spec.key),
          description: null,
          companyId: companies[spec.company],
          contactId: customers[spec.key].contactId,
          priority: 'normal',
          tagIds: [],
          ownerId: staff.agent,
          source: 'portal',
        },
        customers[spec.key].userId,
        ticketOptions,
      );
      portalTickets[spec.key] = id;
    });
  const manual = (key: string) =>
    database.transaction(
      async (connection) =>
        (
          await createTicket(
            connection,
            runtime,
            {
              title: marker('ticket', key),
              description: null,
              companyId: companies.privateCompany,
              contactId: customers.customer.contactId,
              priority: 'normal',
              tagIds: [],
              ownerId: staff.agent,
              source: 'manual',
            },
            staff.agent,
            ticketOptions,
          )
        ).id,
    );
  const staffTicket = await manual('staff');
  const manualTicket = await manual('manual');

  const task = (key: string, owner: StaffKey) =>
    database.transaction(
      async (connection) =>
        (
          await createTask(
            connection,
            runtime,
            {
              title: marker('task', key),
              description: null,
              ownerId: staff[owner],
              dueAt: null,
              ticketIds: [staffTicket],
            },
            staff[owner],
          )
        ).id,
    );
  const tasks: QualityState['tasks'] = {};
  for (const owner of TASK_OWNERS) tasks[owner] = await task(owner, owner);
  const spareTask = await task('spare', SPARE_TASK_OWNER);

  const pages = await pageRecords(app, {
    administrator: staff.administrator,
    agent: staff.agent,
    serviceId,
    companyId: companies.privateCompany,
    now,
  });

  // Last, so every record made before keeps its number, and on a ticket of its own, so none of them gains an entry.
  const workflow = await workflowRecords(app, {
    administrator: staff.administrator,
    agent: staff.agent,
    supervisor,
    ticket: await manual('workflow'),
    now,
  });

  const state: QualityState = {
    version: STATE_VERSION,
    staff,
    customers,
    companies,
    spareCompany,
    spareContact,
    sparePortal,
    spareTask,
    spareStaff,
    serviceId,
    portalTickets,
    staffTicket,
    manualTicket,
    tasks,
    disposable,
    pages,
    workflow,
  };
  await database
    .connection()
    .query.insertInto('supportSettings')
    .values({
      key: QUALITY_MARKER,
      values: state as unknown as Record<string, unknown>,
      createdAt: now,
      updatedAt: now,
      version: 1,
    })
    .execute();
  return state;
}

/**
 * A record for each page that opens one by its id, made as its settings page makes it, so no page needs data made by
 * hand first: a company's service term, an assignment rule (off, so it assigns no ticket another test creates), a
 * customer's API access with its key, a help center article, an external document source (off, so it never fetches its
 * address), a system key without permissions and a personal key of the administrator.
 */
async function pageRecords(
  app: Application,
  input: {
    administrator: string;
    agent: string;
    serviceId: string;
    companyId: string;
    now: Date;
  },
): Promise<QualityPageRecords> {
  const { container } = app;
  const database = container.resolve(databaseManagerToken);
  const { administrator, now } = input;
  const today = localDate(now);
  const companyService = randomUUID();
  const assignmentRule = randomUUID();
  const knowledgeSource = randomUUID();
  await database.transaction(async (connection) => {
    await connection.repository('companyServices').createOne({
      values: {
        id: companyService,
        companyId: input.companyId,
        serviceId: input.serviceId,
        startDate: addDays(today, -30),
        endDate: addDays(today, 335),
        createdById: administrator,
        createdAt: now,
        updatedAt: now,
      },
    });
    await connection.query
      .insertInto('assignmentRules')
      .values({
        id: assignmentRule,
        sort: 10,
        name: marker('assignmentRule', 'default'),
        strategy: 'fixed',
        enabled: false,
        serviceIds: [],
        tagIds: [],
        sources: [],
        priorities: [],
        assigneeIds: [input.agent],
        weekdays: null,
        timeFrom: null,
        timeTo: null,
        timezone: null,
        createdAt: now,
        updatedAt: now,
        version: 1,
      })
      .execute();
    await connection.query
      .insertInto('supportKnowledgeSources')
      .values({
        id: knowledgeSource,
        title: marker('knowledgeSource', 'default'),
        url: 'https://docs.example.test/quality',
        kind: 'page',
        pathPrefix: null,
        excludePaths: null,
        frequency: 'weekly',
        enabled: false,
        folderId: null,
        authorId: administrator,
        status: 'idle',
        syncStartedAt: null,
        lastSyncAt: null,
        lastOutcome: null,
        lastError: null,
        pageCount: 0,
        failedCount: 0,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
  });

  const keys = container.resolve(scopedApiKeysToken);
  const identity = await keys.identityOf(administrator);
  // A customer's API access acts as a service account of its own, as Settings › API access makes one.
  const account = await container
    .resolve(userAdministrationServiceToken)
    .createServiceAccount({ name: marker('apiClient', 'default') });
  const apiClient = { id: randomUUID(), serviceUserId: account.id };
  await database
    .connection()
    .query.insertInto('supportApiClients')
    .values({
      id: apiClient.id,
      name: marker('apiClient', 'default'),
      companyId: input.companyId,
      serviceUserId: account.id,
      keyId: null,
      revokedAt: null,
      createdById: administrator,
      createdAt: now,
      updatedAt: now,
      webhookUrl: null,
      webhookSecret: null,
      webhookEvents: null,
      webhookEnabled: false,
    })
    .execute();
  const { key: clientKey } = await keys.create(
    account.id,
    { name: marker('apiClient', 'default'), expiresInDays: null, scope: null },
    identity,
  );
  await database
    .connection()
    .query.updateTable('supportApiClients')
    .set({ keyId: clientKey.id })
    .where('id', '=', apiClient.id)
    .execute();

  const help = await container.resolve(knowledgeToken).docs.create(
    { userId: administrator },
    {
      ...HELP_SPACE,
      title: marker('helpArticle', 'default'),
      content: `${marker('helpArticle', 'default')} How to reach support.`,
    },
  );

  const system = await container
    .resolve(systemApiKeysToken)
    .create(administrator, {
      name: marker('systemKey', 'default'),
      expiresInDays: null,
      permissions: { grants: [] },
    });
  // A personal key holds at least one permission, and one that is its owner in full is refused unless the rules allow
  // it: this one may view one thing the administrator can, an action of no risk outside the record businesses.
  const grantable = await keys.grantable(administrator, identity);
  const authorization = container.resolve(authorizationToken);
  const viewable = grantable.grants
    .filter((grant) => !isBusiness(authorization, grant.resource))
    .flatMap((grant) =>
      grant.actions
        .filter((action) => !action.humanOnly && !action.risk)
        .map((action) => ({ resource: grant.resource, action: action.action })),
    );
  const pick =
    viewable.find((grant) => /^(view|read)$/u.test(grant.action)) ??
    viewable[0];
  if (!pick)
    throw new Error(
      'Quality test data found no permission for a personal key.',
    );
  const { key: personal } = await keys.create(
    administrator,
    {
      name: marker('personalKey', 'default'),
      expiresInDays: null,
      permissions: {
        grants: [
          { resource: pick.resource, actions: [{ action: pick.action }] },
        ],
      },
    },
    identity,
  );

  return {
    companyService,
    assignmentRule,
    apiClient,
    helpArticle: help.id,
    knowledgeSource,
    systemKey: { identityId: system.key.identityId, keyId: system.key.id },
    personalKey: { userId: administrator, keyId: personal.id },
  };
}

/** Whether an id is one of the business objects rather than a settings item. */
const isBusiness = (
  authorization: AppAuthorization,
  { type, id }: ResourceRef,
): boolean =>
  type === 'resource' && authorization.resources.get(id)?.surface === 'app';

/**
 * The permissions a person holds as the running permission sets give them: `<resource>/<action>` for a business
 * action, `.related` where a record scope limits it to some records, and `<type>:<id>/<action>` for pages and settings.
 */
async function grantsOf(app: Application, userId: string): Promise<string[]> {
  const authorization = app.container.resolve(authorizationToken);
  const authz = await readerAuthorization(authorization, userId);
  const snapshot = await authz.snapshot();
  const grants: string[] = [];
  // The unrestricted set lists nothing, and a scan reads a wildcard as no grant: name every registered action it is
  // permitted, as the other identities' grants name them. Record types such as pages have no list of ids; manifestOf
  // adds those.
  if (snapshot.unrestricted) {
    for (const type of authorization.resourceTypes.list())
      for (const item of type.items?.list() ?? [])
        for (const { name } of item.actions) {
          const resource = { type: type.type, id: item.id };
          if (await authz.can({ resource, action: name }))
            grants.push(
              isBusiness(authorization, resource)
                ? `${item.id}/${name}`
                : `${type.type}:${item.id}/${name}`,
            );
        }
    return [...new Set(grants)].sort();
  }
  for (const { resource, actions } of snapshot.permissions)
    for (const action of actions) {
      if (!isBusiness(authorization, resource)) {
        grants.push(`${resource.type}:${resource.id}/${action}`);
        continue;
      }
      // An action over no records, such as the knowledge base's, has no policies to read a scope from.
      const scoped = authorization.resources.getAction(resource.id, action)
        ?.grants.length;
      const policies = scoped
        ? await authz.policies(actionAccess(resource.id, action))
        : {};
      const related = Object.values(policies).some((policy) =>
        Object.values(policy).some(
          (node: unknown) =>
            typeof node === 'object' &&
            node !== null &&
            (node as { scope?: unknown }).scope !== true,
        ),
      );
      grants.push(`${resource.id}/${action}${related ? '.related' : ''}`);
    }
  return grants.sort();
}

/**
 * The business actions the API document's operations name (`x-cli.action`) that a person holds: a page's or a setting's
 * (`<type>:<id>/<action>`) and a business object's through the permission sets, any other through the agents plugin's caller
 * gate, which also answers the agents' own actions and this application's command-line ones.
 */
async function documentedActionsHeld(
  app: Application,
  userId: string,
  displayName: string,
): Promise<string[]> {
  const { container } = app;
  const document = await container.resolve(apiDocsToken).getDocument();
  const documented = new Set<string>();
  for (const item of Object.values(document.paths ?? {}))
    for (const operation of Object.values(item ?? {})) {
      const action = (operation as { 'x-cli'?: { action?: unknown } } | null)?.[
        'x-cli'
      ]?.action;
      if (typeof action === 'string') documented.add(action);
    }
  const authorization = container.resolve(authorizationToken);
  const authz = await readerAuthorization(authorization, userId);
  const gate = container.has(agentsToken)
    ? await container
        .resolve(agentsToken)
        .gate.allowed({ kind: 'user', userId, displayName })
    : new Set<string>();
  const held: string[] = [];
  for (const action of documented) {
    const [, type = '', id = '', name = ''] =
      /^(?:([^:/]+):)?(.+)\/([^/]+)$/.exec(action) ?? [];
    const holds = type
      ? await authz.can({ resource: { type, id }, action: name })
      : id && authorization.resources.getAction(id, name)
        ? await authz.can(actionAccess(id, name))
        : gate.has(action);
    if (holds) held.push(action);
  }
  return held;
}

/** The operations the protected entries cover, by the business action that gates each. */
const DECLARATIONS: QualityManifest['declarations'] = [
  { on: ['GET /api/companies/{companyId}'], action: 'support.companies/view' },
  {
    on: ['PATCH /api/companies/{companyId}'],
    action: 'support.companies/edit',
  },
  {
    on: ['DELETE /api/companies/{companyId}'],
    action: 'support.companies/delete',
  },
  { on: ['GET /api/contacts/{contactId}'], action: 'support.contacts/view' },
  { on: ['PATCH /api/contacts/{contactId}'], action: 'support.contacts/edit' },
  {
    on: ['DELETE /api/contacts/{contactId}'],
    action: 'support.contacts/delete',
  },
  { on: ['GET /api/tickets/{ticketId}'], action: 'support.tickets/view' },
  { on: ['PATCH /api/tickets/{ticketId}'], action: 'support.tickets/handle' },
  { on: ['DELETE /api/tickets/{ticketId}'], action: 'support.tickets/delete' },
  { on: ['GET /api/tasks/{taskId}'], action: 'support.tasks/view' },
  { on: ['PATCH /api/tasks/{taskId}'], action: 'support.tasks/handle' },
  { on: ['DELETE /api/tasks/{taskId}'], action: 'support.tasks/delete' },
  {
    on: ['GET /api/formRequests', 'GET /api/formRequests/{id}'],
    action: 'resource:support.formRequests/read',
  },
  {
    on: ['POST /api/formRequests/{id}/convert'],
    action: 'resource:support.formRequests/convert',
  },
  {
    on: [
      'POST /api/formRequests/{id}/ignore',
      'POST /api/formRequests/{id}/restore',
    ],
    action: 'resource:support.formRequests/ignore',
  },
  {
    on: [
      'GET /api/supportMailboxes',
      'GET /api/supportMailboxes/{id}/syncRuns',
    ],
    action: 'resource:support.mailboxes/read',
  },
  {
    on: [
      'PUT /api/supportMailboxes/{id}',
      'DELETE /api/supportMailboxes/{id}',
      'POST /api/supportMailboxes/{id}/syncRuns/{runId}/retry',
      'POST /api/supportMailboxes/{id}/syncRuns/{runId}/cancel',
    ],
    action: 'resource:support.mailboxes/update',
  },
  {
    on: ['GET /api/supportAgentRuns'],
    action: 'resource:support.agent/read',
  },
  {
    on: ['GET /api/tickets/{ticketId}/agentRuns/{runId}'],
    action: 'support.tickets/view',
  },
  {
    on: [
      'GET /api/agents/skills/{skillId}',
      'GET /api/agents/skills/{skillId}/versions',
      'GET /api/agents/skills/{skillId}/versions/{version}',
    ],
    action: 'agents.skills/read',
  },
  {
    on: [
      'PATCH /api/agents/skills/{skillId}',
      'DELETE /api/agents/skills/{skillId}',
      'POST /api/agents/skills/{skillId}/versions/{version}/restore',
    ],
    action: 'agents.skills/manage',
  },
  {
    on: [
      'GET /api/approvals',
      'GET /api/approvals/{approvalId}',
      'GET /api/approvalFlows/documents/{id}',
      'PATCH /api/approvalFlows/documents/{id}',
      ...QUALITY_APPROVALS.flatMap((spec) =>
        'operation' in spec ? [spec.operation] : [],
      ),
    ],
    access: 'own',
    reason:
      'An approval answers to who takes part in it: its applicant edits, submits, withdraws and deletes it, its assigned supervisor decides it, and only `approvalFlows.documents/view` reads one without taking part, never another person’s draft.',
  },
  {
    on: ['GET /api/supportNavigationCounts'],
    access: 'signed-in',
    reason:
      'The staff sidebar’s counts: any signed-in person may ask, and each count is read through its own list’s route with that list’s permission, one the caller may not read being left out.',
  },
  {
    on: ['/api/portal/*'],
    access: 'own',
    reason:
      'The customer portal authorizes by the signed-in account’s contact alone, never by business permissions: a contact reaches their own tickets, and their company’s when it shares tickets.',
  },
];

const reasons = (...names: string[]): ConditionError[] =>
  names.map((reason) => ({ reason }));
/** What each platform answers before its settings name working credentials, or when it cannot reach the platform. */
const platform = (name: string, ...more: string[]) =>
  reasons(
    `${name}_SECRETS_NOT_CONFIGURED`,
    `${name}_UNREACHABLE`,
    `${name}_CREDENTIALS_REFUSED`,
    ...more,
  );

/**
 * Operations that reach an external platform the isolated instance has no connection or account for, with the errors
 * that absence answers: a scan excuses an allowed caller's refusal only when it is one of them. A missing record that
 * only the platform creates (a group, a delivery, a mailbox's pending mail) is part of the absence.
 */
const CONDITIONS: QualityManifest['conditions'] = [
  {
    on: [
      '/api/supportFeishu*',
      '/api/supportSlack*',
      '/api/supportDiscord*',
      '/api/supportTeams*',
      '/api/supportWechat*',
      '/api/supportWhatsapp*',
      '/api/messaging/*',
      'POST /api/tickets/{ticketId}/imThread/deliveries/{deliveryId}/retry',
    ],
    reason:
      'Needs a connected chat platform (Feishu, Slack, Discord, Teams, WeChat or WhatsApp) and its group.',
    errors: [
      ...platform('FEISHU'),
      ...platform('SLACK'),
      ...reasons(
        'DISCORD_SECRETS_NOT_CONFIGURED',
        'DISCORD_UNREACHABLE',
        'DISCORD_TOKEN_REFUSED',
        'DISCORD_INTENT_MISSING',
      ),
      ...platform('TEAMS', 'TEAMS_NOT_CONFIGURED'),
      ...reasons(
        'WECHAT_SECRETS_NOT_CONFIGURED',
        'WECHAT_UNREACHABLE',
        'WECHAT_REFUSED',
        'WECHAT_NOT_CONFIGURED',
      ),
      ...platform(
        'WHATSAPP',
        'WHATSAPP_WABA_NOT_SET',
        'WHATSAPP_TEMPLATES_REFUSED',
      ),
      ...reasons(
        'CONNECTION_NOT_FOUND',
        'CHAT_NOT_FOUND',
        'IM_GROUP_NOT_FOUND',
        'IM_DELIVERY_NOT_FAILED',
      ),
    ],
  },
  {
    on: [
      '/api/supportGithub*',
      '/api/supportLinear*',
      '/api/supportJira*',
      '/api/supportStudio*',
      'POST /api/tasks/{taskId}/externalRefresh',
      'DELETE /api/tasks/{taskId}/externalLink',
    ],
    reason:
      'Needs a connected issue tracker (GitHub, Linear, Jira or NocoBase Studio) and a followed issue.',
    errors: [
      ...['GITHUB', 'LINEAR', 'JIRA', 'STUDIO'].flatMap((name) =>
        platform(
          name,
          `${name}_NOT_CONNECTED`,
          `${name}_REFUSED`,
          `${name}_FORBIDDEN`,
          `${name}_NOT_FOUND`,
        ),
      ),
      ...reasons(
        'GITHUB_RATE_LIMITED',
        'CONNECTION_NOT_FOUND',
        'LINK_NOT_FOUND',
        'TASK_NOT_EXTERNAL',
      ),
    ],
  },
  {
    on: [
      '/api/supportMailboxes*',
      '/api/supportMailServers*',
      '/api/mail/*',
      'POST /api/tickets/{ticketId}/mail/{deliveryId}/retry',
    ],
    reason:
      'Needs a connected mailbox and a mail server to send through: the dataset’s mailboxes have an account that is not active, no credential and no server.',
    errors: reasons(
      'MAIL_ACCOUNT_INACTIVE',
      'MAIL_ACCOUNT_INVALID',
      'MAIL_SYNC_RUN_STATE_INVALID',
      'MAIL_ACCOUNT_CREDENTIALS_INVALID',
      'MAIL_ACCOUNT_REAUTHORIZATION_REQUIRED',
      'MAIL_PROVIDER_REQUEST_FAILED',
      'MAILBOX_NOT_FOUND',
      'MAILBOX_DISABLED',
      'MAIL_SERVER_NOT_FOUND',
      'MAIL_PENDING_NOT_FOUND',
      'MAIL_DELIVERY_NOT_FOUND',
      'MAIL_RETRY_NOT_ELIGIBLE',
      'MAIL_MESSAGE_NOT_FOUND',
    ),
  },
  {
    on: ['POST /api/formRequests/{id}/convert'],
    reason:
      'A request becomes a ticket answered from the web form’s mailbox, and the web form names none: the dataset has no mailbox that works.',
    errors: reasons('WEB_FORM_MAILBOX_REQUIRED'),
  },
  {
    on: ['/api/connections*', '/api/knowledgeSources*'],
    reason:
      'Needs credentials for an external platform or document source that the isolated instance does not have.',
    errors: reasons(
      'CONNECTION_NOT_FOUND',
      'KNOWLEDGE_SOURCE_NOT_FOUND',
      'KNOWLEDGE_SOURCE_PAGE_NOT_FOUND',
      'KNOWLEDGE_SOURCE_SYNCING',
    ),
  },
  {
    on: ['POST /api/agents/runners/register'],
    reason:
      'Registering a runner needs a one-time registration token an administrator issues for a runner host.',
    errors: [{ status: 401, reason: 'REGISTRATION_TOKEN_INVALID' }],
  },
];

async function manifestOf(
  app: Application,
  state: QualityState,
): Promise<QualityManifest> {
  const identities: ManifestIdentity[] = [];
  for (const spec of QUALITY_STAFF)
    identities.push({
      id: state.staff[spec.key],
      key: spec.key,
      role: spec.roles.join(','),
      username: username(spec.key),
      source: 'generated',
      purpose: spec.purpose,
      signIn: { email: emailOf(username(spec.key)) },
      grants: await grantsOf(app, state.staff[spec.key]),
    });
  for (const spec of QUALITY_CUSTOMERS)
    identities.push({
      id: state.customers[spec.key].userId,
      key: spec.key,
      role: 'customer',
      username: null,
      source: 'generated',
      purpose: spec.purpose,
      signIn: { email: emailOf(username(spec.key)) },
      grants: await grantsOf(app, state.customers[spec.key].userId),
    });
  // Page grants name the client's routes, which the server cannot list: the unrestricted administrator holds every
  // one, so it takes those the other identities hold, and their business actions at full reach.
  const unrestricted = QUALITY_STAFF.filter((spec) =>
    spec.roles.includes('root'),
  ).map((spec) => spec.key as string);
  const held = identities
    .filter((identity) => !unrestricted.includes(identity.key))
    .flatMap((identity) => identity.grants)
    .map((grant) =>
      grant.includes(':') ? grant : grant.replace(/\.related$/, ''),
    );
  for (const identity of identities)
    if (unrestricted.includes(identity.key))
      identity.grants = [
        ...new Set([
          ...identity.grants,
          ...held,
          ...(await documentedActionsHeld(app, identity.id, identity.key)),
        ]),
      ].sort();

  const staff = staffReaders();
  const protectedRecords: ProtectedEntry[] = [];
  /** Each table's singular, which its markers and its routes' id parameter take. */
  const SINGULAR: Record<string, string> = {
    companies: 'company',
    contacts: 'contact',
    tickets: 'ticket',
    tasks: 'task',
  };
  /**
   * A record's base entry, which every operation binding its id reads: who reads it anywhere, its marker included
   * (staff through the business pages, customers through the portal), and who changes it.
   */
  const record = (
    entity: string,
    id: string,
    key: string,
    read: string[],
    write: string[],
    boundary: Boundary = 'record-action',
  ) => {
    const singular = SINGULAR[entity];
    const markers = [marker(singular, key)];
    protectedRecords.push({
      entity,
      id,
      markers,
      read,
      write,
      readBack: `/api/${entity}/${id}`,
      boundary,
    });
    /** The lists some operations take in place of the base entry's. */
    const only = (on: string[], lists: Partial<ProtectedEntry>) =>
      protectedRecords.push({
        entity,
        id,
        markers,
        read,
        write,
        boundary,
        on,
        ...lists,
      });
    return {
      only,
      /** Deleting it, which `bindings.paths` sends here and nowhere else. */
      deletedBy: (remove: string[]) =>
        only([`DELETE /api/${entity}/{${singular}Id}`], {
          write: remove,
        }),
    };
  };
  /** The customers of a company, who each see it in the portal. */
  const customersOf = (company: CompanyKey) =>
    QUALITY_CUSTOMERS.filter((spec) => spec.company === company).map(
      (spec) => spec.key,
    );

  for (const company of QUALITY_COMPANIES)
    record(
      'companies',
      state.companies[company.key],
      company.key,
      [...staff, ...customersOf(company.key)],
      staff,
    );
  record('companies', state.spareCompany, 'spare', staff, staff).deletedBy(
    managers(),
  );
  // A customer sees their own contact in the portal, and their colleagues' where the company shares tickets.
  for (const spec of QUALITY_CUSTOMERS)
    record(
      'contacts',
      state.customers[spec.key].contactId,
      spec.key,
      [...staff, ...portalReaders(spec.key)],
      staff,
    );
  record('contacts', state.spareContact, 'spare', staff, staff).deletedBy(
    managers(),
  );
  record('contacts', state.sparePortal.contactId, 'sparePortal', staff, staff);

  // A portal ticket: staff handle it; the customer, and their colleagues where the company shares tickets, read it
  // and write to it in the portal alone. Staff entered tickets never reach the portal.
  for (const spec of QUALITY_CUSTOMERS) {
    const customers = portalReaders(spec.key);
    record(
      'tickets',
      state.portalTickets[spec.key],
      spec.key,
      [...staff, ...customers],
      [...staff, ...customers],
    ).only(
      [
        'GET /api/portal/tickets/{ticketId}',
        'GET /api/portal/tickets/{ticketId}/messages',
        'POST /api/portal/tickets/{ticketId}/messages',
        'POST /api/portal/tickets/{ticketId}/read',
        'POST /api/portal/tickets/{ticketId}/resolve',
      ],
      {
        write: customers,
        readBack: `/api/portal/tickets/${state.portalTickets[spec.key]}`,
        boundary: customers.length > 1 ? 'container' : 'personal',
      },
    );
  }
  record('tickets', state.staffTicket, 'staff', staff, staff);
  record('tickets', state.manualTicket, 'manual', staff, staff).deletedBy(
    managers(),
  );

  // Refreshing the issue a task follows reads it again: whoever reads the task may (server/routes/support/tasks.ts).
  const refresh = ['POST /api/tasks/{taskId}/externalRefresh'];
  for (const owner of TASK_OWNERS)
    record(
      'tasks',
      state.tasks[owner]!,
      owner,
      staff,
      taskHandlers(owner),
    ).only(refresh, { write: staff });
  const spareTask = record(
    'tasks',
    state.spareTask,
    'spare',
    staff,
    taskHandlers(SPARE_TASK_OWNER),
  );
  spareTask.only(refresh, { write: staff });
  spareTask.deletedBy(managers());

  const { workflow } = state;
  record('tickets', workflow.ticket, 'workflow', staff, staff);
  /** A record whose routes do not follow its table's name: its base entry, and the lists of single operations. */
  const other = (
    entry: Omit<ProtectedEntry, 'boundary' | 'on'>,
    only: { on: string[]; write: string[] }[] = [],
  ) => {
    const { readBack: _readBack, ...shared } = entry;
    protectedRecords.push(
      { ...entry, boundary: 'record-action' },
      ...only.map((lists) => ({
        ...shared,
        boundary: 'record-action' as const,
        ...lists,
      })),
    );
  };
  /** The operations that end or delete a record, bound to the one kept for each. */
  const kept: Record<string, Record<string, string>> = {};
  const applicant: StaffKey = 'agent';
  for (const spec of QUALITY_APPROVALS) {
    const { id, taskId } = workflow.approvals[spec.key];
    const operation = 'operation' in spec ? spec.operation : undefined;
    const decides = operation?.includes('{taskId}');
    if (operation) kept[operation] = decides ? { taskId: taskId! } : { id };
    other(
      {
        entity: 'approvals',
        id,
        markers: [marker('approval', spec.key)],
        read: approvalReaders(applicant, spec.submit),
        write: [applicant],
        readBack: `/api/approvals/${id}`,
      },
      // The step named is the first supervisor's own, which nobody else may decide.
      operation && decides ? [{ on: [operation], write: ['supervisor'] }] : [],
    );
  }
  for (const key of FORM_REQUEST_KEYS)
    other({
      entity: 'formRequests',
      id: workflow.formRequests[key],
      markers: [marker('formRequest', key)],
      read: staff,
      write: staff,
      readBack: `/api/formRequests/${workflow.formRequests[key]}`,
    });
  for (const key of RECORD_KEYS) {
    other({
      entity: 'supportMailboxes',
      id: workflow.mailboxes[key].id,
      markers: [marker('mailbox', key)],
      read: managers(),
      write: managers(),
      readBack: '/api/supportMailboxes',
    });
    other({
      entity: 'skills',
      id: workflow.skills[key],
      markers: [marker('skill', key)],
      read: administrators(),
      write: administrators(),
      readBack: `/api/agents/skills/${workflow.skills[key]}`,
    });
  }
  // A run answers no text of its own, so its id marks it; nothing writes one that has ended.
  for (const run of workflow.agentRuns)
    other({
      entity: 'agentRuns',
      id: run.id,
      markers: [run.id],
      read: staff,
      write: [],
      readBack: `/api/tickets/${workflow.ticket}/agentRuns/${run.id}`,
    });
  const mailbox = workflow.mailboxes.default;
  const failedRun = mailbox.syncRuns.find((run) => run.status === 'failed')!;

  const entities: QualityManifest['entities'] = {
    services: [{ id: state.serviceId, isDefault: 'true' }],
    companies: [
      ...QUALITY_COMPANIES.map((company) => ({
        id: state.companies[company.key],
        key: company.key,
        ownerId: state.staff.supervisor,
        shareTickets: String(company.shareTickets),
      })),
      {
        id: state.spareCompany,
        key: 'spare',
        ownerId: state.staff.supervisor,
        shareTickets: 'false',
      },
    ],
    contacts: [
      ...QUALITY_CUSTOMERS.map((spec) => ({
        id: state.customers[spec.key].contactId,
        key: spec.key,
        companyId: state.companies[spec.company],
        userId: state.customers[spec.key].userId,
      })),
      {
        id: state.spareContact,
        key: 'spare',
        companyId: state.companies.privateCompany,
        userId: null,
      },
      {
        id: state.sparePortal.contactId,
        key: 'sparePortal',
        companyId: state.companies.privateCompany,
        userId: state.sparePortal.userId,
      },
    ],
    tickets: [
      ...QUALITY_CUSTOMERS.map((spec) => ({
        id: state.portalTickets[spec.key],
        key: spec.key,
        source: 'portal',
        companyId: state.companies[spec.company],
        contactId: state.customers[spec.key].contactId,
        ownerId: state.staff.agent,
      })),
      ...(['staff', 'manual'] as const).map((key) => ({
        id: key === 'staff' ? state.staffTicket : state.manualTicket,
        key,
        source: 'manual',
        companyId: state.companies.privateCompany,
        contactId: state.customers.customer.contactId,
        ownerId: state.staff.agent,
      })),
      {
        id: workflow.ticket,
        key: 'workflow',
        source: 'manual',
        companyId: state.companies.privateCompany,
        contactId: state.customers.customer.contactId,
        ownerId: state.staff.agent,
      },
    ],
    tasks: [
      ...TASK_OWNERS.map((owner) => ({ key: owner, id: state.tasks[owner]! })),
      { key: 'spare', id: state.spareTask },
    ].map(({ key, id }) => {
      const owner = key === 'spare' ? SPARE_TASK_OWNER : (key as StaffKey);
      return {
        id,
        key,
        ownerKey: owner,
        ownerId: state.staff[owner],
        createdById: state.staff[owner],
        ticketId: state.staffTicket,
      };
    }),
    users: [{ id: state.spareStaff, key: 'spareStaff' }],
    // What the pages that open a record by id need (`/companies/:companyId/services/:companyServiceId/edit`,
    // `/settings/assignment-rules/:ruleId/edit`, `/settings/api-access/:clientId/webhook`, `/help/:articleId`,
    // `/knowledge-sources/:sourceId/edit`, `/settings/api-keys/:identityId`, `/me/api-keys/:keyId`).
    companyServices: [
      {
        id: state.pages.companyService,
        key: 'default',
        companyId: state.companies.privateCompany,
        serviceId: state.serviceId,
      },
    ],
    assignmentRules: [
      {
        id: state.pages.assignmentRule,
        key: 'default',
        enabled: 'false',
        assigneeId: state.staff.agent,
      },
    ],
    supportApiClients: [
      {
        id: state.pages.apiClient.id,
        key: 'default',
        companyId: state.companies.privateCompany,
        serviceUserId: state.pages.apiClient.serviceUserId,
      },
    ],
    knowledgeDocs: [
      { id: state.pages.helpArticle, key: 'default', scope: HELP_SPACE.scope },
    ],
    knowledgeSources: [
      { id: state.pages.knowledgeSource, key: 'default', enabled: 'false' },
    ],
    systemApiKeys: [
      {
        id: state.pages.systemKey.identityId,
        key: 'default',
        keyId: state.pages.systemKey.keyId,
      },
    ],
    apiKeys: [
      {
        id: state.pages.personalKey.keyId,
        key: 'default',
        userId: state.pages.personalKey.userId,
        ownerKey: 'administrator',
      },
    ],
    approvals: QUALITY_APPROVALS.map(({ key, submit }) => ({
      id: workflow.approvals[key].id,
      key,
      approvalKey: SUPPORT_APPROVAL_KEY,
      status: submit ? 'running' : 'draft',
      ticketId: workflow.ticket,
      applicantKey: applicant,
      applicantId: state.staff[applicant],
      approverKey: submit ? 'supervisor' : null,
      taskId: workflow.approvals[key].taskId,
    })),
    formRequests: FORM_REQUEST_KEYS.map((key) => ({
      id: workflow.formRequests[key],
      key,
      state: key === 'restorable' ? 'ignored' : 'pending',
    })),
    supportMailboxes: RECORD_KEYS.map((key) => ({
      id: workflow.mailboxes[key].id,
      key,
      enabled: 'false',
      accountId: workflow.mailboxes[key].accountId,
      accountStatus: 'disabled',
      identityId: workflow.mailboxes[key].identityId,
      serviceUserId: workflow.mailboxes[key].serviceUserId,
    })),
    mailSyncRuns: RECORD_KEYS.flatMap((key) =>
      workflow.mailboxes[key].syncRuns.map((run) => ({
        id: run.id,
        key: `${key}-${run.status}`,
        status: run.status,
        mailboxId: workflow.mailboxes[key].id,
      })),
    ),
    agentRuns: workflow.agentRuns.map((run) => ({
      id: run.id,
      key: run.capability,
      status: 'failed',
      failureCode: run.failureCode,
      ticketId: workflow.ticket,
      authorizedById: state.staff.administrator,
    })),
    skills: RECORD_KEYS.map((key) => ({
      id: workflow.skills[key],
      key,
      versions: '1,2',
      createdById: state.staff.administrator,
    })),
  };

  return {
    seed: QUALITY_SEED,
    identities,
    authentication: QUALITY_AUTHENTICATION,
    protected: protectedRecords,
    bindings: {
      values: {
        userId: state.staff.agent,
        companyId: state.companies.privateCompany,
        contactId: state.customers.customer.contactId,
        ticketId: state.staffTicket,
        taskId: state.tasks.agent!,
        recordId: state.staffTicket,
        approvalId: workflow.approvals.draft.id,
        skillId: workflow.skills.default,
      },
      // Operations that delete, lock out or decide reach the records kept for them, never one other operations
      // bind or an identity signs in as.
      paths: {
        'DELETE /api/companies/{companyId}': { companyId: state.spareCompany },
        'DELETE /api/contacts/{contactId}': { contactId: state.spareContact },
        'DELETE /api/tickets/{ticketId}': { ticketId: state.manualTicket },
        'DELETE /api/tasks/{taskId}': { taskId: state.spareTask },
        'POST /api/contacts/{contactId}/portalPassword': {
          contactId: state.sparePortal.contactId,
        },
        '/api/users/{userId}*': { userId: state.spareStaff },
        '/api/lifecycles/tickets/{recordId}*': { recordId: state.staffTicket },
        '/api/lifecycles/tasks/{recordId}*': { recordId: state.tasks.agent! },
        // `id` and `version` name different things from route to route, so each operation is bound in full.
        // The submitted one, which more than its applicant reads; its edit page takes the draft.
        'GET /api/approvals/{approvalId}': {
          approvalId: workflow.approvals.pending.id,
        },
        'GET /api/approvalFlows/documents/{id}': {
          id: workflow.approvals.pending.id,
        },
        'PATCH /api/approvalFlows/documents/{id}': {
          id: workflow.approvals.draft.id,
        },
        ...kept,
        'GET /api/formRequests/{id}': { id: workflow.formRequests.default },
        'POST /api/formRequests/{id}/convert': {
          id: workflow.formRequests.default,
        },
        'POST /api/formRequests/{id}/ignore': {
          id: workflow.formRequests.ignorable,
        },
        'POST /api/formRequests/{id}/restore': {
          id: workflow.formRequests.restorable,
        },
        'PUT /api/supportMailboxes/{id}': { id: mailbox.id },
        'DELETE /api/supportMailboxes/{id}': {
          id: workflow.mailboxes.spare.id,
        },
        'GET /api/supportMailboxes/{id}/syncRuns': { id: mailbox.id },
        'POST /api/supportMailboxes/{id}/syncRuns/{runId}/retry': {
          id: mailbox.id,
          runId: failedRun.id,
        },
        'POST /api/supportMailboxes/{id}/syncRuns/{runId}/cancel': {
          id: mailbox.id,
          runId: failedRun.id,
        },
        'GET /api/tickets/{ticketId}/agentRuns/{runId}': {
          ticketId: workflow.ticket,
          runId: workflow.agentRuns[0].id,
        },
        'GET /api/agents/skills/{skillId}/versions/{version}': {
          skillId: workflow.skills.default,
          version: '1',
        },
        'POST /api/agents/skills/{skillId}/versions/{version}/restore': {
          skillId: workflow.skills.default,
          version: '1',
        },
        'DELETE /api/agents/skills/{skillId}': {
          skillId: workflow.skills.spare,
        },
      },
    },
    declarations: DECLARATIONS,
    conditions: CONDITIONS,
    projects: [],
    entities,
    disposableIdentities: state.disposable.map((person, index) => ({
      id: person.id,
      username: `quality_disposable_${index}`,
      source: 'generated',
      purpose: 'session-invalidation',
      operation: person.operation,
      ...(person.targetId
        ? {
            targetUserId: person.targetId,
            targetUsername: `quality_target_${index}`,
          }
        : {}),
      signIn: { email: emailOf(`quality_disposable_${index}`) },
    })),
  };
}

export async function seedQualityData(
  app: Application,
  password: string,
): Promise<QualitySeedResult> {
  const started = performance.now();
  const connection = app.container.resolve(databaseManagerToken).connection();
  const existing = await readState(connection);
  await assertQualityIsolation(connection, existing);
  const state = existing ?? (await generate(app, password));
  const manifest = await manifestOf(app, state);
  const counts: Record<string, number> = {
    identities: manifest.identities.length,
    disposableIdentities: manifest.disposableIdentities.length,
  };
  for (const [table, rows] of Object.entries(manifest.entities))
    counts[table] = rows.length;
  return {
    seed: QUALITY_SEED,
    digest: createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
    durationMs: Math.round(performance.now() - started),
    reused: Boolean(existing),
    counts,
    manifest,
  };
}
