import {
  anyScope,
  authorizationToken,
  condition,
} from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import { i18nToken } from '@nocobase/app-server/i18n';
import { resolveUserLocale } from '@nocobase/app-plugin-users/server';
import { loggingToken } from '@nocobase/app-server/logging';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';
import {
  UserRoleScopeError,
  userPreferencesServiceToken,
  userRoleScopeRegistryToken,
  type UserRoleScope,
} from '@nocobase/app-plugin-users/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';
import { scopedApiKeysToken } from '@nocobase/app-plugin-api-keys/server';

import { isCustomerAccount } from '../support/portal.js';
import { customerAccountCheck } from '../support/portal-guard.js';

import {
  companiesResource,
  companyServicesResource,
  contactsResource,
  SERVICES_SETTINGS,
  supportTitle,
  TAGS_SETTINGS,
  ASSIGNMENT_RULES_SETTINGS,
  CHANNEL_NOTIFICATIONS_SETTINGS,
  API_CLIENTS_SETTINGS,
  FEISHU_SETTINGS,
  IM_GROUPS_SETTINGS,
  GITHUB_SETTINGS,
  LINEAR_SETTINGS,
  JIRA_SETTINGS,
  STUDIO_SETTINGS,
  SLACK_SETTINGS,
  WHATSAPP_SETTINGS,
  DISCORD_SETTINGS,
  TEAMS_SETTINGS,
  WECHAT_SETTINGS,
  AGENT_SETTINGS,
  HELP_CENTER_SETTINGS,
  approvalsApplied,
  approvalsAssigned,
  approvalsResource,
  tasksInvolved,
  tasksResource,
  ticketsInvolved,
  ticketsResource,
  WORKFLOWS_SETTINGS,
} from '../support/resources.js';
import { SUPPORT_CHANNEL_CONNECTIONS } from '../support/channel-connection.js';
import { SERVICE_ACCOUNT_TABLES } from '../support/service-accounts.js';
import { wakeDueTickets } from '../support/tickets.js';
import { lifecycleRuntimeToken, lifecycleSweepToken } from './lifecycles.js';

/** The role scope that marks customer portal accounts, and the two values its list filter takes. */
export const CUSTOMER_PORTAL_SCOPE = 'customerPortal';
const CUSTOMER_ROLE = 'customer';
const STAFF_ROLE = 'staff';

/**
 * Opts the support feature's collections, business actions, record access and settings items into the permission
 * model, and gives the lifecycle sweep the tickets' share of its work: waking scheduled tickets.
 */
/**
 * The customer-portal role scope. User management asks it before it changes an account's roles, and it answers no
 * for a customer portal account: a customer is never a colleague, whatever permission set someone would give them.
 * It also tells the two kinds of account apart for the user list, read-only: a portal account (a contact's, switched on
 * the contact) reads as `customer`, and the list's `role` filter finds `customer` accounts or every other, `staff`.
 */
const customerAccountGuard = (app: Application): UserRoleScope => ({
  key: CUSTOMER_PORTAL_SCOPE,
  label: 'Customer portal',
  labelI18nKey: 'userRoleScopes.customerPortal',
  selection: 'multiple',
  options: () =>
    Promise.resolve([
      {
        value: CUSTOMER_ROLE,
        label: 'Customer',
        labelI18nKey: 'userRoleScopes.customer',
        assignable: false,
        removable: false,
      },
    ]),
  get: async (userId, connection) =>
    (await isCustomerAccount(connection, userId)) ? [CUSTOMER_ROLE] : [],
  getMany: async (userIds, connection) => {
    const customers = await customerIds(connection, userIds);
    return Object.fromEntries(
      userIds.map((id) => [id, customers.has(id) ? [CUSTOMER_ROLE] : []]),
    );
  },
  findUserIds: async (role, connection) => {
    const customers = await customerIds(connection);
    if (role === CUSTOMER_ROLE) return [...customers];
    if (role !== STAFF_ROLE) return [];
    // Every account but a customer's; the list applies its own filters (deleted accounts, status) on top.
    const accounts = await connection.query
      .selectFrom('user')
      .select('id')
      .execute();
    return accounts
      .map((row) => String(row.id))
      .filter((id) => !customers.has(id));
  },
  // What the account is follows the contact: an edit may send it back as it is, never change it.
  replace: async (userId, value, connection) => {
    const sent = (Array.isArray(value) ? value : value ? [value] : []).map(
      String,
    );
    const current = (await isCustomerAccount(connection, userId))
      ? [CUSTOMER_ROLE]
      : [];
    if (sent.join() !== current.join())
      throw new UserRoleScopeError(
        'INVALID_ROLE_SCOPE_VALUE',
        'Customer portal access is given on the contact, not here.',
      );
  },
  assertCanAdminister: async (userId, _actorId, action, connection) => {
    if (action !== 'assign-role') return;
    if (await isCustomerAccount(connection, userId))
      throw new UserRoleScopeError(
        'CUSTOMER_ACCOUNT_NO_ROLES',
        'This account belongs to a customer portal contact: it cannot be given roles.',
      );
  },
  // Deleting an account is this application's to allow. It is refused while the account still answers for something,
  // so nothing is left with an owner nobody can act as; history (timelines, settings changes) keeps naming it.
  assertCanDelete: async (userId, actorId, connection) =>
    assertNothingRestsOn(connection, userId, () =>
      chatAccountMessage(app, connection, actorId),
    ),
  // What only serves the account itself goes with it.
  onDelete: async (userId, connection) => {
    for (const table of [
      'ticketParticipants',
      'supportAssistantSessions',
      'portalTicketReads',
    ])
      await connection.query
        .deleteFrom(table)
        .where('userId', '=', userId)
        .execute();
  },
});

