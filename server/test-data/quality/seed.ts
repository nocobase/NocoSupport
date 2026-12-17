/**
 * The quality dataset (APP_TEST_DATA=quality): the staff and portal customers on Support's permission ladder
 * (identities.ts), the companies, contacts, tickets, tasks and approvals between them, and the manifest a NocoBase
 * Studio quality test reads from application storage (quality/manifest.json). People are created through the users
 * plugin and the portal's own account sync, records through the services the routes use, so they carry the same
 * history, numbers, owners and lifecycle states as real ones.
 *
 * Ids come from the database, so they differ between fresh databases; a repeat start on the same database rebuilds
 * the manifest from the marker row without writing anything. Credentials and record content never enter the
 * manifest: only ids, relationships, synthetic markers and permission lists.
 */
import { createHash, randomUUID } from 'node:crypto';
import { userAdministrationServiceToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { userManagementServiceToken } from '@nocobase/app-plugin-users/server/tokens';
import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { lifecycleRuntimeToken } from '../../providers/lifecycles.js';
import { createApproval, submitApproval } from '../../support/approvals.js';
import {
  markCustomerAccount,
  syncPortalAccount,
} from '../../support/portal.js';
import { readerAuthorization } from '../../support/reader-authorization.js';
import { createTask } from '../../support/tasks.js';
import { createTicket } from '../../support/tickets.js';
import {
  APPLICANT,
  APPROVER,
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
  draftDeleters,
  managers,
  portalReaders,
  staffReaders,
  taskHandlers,
} from './identities.js';

/** The `supportSettings` row that records what the generator created; no setting of the application reads it. */
export const QUALITY_MARKER = 'quality-dataset-v1';

/** The tables whose rows the generator writes, which an isolated database holds no others of. */
const BUSINESS_TABLES = [
  'services',
  'companies',
  'contacts',
  'tickets',
  'tasks',
  'approvals',
] as const;
type BusinessTable = (typeof BUSINESS_TABLES)[number];

/** The approval item the approvals are for: required data, present without sample data. */
const APPROVAL_ITEM = 'approval-item-other';

/** What the marker row keeps: the ids the generator created. */
interface QualityState {
  version: 1;
  staff: Record<StaffKey, string>;
  customers: Record<CustomerKey, { userId: string; contactId: string }>;
  companies: Record<CompanyKey, string>;
  /** A company with nothing in it and a contact with no tickets: what deleting either needs. */
  spareCompany: string;
  spareContact: string;
  serviceId: string;
  /** One portal ticket per customer. */
  portalTickets: Record<CustomerKey, string>;
  /** Entered by hand: the approvals' ticket, and one without approvals that may be deleted. */
  staffTicket: string;
  manualTicket: string;
  tasks: Partial<Record<StaffKey, string>>;
  approvals: { draft: string; pending: string };
  disposable: { operation: string; id: string; targetId?: string }[];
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
  bindings: { values: Record<string, string> };
  declarations: (
    | { on: string[]; action: string }
    | {
        on: string[];
        access: 'public' | 'signed-in' | 'own' | 'none' | 'external';
        reason: string;
      }
  )[];
  conditions: { on: string[]; reason: string }[];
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
export const marker = (entity: string, key: string) =>
  `QUALITY-${QUALITY_SEED}-${entity.toUpperCase()}-${key.toUpperCase()}`;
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
  return {
    services: [state.serviceId],
    companies: [...Object.values(state.companies), state.spareCompany],
    contacts: [
      ...Object.values(state.customers).map((c) => c.contactId),
      state.spareContact,
    ],
    tickets: [
      ...Object.values(state.portalTickets),
      state.staffTicket,
      state.manualTicket,
    ],
    tasks: Object.values(state.tasks).filter((id): id is string => !!id),
    approvals: [state.approvals.draft, state.approvals.pending],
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
  const value: unknown =
    typeof row.values === 'string' ? JSON.parse(row.values) : row.values;
  return value as QualityState;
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

  // Each customer's contact, and its portal account, as turning portal access on makes it; a customer holds no role.
  const customers = {} as QualityState['customers'];
  for (const spec of QUALITY_CUSTOMERS)
    await database.transaction(async (connection) => {
      const contactId = randomUUID();
      const email = emailOf(username(spec.key));
      const values = {
        id: contactId,
        name: marker('contact', spec.key),
        companyId: companies[spec.company],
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
        .findOne({ filter: { id: companies[spec.company] } });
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
        throw new Error(
          `Quality test data gave ${spec.key} no portal account.`,
        );
      await markCustomerAccount(connection, portal.userId);
      await connection.query
        .updateTable('contacts')
        .set({ portalAccess: true, userId: portal.userId })
        .where('id', '=', contactId)
        .execute();
      customers[spec.key] = { userId: portal.userId, contactId };
    });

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

  const tasks: QualityState['tasks'] = {};
  for (const owner of TASK_OWNERS)
    tasks[owner] = await database.transaction(
      async (connection) =>
        (
          await createTask(
            connection,
            runtime,
            {
              title: marker('task', owner),
              description: null,
              ownerId: staff[owner],
              dueAt: null,
              ticketIds: [staffTicket],
            },
            staff[owner],
          )
        ).id,
    );

  const approval = (key: string, submit: boolean) =>
    database.transaction(async (connection) => {
      const { id } = await createApproval(
        connection,
        runtime,
        {
          ticketId: staffTicket,
          itemId: APPROVAL_ITEM,
          amount: null,
          description: marker('approval', key),
          approverId: staff[APPROVER],
        },
        staff[APPLICANT],
      );
      if (submit)
        await submitApproval(connection, runtime, id, staff[APPLICANT], 1);
      return id;
    });
  const approvals = {
    draft: await approval('draft', false),
    pending: await approval('pending', true),
  };

  const state: QualityState = {
    version: 1,
    staff,
    customers,
    companies,
    spareCompany,
    spareContact,
    serviceId,
    portalTickets,
    staffTicket,
    manualTicket,
    tasks,
    approvals,
    disposable,
  };
  await database
    .connection()
    .query.insertInto('supportSettings')
    .values({
      key: QUALITY_MARKER,
      values: JSON.stringify(state),
      createdAt: now,
      updatedAt: now,
      version: 1,
    })
    .execute();
  return state;
}

/**
 * The permissions a person holds as the running permission sets give them: `<resource>/<action>` for a business
 * action, `.related` where a record scope limits it to some records, and `<type>:<id>/<action>` for pages and settings.
 */
async function grantsOf(app: Application, userId: string): Promise<string[]> {
  const authz = await readerAuthorization(
    app.container.resolve(authorizationToken),
    userId,
  );
  const snapshot = await authz.snapshot();
  if (snapshot.unrestricted) return ['*'];
  const grants: string[] = [];
  for (const { resource, actions } of snapshot.permissions)
    for (const action of actions) {
      if (resource.type !== 'composite') {
        grants.push(`${resource.type}:${resource.id}/${action}`);
        continue;
      }
      const decision = await authz.authorize({
        resource: { type: 'composite', id: resource.id },
        action,
      });
      const database = (decision.conditions as { database?: unknown })
        ?.database as Record<string, unknown> | undefined;
      const related = Object.values(database ?? {}).some(
        (policy) =>
          typeof policy === 'object' &&
          policy !== null &&
          Object.values(policy as Record<string, unknown>).some(
            (node) =>
              typeof node === 'object' &&
              node !== null &&
              'scope' in node &&
              node.scope !== true,
          ),
      );
      grants.push(`${resource.id}/${action}${related ? '.related' : ''}`);
    }
  return grants.sort();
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
  { on: ['GET /api/approvals/{approvalId}'], action: 'support.approvals/view' },
  {
    on: ['PATCH /api/approvals/{approvalId}'],
    action: 'support.approvals/create',
  },
  {
    on: ['DELETE /api/approvals/{approvalId}'],
    action: 'support.approvals/delete',
  },
  {
    on: ['POST /api/lifecycles/approvals/{recordId}/fire'],
    action: 'support.approvals/decide',
  },
  {
    on: ['/api/portal/*'],
    access: 'own',
    reason:
      'The customer portal authorizes by the signed-in account’s contact alone, never by business permissions: a contact reaches their own tickets, and their company’s when it shares tickets.',
  },
];

/** Operations that reach an external platform the isolated instance has no connection or account for. */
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
  },
  {
    on: [
      '/api/supportMailboxes*',
      '/api/supportMailServers*',
      '/api/mail/*',
      'POST /api/tickets/{ticketId}/mail/{deliveryId}/retry',
    ],
    reason: 'Needs a connected mailbox and a mail server to send through.',
  },
  {
    on: ['/api/connections*', '/api/knowledgeSources*'],
    reason:
      'Needs credentials for an external platform or document source that the isolated instance does not have.',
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

  const staff = staffReaders();
  const protectedRecords: ProtectedEntry[] = [];
  /** A record's reading, editing and deleting boundaries for staff. */
  const staffEntries = (
    entity: string,
    path: string,
    param: string,
    id: string,
    markers: string[],
    edit: string[],
    remove: string[] | null,
  ) => {
    protectedRecords.push({
      entity,
      id,
      markers,
      read: staff,
      write: edit,
      readBack: `/api/${path}/${id}`,
      boundary: 'record-action',
      on: [`GET /api/${path}/{${param}}`, `PATCH /api/${path}/{${param}}`],
    });
    if (remove)
      protectedRecords.push({
        entity,
        id,
        markers,
        read: staff,
        write: remove,
        boundary: 'record-action',
        on: [`DELETE /api/${path}/{${param}}`],
      });
  };

  // Companies and contacts in use cannot be deleted (CONTACT_IN_USE, COMPANY_IN_USE), whoever asks: the spare ones
  // carry the delete boundary.
  for (const company of QUALITY_COMPANIES)
    staffEntries(
      'companies',
      'companies',
      'companyId',
      state.companies[company.key],
      [marker('company', company.key)],
      staff,
      null,
    );
  staffEntries(
    'companies',
    'companies',
    'companyId',
    state.spareCompany,
    [marker('company', 'spare')],
    staff,
    managers(),
  );
  staffEntries(
    'contacts',
    'contacts',
    'contactId',
    state.spareContact,
    [marker('contact', 'spare')],
    staff,
    managers(),
  );
  for (const spec of QUALITY_CUSTOMERS) {
    staffEntries(
      'contacts',
      'contacts',
      'contactId',
      state.customers[spec.key].contactId,
      [marker('contact', spec.key)],
      staff,
      null,
    );
    // A portal ticket: staff read and handle it; the customer, and their colleagues where the company shares
    // tickets, read it and write to it in the portal. Staff entered tickets never reach the portal.
    const id = state.portalTickets[spec.key];
    const markers = [marker('ticket', spec.key)];
    staffEntries('tickets', 'tickets', 'ticketId', id, markers, staff, null);
    const customers = portalReaders(spec.key);
    protectedRecords.push({
      entity: 'tickets',
      id,
      markers,
      read: [...staff, ...customers],
      write: customers,
      readBack: `/api/portal/tickets/${id}`,
      boundary: customers.length > 1 ? 'container' : 'personal',
      on: [
        'GET /api/portal/tickets/{ticketId}',
        'GET /api/portal/tickets/{ticketId}/messages',
        'POST /api/portal/tickets/{ticketId}/messages',
        'POST /api/portal/tickets/{ticketId}/read',
        'POST /api/portal/tickets/{ticketId}/resolve',
      ],
    });
  }
  staffEntries(
    'tickets',
    'tickets',
    'ticketId',
    state.staffTicket,
    [marker('ticket', 'staff')],
    staff,
    null,
  );
  staffEntries(
    'tickets',
    'tickets',
    'ticketId',
    state.manualTicket,
    [marker('ticket', 'manual')],
    staff,
    managers(),
  );
  for (const owner of TASK_OWNERS)
    staffEntries(
      'tasks',
      'tasks',
      'taskId',
      state.tasks[owner]!,
      [marker('task', owner)],
      taskHandlers(owner),
      managers(),
    );
  // A draft is its applicant's to change; deleting it is theirs and the managers'.
  staffEntries(
    'approvals',
    'approvals',
    'approvalId',
    state.approvals.draft,
    [marker('approval', 'draft')],
    [APPLICANT],
    draftDeleters(APPLICANT),
  );
  // A submitted approval is decided by its approver alone.
  protectedRecords.push({
    entity: 'approvals',
    id: state.approvals.pending,
    markers: [marker('approval', 'pending')],
    read: staff,
    write: [APPROVER],
    readBack: `/api/approvals/${state.approvals.pending}`,
    boundary: 'personal',
    on: ['POST /api/lifecycles/approvals/{recordId}/fire'],
  });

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
    ],
    tasks: TASK_OWNERS.map((owner) => ({
      id: state.tasks[owner]!,
      ownerKey: owner,
      ownerId: state.staff[owner],
      createdById: state.staff[owner],
      ticketId: state.staffTicket,
    })),
    approvals: (['draft', 'pending'] as const).map((key) => ({
      id: state.approvals[key],
      key,
      status: key === 'draft' ? 'draft' : 'pending',
      applicantId: state.staff[APPLICANT],
      approverId: state.staff[APPROVER],
      ticketId: state.staffTicket,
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
        approvalId: state.approvals.draft,
        recordId: state.approvals.draft,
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
