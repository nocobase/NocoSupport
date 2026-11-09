import {
  resolveAppClientContributions,
  type AppClientRegisteredRoute,
  type AppClientRouteComponentLoader,
} from '@nocobase/app-client/plugins';
import { describe, expect, it } from 'vitest';

import systemSettingsRoutes from '../../client/pages/settings/routes.js';
import applicationRoutes from '../../client/routes.ts';

/** The company page's tabs and their overlays, under the page and under the contacts list's company drawer. */
// A contact's tabs, as `contactTabRoutes` names them; the contact page's also open the contact's company in a drawer.
const contactTabs = (owner: string, companyDrawer = false): string[] => [
  `${owner}-tickets`,
  `${owner}-tickets-new`,
  ...ticketPage(`${owner}-tickets`),
  ...(companyDrawer
    ? [`${owner}-tickets-company`, ...companyTabs(`${owner}-tickets-company`)]
    : []),
  `${owner}-tasks`,
  ...taskPage(`${owner}-tasks`),
  ...(companyDrawer
    ? [`${owner}-tasks-company`, ...companyTabs(`${owner}-tasks-company`)]
    : []),
];

const companyTabs = (owner: string): string[] => [
  `${owner}-contacts`,
  `${owner}-contacts-new`,
  `${owner}-contacts-detail`,
  ...contactTabs(`${owner}-contacts-detail`),
  `${owner}-services`,
  `${owner}-services-new`,
  `${owner}-services-edit`,
  `${owner}-tickets`,
  `${owner}-tickets-new`,
  ...ticketPage(`${owner}-tickets`),
  `${owner}-tasks`,
  ...taskPage(`${owner}-tasks`),
  // A company's own files (attachments design §3.8): whoever sees the company.
  `${owner}-attachments`,
];