// The role scope receives the administrator's ID and transaction, without an HTTP context.
async function chatAccountMessage(
  app: Application,
  connection: DatabaseConnection,
  actorId: string,
) {
  const preferences = app.container.resolve(userPreferencesServiceToken);
  const i18n = app.container.resolve(i18nToken);
  const locale = await resolveUserLocale(
    { get: (id, key) => preferences.get(id, key, connection) },
    i18n,
    actorId,
  );
  await i18n.ensureLocaleLoaded(locale);
  return i18n.getFixedT('nocosupport', locale)('accounts.chatServiceAccount');
}

async function assertNothingRestsOn(
  connection: DatabaseConnection,
  userId: string,
  chatMessage: () => Promise<string>,
): Promise<void> {
  if (await isCustomerAccount(connection, userId))
    throw new UserRoleScopeError(
      'CUSTOMER_ACCOUNT_DELETE',
      'This account belongs to a customer portal contact: turn portal access off on the contact instead.',
    );
  const any = async (
    table: string,
    column: string,
    where?: readonly [string, string, unknown],
  ) => {
    let query = connection.query
      .selectFrom(table)
      .select('id')
      .where(column, '=', userId);
    if (where) query = query.where(where[0], where[1] as never, where[2]);
    return Boolean(await query.limit(1).executeTakeFirst());
  };
  const work = [
    await any('tickets', 'ownerId', ['status', '!=', 'done']),
    await any('tasks', 'ownerId', ['status', '=', 'todo']),
    await any('approvals', 'approverId', ['status', '=', 'pending']),
    await any('companies', 'ownerId'),
    await any('contacts', 'ownerId'),
    // An external document source syncs as whoever saved it last (.agents/rules/knowledge-sources.md).
    await any('supportKnowledgeSources', 'authorId', ['enabled', '=', true]),
  ];
  if (work.some(Boolean))
    throw new UserRoleScopeError(
      'USER_HAS_OPEN_WORK',
      'This person still owns open tickets, tasks, pending approvals, companies or contacts, or an external document source syncs as them: hand them over first.',
    );
  for (const table of SERVICE_ACCOUNT_TABLES)
    if (await any(table, 'serviceUserId'))
      throw new UserRoleScopeError(
        'SERVICE_ACCOUNT_IN_USE',
        Object.values(SUPPORT_CHANNEL_CONNECTIONS).includes(table)
          ? await chatMessage()
          : 'This account is how a connected integration acts: remove the integration instead.',
      );
}

/**
 * The accounts among `userIds` (or all) ever issued to a contact, as `supportCustomerAccounts` records them: one whose
 * contact was deleted stays a customer's.
 */
async function customerIds(
  connection: DatabaseConnection,
  userIds?: readonly string[],
): Promise<Set<string>> {
  let query = connection.query
    .selectFrom('supportCustomerAccounts')
    .select('userId');
  if (userIds) {
    if (userIds.length === 0) return new Set();
    query = query.where('userId', 'in', [...userIds]);
  }
  const rows = await query.execute();
  return new Set(rows.map((row) => String(row.userId)));
}

export default class SupportProvider extends ServiceProvider<Application> {
  readonly name = 'app/support';
  private releaseGuard: (() => void) | undefined;
  private releaseKeyPolicy: (() => void) | undefined;

  override shutdown(): Promise<void> {
    this.releaseGuard?.();
    this.releaseGuard = undefined;
    this.releaseKeyPolicy?.();
    this.releaseKeyPolicy = undefined;
    customerAccountCheck.current = null;
    return Promise.resolve();
  }

  override register(): void {
    this.app.container.singleton(lifecycleSweepToken, () => ({
      sweep: async () => {
        const database = this.app.container.resolve(databaseManagerToken);
        const logger = this.app.container
          .resolve(loggingToken)
          .getLogger('support');
        await wakeDueTickets(
          database.connection(),
          this.app.container.resolve(lifecycleRuntimeToken),
          new Date(),
          (error, ticketId) =>
            logger.warn(
              { err: error, ticketId },
              'A scheduled ticket did not wake.',
            ),
        );
      },
    }));
  }

