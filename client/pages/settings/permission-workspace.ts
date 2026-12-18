import type { PermissionWorkspaceSelection } from '@nocobase/app-plugin-authorization/client/settings';
import { APP_NS } from '@nocobase/i18n/client';

/**
 * Configure this selection whenever the app adds a business feature. Give each action a localized description,
 * map each page's primary and related objects, and name additional scope slots with registered collection titles.
 * The authorization plugin reads it through its `workspace` option in `client/plugins.ts`; see
 * .agents/skills/nocobase-app-development/references/authorization.md for the role editor example.
 *
 * The role editor lists a composite resource only when it is selected here: every composite the support provider
 * registers (server/support/resources.ts) has an entry with every action it registers.
 * `tests/server/permission-workspace-catalog.test.ts` compares this selection with the running application's catalog.
 */

const describe = (object: string, actions: readonly string[]) =>
  Object.fromEntries(
    actions.map((action) => [
      action,
      { key: `authz.descriptions.${object}.${action}`, ns: APP_NS },
    ]),
  );

const TICKET_PAGE_RELATED = [
  'support.tasks',
  'support.approvals',
  'support.companies',
  'support.contacts',
];

export const permissionWorkspaceSelection: PermissionWorkspaceSelection = {
  business: [
    {
      type: 'composite',
      id: 'support.tickets',
      actions: ['view', 'create', 'handle', 'assign', 'delete'],
      actionDescriptions: describe('tickets', [
        'view',
        'create',
        'handle',
        'assign',
        'delete',
      ]),
      scopeOrder: ['allRecords', 'support.ticketsInvolved'],
      // The ticket being created has no records yet to scope.
      hiddenActionScopes: { create: ['tickets'] },
    },
    {
      type: 'composite',
      id: 'support.tasks',
      actions: ['view', 'create', 'handle', 'delete'],
      actionDescriptions: describe('tasks', [
        'view',
        'create',
        'handle',
        'delete',
      ]),
      scopeOrder: ['allRecords', 'support.tasksInvolved'],
      hiddenActionScopes: { create: ['tasks'] },
    },
    {
      type: 'composite',
      id: 'support.approvals',
      actions: ['view', 'create', 'decide', 'delete'],
      actionDescriptions: describe('approvals', [
        'view',
        'create',
        'decide',
        'delete',
      ]),
      // Assigned and applied are independent: an approver need not have applied, nor an applicant decide.
      scopeOrder: [
        'allRecords',
        'support.approvalsAssigned',
        'support.approvalsApplied',
      ],
      hiddenActionScopes: { create: ['approvals'] },
    },
    {
      type: 'composite',
      id: 'support.companies',
      actions: ['view', 'create', 'edit', 'delete'],
      actionDescriptions: describe('companies', [
        'view',
        'create',
        'edit',
        'delete',
      ]),
      hiddenActionScopes: { create: ['companies'] },
    },
    {
      type: 'composite',
      id: 'support.contacts',
      actions: ['view', 'create', 'edit', 'delete'],
      actionDescriptions: describe('contacts', [
        'view',
        'create',
        'edit',
        'delete',
      ]),
      // Create keeps its Companies scope: which existing companies a contact may be added to.
      hiddenActionScopes: { create: ['contacts'] },
    },
    {
      type: 'composite',
      id: 'support.companyServices',
      actions: ['view', 'create', 'edit', 'delete'],
      actionDescriptions: describe('companyServices', [
        'view',
        'create',
        'edit',
        'delete',
      ]),
      // Create keeps its Companies and Service catalog scopes.
      hiddenActionScopes: { create: ['companyServices'] },
    },
  ],
  // By route name. The Tickets, Tasks, Approvals, Companies and Contacts pages share their composite's id, which
  // would make it their primary object; a declaration here replaces that inference, so it names it again.
  pages: {
    myTickets: {
      primary: ['support.tickets'],
      related: TICKET_PAGE_RELATED,
    },
    tickets: {
      primary: ['support.tickets'],
      related: TICKET_PAGE_RELATED,
    },
    tasks: { primary: ['support.tasks'], related: ['support.tickets'] },
    approvals: {
      primary: ['support.approvals'],
      related: ['support.tickets'],
    },
    // A company's page has tabs for its contacts, services and tickets.
    companies: {
      primary: ['support.companies'],
      related: [
        'support.contacts',
        'support.companyServices',
        'support.tickets',
      ],
    },
    // A contact's page shows its company and its tickets.
    contacts: {
      primary: ['support.contacts'],
      related: ['support.companies', 'support.tickets'],
    },
  },
};