describe('app client routes', () => {
  it('keeps the landing page and the authentication pages', () => {
    // The authentication plugin and this application have to agree on these paths: it sends an unknown visitor to
    // /login, sends a signed-in user who opens a guest page back to /, and mails a reset link to /reset-password,
    // while the sign-in form links to /register and /forgot-password. Only their presence is asserted, so a page the
    // application adds is not a defect. Whether these four are guest pages is not checked here either: app-client
    // refuses any route that claims one of those paths without `auth: 'guest'`.
    expect(pagePaths(resolveRoutes().routes)).toEqual(
      expect.arrayContaining([
        '/',
        '/login',
        '/register',
        '/forgot-password',
        '/reset-password',
        // The page `deviceAuthorization()`'s verificationUri names, where a CLI's sign-in is approved.
        '/device',
      ]),
    );
  });

  it('loads every page component', async () => {
    const resolved = resolveRoutes();
    const loaders = componentLoadersIn(resolved.routes);
    // The tree above is filtered by loader, so an empty list would make the loop below pass without loading
    // anything at all.
    expect(loaders).not.toHaveLength(0);

    for (const componentLoader of loaders) {
      // The registered loader is already the wrapped one, so awaiting it holds every page to the contract that its
      // module default-exports a component. A page that moved or lost its default export fails here.
      await expect(componentLoader()).resolves.toMatchObject({
        default: expect.any(Function),
      });
    }
  });

  it('pins the page authorization of every signed-in page', () => {
    // A stored page grant records the page's `authz` resource id (`authorizedAs`), not its route `name`: changing an
    // id is a data change that has to migrate the grants that reference it, not a refactor — so changing this list
    // deliberately is the point. A new page that requires sign-in adds an entry here, because a page that checks
    // access is a new grant somebody has to be given.
    const resolved = resolveRoutes();

    // The landing page and the inbox opted out of page authorization, so they are reachable by every signed-in user.
    // The customers pages check their page grants; their overlays and tabs add no grant of their own (`skip`),
    // and the service catalog checks its settings item.
    // The ticket pages check theirs the same way; a ticket's page and its dialogs sit under every view that opens a
    // ticket, each under that view's grant, and so do a task's: one level of nesting between the two (tasks design
    // §3.1). The tags, ticket statuses and workflow settings check their items.
    const skipped = (names: readonly string[]) =>
      names.map((name) => ({ name, authorizedAs: null }));
    expect(pageAuthorizations(resolved.routes)).toEqual([
      { name: 'home', authorizedAs: null },
      // Inbox and Notification settings: every signed-in colleague's own (inbox design §3, §8).
      { name: 'inbox', authorizedAs: null },
      { name: 'accountNotifications', authorizedAs: null },
      // The customer portal: no page grants (customers hold none); the server authorizes by the contact link.
      ...skipped([
        'portal',
        'portal-tickets',
        'portal-tickets-view',
        'portal-tickets-view-new',
        'portal-ticket',
        'portal-ticket-new',
        'portal-account',
      ]),
      { name: 'myTickets', authorizedAs: 'support.myTickets' },
      ...skipped(['my-tickets-new']),
      ...skipped(ticketPage('my-tickets', false, true)),
      ...skipped(['my-tickets-tasks', ...taskPage('my-tickets-tasks')]),
      { name: 'tickets', authorizedAs: 'support.tickets' },
      ...skipped([
        'tickets-view',
        'tickets-view-new',
        ...ticketPage('tickets-view', false, true),
      ]),
      { name: 'tasks', authorizedAs: 'support.tasks' },
      ...skipped(['tasks-view', 'tasks-view-new', ...taskPage('tasks-view')]),
      // The approvals pages: an approval's page and the ticket's page open over each other, one level deep.
      { name: 'approvals', authorizedAs: 'support.approvals' },
      ...skipped([
        'approvals-view',
        'approvals-view-new',
        ...approvalPage('approvals-view'),
      ]),
      { name: 'companies', authorizedAs: 'support.companies' },
      ...[
        'company-new',
        'company-detail',
        ...companyTabs('company-detail'),
      ].map((name) => ({ name, authorizedAs: null })),
      { name: 'contacts', authorizedAs: 'support.contacts' },
      ...[
        'contact-new',
        // A contact's company in a drawer: the company page's own tabs and overlays.
        'contact-company',
        ...companyTabs('contact-company'),
        'contact-detail',
        ...contactTabs('contact-detail', true),
      ].map((name) => ({ name, authorizedAs: null })),
      // The catalog and the tags head System settings (their navigation order), before the template's pages.
      { name: 'formRequests', authorizedAs: 'settings:support.formRequests' },
      ...skipped(['formRequestDetail']),
      { name: 'pendingMail', authorizedAs: 'settings:support.pendingMail' },
      ...skipped(['pendingMailDetail']),
      { name: 'knowledge', authorizedAs: 'knowledge' },
      { name: 'knowledgeGaps', authorizedAs: 'knowledge' },
      { name: 'knowledgeSources', authorizedAs: 'knowledge' },
      // A source is added and edited in a drawer, by those who may edit the knowledge base.
      { name: 'knowledgeSourceNew', authorizedAs: 'kb:kb.knowledge' },
      { name: 'knowledgeSourceEdit', authorizedAs: 'kb:kb.knowledge' },
      // The Agents plugin's skill library, placed in this group.
      { name: 'skills', authorizedAs: 'skills' },
      { name: 'skills-new', authorizedAs: 'skills' },
      { name: 'skills-detail', authorizedAs: 'skills' },
      { name: 'agentRuns', authorizedAs: 'settings:support.agent' },
      { name: 'replyReviews', authorizedAs: 'settings:support.agent' },
      { name: 'agentInsights', authorizedAs: 'settings:support.agent' },
      // Services are created and edited in place, so the catalog has no child routes.
      { name: 'serviceCatalog', authorizedAs: 'settings:support.services' },
      // A new tag is created in a dialog; tags are edited in place.
      ...['ticketTags', 'ticketTagsNew'].map((name) => ({
        name,
        authorizedAs: 'settings:support.tags',
      })),
      ...systemSettingsAuthorizations,
      // Assignment rules (preset workflows design §5): read opens it, update the editor pages.
      ...['assignmentRules', 'assignmentRulesNew', 'assignmentRulesEdit'].map(
        (name) => ({ name, authorizedAs: 'settings:support.assignmentRules' }),
      ),
      ...[
        'workflows',
        'workflowDefinitions',
        'workflowDefinition',
        'workflowExecutions',
        'workflowExecution',
        'workflowExecutionLegacy',
      ].map((name) => ({ name, authorizedAs: 'settings:support.workflows' })),
      // Settings → Attachments (attachments design §3.9): the upload policy and every file's metadata.
      ...['attachmentSettings', 'attachmentFiles'].map((name) => ({
        name,
        authorizedAs: 'settings:support.attachments',
      })),
      // Settings → Channels: the overview shows what each channel's own grant allows, and asks for none itself.
      { name: 'supportChannelsOverview', authorizedAs: null },
      ...['supportFeishu', 'supportFeishuGroupBinding'].map((name) => ({
        name,
        authorizedAs: 'settings:support.feishu',
      })),
      ...['supportSlack', 'supportSlackGroupBinding'].map((name) => ({
        name,
        authorizedAs: 'settings:support.slack',
      })),
      ...['supportWhatsapp', 'supportWhatsappGroupBinding'].map((name) => ({
        name,
        authorizedAs: 'settings:support.whatsapp',
      })),
      ...['supportDiscord', 'supportDiscordGroupBinding'].map((name) => ({
        name,
        authorizedAs: 'settings:support.discord',
      })),
      ...['supportTeams', 'supportTeamsGroupBinding'].map((name) => ({
        name,
        authorizedAs: 'settings:support.teams',
      })),
      ...['supportWechat', 'supportWechatGroupBinding'].map((name) => ({
        name,
        authorizedAs: 'settings:support.wechat',
      })),
      { name: 'supportWebForm', authorizedAs: 'settings:support.webForm' },
      ...[
        'supportApiClients',
        'supportApiClientNew',
        'supportApiClientWebhook',
      ].map((name) => ({ name, authorizedAs: 'settings:support.apiClients' })),
      ...[
        'supportMailboxes',
        'supportMailboxNew',
        'supportMailboxEdit',
        'supportMailboxServerEdit',
      ].map((name) => ({ name, authorizedAs: 'settings:support.mailboxes' })),
      // Settings → Integrations: the overview shows what each integration's own grant allows, and asks for none itself.
      { name: 'supportIntegrationsOverview', authorizedAs: null },
      // Integrations → GitHub: the connection tasks follow their issues through.
      { name: 'supportGithub', authorizedAs: 'settings:support.github' },
      // Settings → Demo data: import and remove the demo dataset.
      { name: 'supportAgent', authorizedAs: 'settings:support.agent' },
      {
        name: 'supportHelpCenter',
        authorizedAs: 'settings:support.helpCenter',
      },
      { name: 'models', authorizedAs: 'settings:agents.services' },
      { name: 'demoData', authorizedAs: 'settings:support.demoData' },
      // The page grants the scheduler's and the notification logs' own APIs check (inbox design §9.1, §10).
      { name: 'scheduledTasks', authorizedAs: 'scheduler.schedules' },
      { name: 'scheduledTask', authorizedAs: 'scheduler.schedules' },
      { name: 'notificationLogs', authorizedAs: 'notification.logs' },
      // Edit reminder settings over the Notifications page; saving checks the workflow settings item.
      { name: 'reminderSettings', authorizedAs: 'notification.logs' },
    ]);
  });

  it('registers the prepared system settings once, now that the application has business capabilities', async () => {
    // The bare template kept /settings out until a business capability needed administering; this application has
    // the customers feature, so client/routes.ts registers the prepared contribution, exactly once.
    expect(
      applicationRoutes.filter((routes) => routes === systemSettingsRoutes),
    ).toHaveLength(1);
    expect(pagePaths(resolveRoutes().routes)).toEqual(
      expect.arrayContaining([
        '/settings/users',
        '/settings/roles',
        '/settings/default-access',
        '/settings/services',
        '/settings/tags',
        '/settings/assignment-rules',
        '/settings/workflows',
        '/settings/attachments',
        '/settings/attachments/files',
        '/settings/scheduled-tasks',
        '/settings/notification-logs',
      ]),
    );
    const built = resolveAppClientContributions([
      {
        packageName: '@nocobase/app-template-default',
        routes: [systemSettingsRoutes],
        source: 'application',
      },
    ]);
    expect(pageAuthorizations(built.routes)).toEqual(
      systemSettingsAuthorizations,
    );
    for (const loader of componentLoadersIn(built.routes))
      await expect(loader()).resolves.toMatchObject({
        default: expect.any(Function),
      });
  });

  it('puts 收件箱 right after Home in the navigation', () => {
    // The sidebar entry carries the count of waiting decisions (inbox design §3); Notification settings has no menu entry, it is
    // opened from the account menu.
    const names = applicationRoutes[0].routes.map((route) => route.name);
    expect(names.slice(0, 3)).toEqual([
      'home',
      'inbox',
      'accountNotifications',
    ]);
    expect(
      applicationRoutes[0].routes.find((route) => route.name === 'inbox'),
    ).toHaveProperty('navigation.title', 'navigation.inbox');
    expect(
      applicationRoutes[0].routes.find(
        (route) => route.name === 'accountNotifications',
      ),
    ).not.toHaveProperty('navigation');
  });
});

