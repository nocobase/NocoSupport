import {
  anyScope,
  authorizationToken,
  condition,
} from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import { loggingToken } from '@nocobase/app-server/logging';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';
import {
  UserRoleScopeError,
  userRoleScopeRegistryToken,
  type UserRoleScope,
} from '@nocobase/app-plugin-users/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';
import { scopedApiKeysToken } from '@nocobase/app-plugin-api-keys/server';

import { customerAccountCheck } from '../support/portal-guard.js';

import {
  companiesResource,
  companyServicesResource,
  contactsResource,
  SERVICES_SETTINGS,
  supportTitle,
  TAGS_SETTINGS,
  APPROVAL_ITEMS_SETTINGS,
  APPROVAL_RULES_SETTINGS,
  ASSIGNMENT_RULES_SETTINGS,
  DEMO_DATA_SETTINGS,
  FILES_SETTINGS,
  approvalsApplied,
  approvalsAssigned,
  approvalsResource,
  tasksInvolved,
  tasksResource,
  TICKET_STATUSES_SETTINGS,
  ticketsInvolved,
  ticketsResource,
  WORKFLOWS_SETTINGS,
} from '../support/resources.js';
import { wakeDueTickets } from '../support/tickets.js';
import { lifecycleRuntimeToken, lifecycleSweepToken } from './lifecycles.js';

/**
 * Opts the support feature's collections, business actions, record access and settings items into the permission
 * model, and gives the lifecycle sweep the tickets' share of its work: waking scheduled tickets.
 */
/**
 * A role scope that holds nothing and offers nothing: it is how user management asks the application before it
 * changes an account's roles, and the application answers no for a customer portal account. A customer is never
 * a colleague, whatever permission set someone would give them.
 */
export const customerAccountGuard: UserRoleScope = {
  key: 'customerPortal',
  label: 'Customer portal',
  labelI18nKey: 'userRoleScopes.customerPortal',
  selection: 'multiple',
  options: () => Promise.resolve([]),
  get: () => Promise.resolve([]),
  getMany: (userIds) =>
    Promise.resolve(Object.fromEntries(userIds.map((id) => [id, []]))),
  findUserIds: () => Promise.resolve([]),
  replace: (_userId, value) => {
    if (Array.isArray(value) ? value.length > 0 : Boolean(value))
      return Promise.reject(
        new UserRoleScopeError(
          'INVALID_ROLE_SCOPE_VALUE',
          'Customer portal access is given on the contact, not here.',
        ),
      );
    return Promise.resolve();
  },
  assertCanAdminister: async (userId, _actorId, action, connection) => {
    if (action !== 'assign-role') return;
    if (await isCustomerAccount(connection, userId))
      throw new UserRoleScopeError(
        'CUSTOMER_ACCOUNT_NO_ROLES',
        'This account belongs to a customer portal contact: it cannot be given roles.',
      );
  },
};

async function isCustomerAccount(
  connection: DatabaseConnection,
  userId: string,
): Promise<boolean> {
  return Boolean(
    await connection.query
      .selectFrom('contacts')
      .select('id')
      .where('userId', '=', userId)
      .executeTakeFirst(),
  );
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
        .register(customerAccountGuard);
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
      [TICKET_STATUSES_SETTINGS, 'ticketStatuses'],
      [APPROVAL_ITEMS_SETTINGS, 'approvalItems'],
      [APPROVAL_RULES_SETTINGS, 'approvalRules'],
      [ASSIGNMENT_RULES_SETTINGS, 'assignmentRules'],
      [FILES_SETTINGS, 'attachments'],
      [WORKFLOWS_SETTINGS, 'workflows'],
      [DEMO_DATA_SETTINGS, 'demoData'],
    ] as const) {
      authz.settings.add({
        id,
        title: supportTitle(`settings.${key}`),
        actions: [
          { name: 'read', title: supportTitle('actions.read') },
          { name: 'update', title: supportTitle('actions.update') },
        ],
      });
      authz.ui.place({ type: 'settings', id }, { section: 'support.admin' });
    }
  }
}