  override async boot(): Promise<void> {
    // Customer portal accounts: no API keys (`/api/apiKeys`, through the plugin's own policy) and, through the
    // Better Auth guard in server/config/auth.ts, no key management or device approval at all.
    const isCustomer = (userId: string) =>
      isCustomerAccount(
        this.app.container.resolve(databaseManagerToken).connection(),
        userId,
      );
    customerAccountCheck.current = isCustomer;
    if (this.app.container.has(scopedApiKeysToken))
      this.releaseKeyPolicy = this.app.container
        .resolve(scopedApiKeysToken)
        .setOwnKeyPolicy(async (userId) => !(await isCustomer(userId)));
    if (this.app.container.has(userRoleScopeRegistryToken))
      this.releaseGuard = this.app.container
        .resolve(userRoleScopeRegistryToken)
        .register(customerAccountGuard(this.app));
    if (!this.app.container.has(authorizationToken)) return;
    const authz = this.app.container.resolve(authorizationToken);
    const database = this.app.container.resolve(databaseManagerToken);
    for (const name of [
      'companies',
      'contacts',
      'companyServices',
      'services',
      'tickets',
      'tasks',
      'approvals',
    ])
      authz.database.collections.add({
        name,
        title: supportTitle(`collections.${name}`),
      });

    // An agent handles the tickets they own or take part in. Participations are read when a decision is made, so
    // being added to a ticket takes effect on the next request.
    authz.recordAccess.define(
      ticketsInvolved.resolver(async ({ principal }) => {
        if (principal.type !== 'user') return false;
        const rows = await database
          .connection()
          .query.selectFrom('ticketParticipants')
          .select('ticketId')
          .where('userId', '=', principal.id)
          .execute();
        return anyScope([
          condition('ownerId', '$eq', principal.id),
          ...rows.map((row) => condition('id', '$eq', String(row.ticketId))),
        ]);
      }),
    );

    // A task is handled by its owner and by whoever created it.
    authz.recordAccess.define(
      tasksInvolved.resolver(({ principal }) =>
        principal.type === 'user'
          ? anyScope([
              condition('ownerId', '$eq', principal.id),
              condition('createdById', '$eq', principal.id),
            ])
          : false,
      ),
    );

    // Approvals: decided by the approver they are assigned to; a draft deleted by its applicant.
    authz.recordAccess.define(
      approvalsAssigned.resolver(({ principal }) =>
        principal.type === 'user'
          ? condition('approverId', '$eq', principal.id)
          : false,
      ),
    );
    authz.recordAccess.define(
      approvalsApplied.resolver(({ principal }) =>
        principal.type === 'user'
          ? condition('applicantId', '$eq', principal.id)
          : false,
      ),
    );

    authz.ui.sections.add({
      name: 'support',
      title: supportTitle('sections.support'),
      parent: 'business',
    });
    const section = { section: 'support' };
    authz.ui.place(authz.compositeResources.define(ticketsResource), section);
    authz.ui.place(authz.compositeResources.define(tasksResource), section);
    authz.ui.place(authz.compositeResources.define(approvalsResource), section);
    authz.ui.place(authz.compositeResources.define(companiesResource), section);
    authz.ui.place(authz.compositeResources.define(contactsResource), section);
    authz.ui.place(
      authz.compositeResources.define(companyServicesResource),
      section,
    );

    authz.ui.sections.add({
      name: 'support.admin',
      title: supportTitle('sections.support'),
      parent: 'administration',
    });
    for (const [id, key] of [
      [SERVICES_SETTINGS, 'services'],
      [TAGS_SETTINGS, 'tags'],
      [ASSIGNMENT_RULES_SETTINGS, 'assignmentRules'],
      [CHANNEL_NOTIFICATIONS_SETTINGS, 'channelNotifications'],
      [WORKFLOWS_SETTINGS, 'workflows'],
      [API_CLIENTS_SETTINGS, 'apiClients'],
      [IM_GROUPS_SETTINGS, 'imGroups'],
      [FEISHU_SETTINGS, 'feishu'],
      [SLACK_SETTINGS, 'slack'],
      [WHATSAPP_SETTINGS, 'whatsapp'],
      [DISCORD_SETTINGS, 'discord'],
      [TEAMS_SETTINGS, 'teams'],
      [WECHAT_SETTINGS, 'wechat'],
      [GITHUB_SETTINGS, 'github'],
      [LINEAR_SETTINGS, 'linear'],
      [JIRA_SETTINGS, 'jira'],
      [STUDIO_SETTINGS, 'studio'],
      [AGENT_SETTINGS, 'agent'],
      [HELP_CENTER_SETTINGS, 'helpCenter'],
    ] as const) {
      authz.settings.add({
        id,
        title: supportTitle(`settings.${key}`),
        actions: [
          { name: 'read', title: supportTitle('actions.read') },
          { name: 'update', title: supportTitle('actions.update') },
          // Starting an evaluation from the Evaluations page calls the real model and is charged: its own action, so
          // reading the results does not let anyone run them (`202611190201_support_agent_evaluate_permission`).
          ...(id === AGENT_SETTINGS
            ? [{ name: 'evaluate', title: supportTitle('actions.evaluate') }]
            : []),
        ],
      });
      authz.ui.place({ type: 'settings', id }, { section: 'support.admin' });
    }
  }
}