/** The pages of the template's prepared System settings contribution, in depth-first order. */
const systemSettingsAuthorizations = [
  { name: 'settingsUsers', authorizedAs: 'user:*' },
  { name: 'settingsUserCreate', authorizedAs: 'user:*' },
  { name: 'settingsUser', authorizedAs: 'user:*' },
  { name: 'settingsUserEdit', authorizedAs: 'user:*' },
  {
    name: 'settingsRoles',
    authorizedAs: 'settings:authorization.permission-sets',
  },
  {
    name: 'settingsRoleCreate',
    authorizedAs: 'settings:authorization.permission-sets',
  },
  {
    name: 'settingsRoleEdit',
    authorizedAs: 'settings:authorization.permission-sets',
  },
  ...[
    'settingsDefaultAccess',
    'settingsDefaultAccessCreate',
    'settingsDefaultAccessEdit',
  ].map((name) => ({
    name,
    authorizedAs: 'settings:authorization.default-access',
  })),
];

/** This application's own contribution, registered the way the client runtime registers it. */
function resolveRoutes() {
  return resolveAppClientContributions([
    {
      packageName: '@nocobase/app-template-default',
      routes: applicationRoutes,
      source: 'application',
    },
  ]);
}

/**
 * The paths of the pages a route tree registers. A menu group names no component, so it carries no path of its own
 * and inherits its parent's — filtering on `componentLoader` is what keeps that inherited path out of the list.
 */
function pagePaths(routes: readonly AppClientRegisteredRoute[]): string[] {
  return routes.flatMap((route) => [
    ...(route.componentLoader ? [route.path] : []),
    ...pagePaths(route.children ?? []),
  ]);
}

/** Every page loader in a tree, at any depth. */
function componentLoadersIn(
  routes: readonly AppClientRegisteredRoute[],
): AppClientRouteComponentLoader[] {
  return routes.flatMap((route) => [
    ...(route.componentLoader ? [route.componentLoader] : []),
    ...componentLoadersIn(route.children ?? []),
  ]);
}

/** Page authorization comes directly from the registered tree. */
function pageAuthorizations(
  routes: readonly AppClientRegisteredRoute[],
): { name: string; authorizedAs: string | null }[] {
  return routes.flatMap((route) => [
    ...(route.componentLoader && route.auth === 'required'
      ? [
          {
            name: route.name,
            authorizedAs:
              route.authz === 'skip'
                ? null
                : route.authz === 'unrestricted'
                  ? 'unrestricted'
                  : route.authz.resource.type === 'page'
                    ? route.authz.resource.id
                    : `${route.authz.resource.type}:${route.authz.resource.id}`,
          },
        ]
      : []),
    ...pageAuthorizations(route.children ?? []),
  ]);
}

/** A ticket's page and what opens over it, as `ticketPageRoutes` names them; a nested one opens no task page. */
function ticketPage(
  owner: string,
  nested = false,
  customerDrawers = false,
): string[] {
  return [
    `${owner}-ticket`,
    ...(customerDrawers
      ? [
          `${owner}-ticket-company`,
          ...companyTabs(`${owner}-ticket-company`),
          `${owner}-ticket-contact`,
          ...contactTabs(`${owner}-ticket-contact`),
          `${owner}-ticket-new-ticket`,
        ]
      : []),
    `${owner}-ticket-merge`,
    `${owner}-ticket-edit`,
    `${owner}-ticket-new-task`,
    `${owner}-ticket-link-task`,
    `${owner}-ticket-new-approval`,
    ...(nested
      ? []
      : [
          ...taskPage(`${owner}-ticket`, true),
          ...approvalPage(`${owner}-ticket`, true),
        ]),
  ];
}

/** An approval's page and what opens over it, as `approvalPageRoutes` names them; a nested one opens no ticket page. */
function approvalPage(owner: string, nested = false): string[] {
  return [
    `${owner}-approval`,
    `${owner}-approval-edit`,
    `${owner}-approval-copy`,
    ...(nested ? [] : ticketPage(`${owner}-approval`, true)),
  ];
}

/** A task's page and what opens over it, as `taskPageRoutes` names them; a nested one opens no ticket page. */
function taskPage(owner: string, nested = false): string[] {
  return [
    `${owner}-task`,
    `${owner}-task-edit`,
    `${owner}-task-link-ticket`,
    ...(nested ? [] : ticketPage(`${owner}-task`, true)),
  ];
}
