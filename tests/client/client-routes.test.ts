import {
  authorizationPages,
  registeredPluginRoutes,
} from '../helpers/plugin-routes.js';
import {
  resolveAppClientContributions,
  type AppClientRegisteredRoute,
  type AppClientRouteComponentLoader,
} from '@nocobase/app-client/plugins';
import { describe, expect, it } from 'vitest';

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
      // Inbox: every signed-in colleague's own (inbox design §3).
      { name: 'inbox', authorizedAs: null },
      // Changing one's own password, from the account menu: the person's own, like the inbox.
      { name: 'accountPassword', authorizedAs: null },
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
      ...skipped(['my-tickets-tasks', 'my-tickets-tasks-task']),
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
      // Insights, beside the customers: read with the Agent settings item until it has a grant of its own.
      { name: 'insights', authorizedAs: 'settings:support.agent' },
      // The catalog and the tags head System settings (their navigation order), before the template's pages.
      { name: 'formRequests', authorizedAs: 'settings:support.formRequests' },
      ...skipped(['formRequestDetail']),
      // A Channels page's settings open in a drawer over it, under the settings' own item.
      {
        name: 'formRequestsSettings',
        authorizedAs: 'settings:support.webForm',
      },
      { name: 'pendingMail', authorizedAs: 'settings:support.pendingMail' },
      ...skipped(['pendingMailDetail']),
      ...[
        'pendingMailSettings',
        'pendingMailSettingsMailboxNew',
        'pendingMailSettingsMailboxEdit',
        'pendingMailSettingsMailboxServerEdit',
      ].map((name) => ({ name, authorizedAs: 'settings:support.mailboxes' })),
      // Service → Channels: each group channel's groups, under their own item rather than each channel's, with a
      // group's company in a drawer over the page, as a company opens elsewhere.
      ...['feishu', 'slack', 'discord', 'teams'].flatMap((channel) => [
        ...[`${channel}Groups`, `${channel}GroupsBinding`].map((name) => ({
          name,
          authorizedAs: 'settings:support.imGroups',
        })),
        {
          name: `${channel}GroupsSettings`,
          authorizedAs: `settings:support.${channel}`,
        },
        ...[
          `${channel}GroupsCompany`,
          ...companyTabs(`${channel}GroupsCompany`),
          // A group member's contact in a drawer, with the contact page's own tabs.
          `${channel}GroupsContact`,
          ...contactTabs(`${channel}GroupsContact`),
        ].map((name) => ({ name, authorizedAs: null })),
      ]),
      // Agent settings, first with the agents.
      { name: 'supportAgent', authorizedAs: 'settings:support.agent' },
      // One capability's results taken apart, over the settings and read as they are.
      { name: 'agentResults', authorizedAs: null },
      { name: 'agentResultsRun', authorizedAs: null },
      // A skill and an evaluation set opened from Agent settings: the skill under the skill library's grant.
      { name: 'agentSettingsSkill', authorizedAs: 'settings:agents.skills' },
      { name: 'agentSettingsEvalSet', authorizedAs: null },
      {
        name: 'agentSettingsEvalSetSkill',
        authorizedAs: 'settings:agents.skills',
      },
      { name: 'knowledge', authorizedAs: 'knowledge' },
      { name: 'knowledgeGaps', authorizedAs: 'knowledge' },
      { name: 'knowledgeSources', authorizedAs: 'knowledge' },
      // A source is added and edited in a drawer, by those who may edit the knowledge base.
      { name: 'knowledgeSourceNew', authorizedAs: 'kb:kb.knowledge' },
      { name: 'knowledgeSourceEdit', authorizedAs: 'kb:kb.knowledge' },
      // The Agents plugin's skill library, model services and usage, placed in this group. Since Agents 2.0.0-beta.20
      // the skill library and usage check its settings items rather than page grants of their own.
      { name: 'skills', authorizedAs: 'settings:agents.skills' },
      { name: 'skills-new', authorizedAs: 'settings:agents.skills' },
      { name: 'skills-detail', authorizedAs: 'settings:agents.skills' },
      // The evaluations, listed after Skills: a set's cases, its history and one evaluation open over them and grant
      // nothing of their own; starting one takes the Agent settings' evaluate, and a skill opened in a drawer the
      // skill library's own grant.
      { name: 'agentEvals', authorizedAs: 'settings:support.agent' },
      { name: 'agentEvalRun', authorizedAs: 'settings:support.agent' },
      { name: 'agentEvalSetDrawer', authorizedAs: null },
      {
        name: 'agentEvalSetDrawerSkill',
        authorizedAs: 'settings:agents.skills',
      },
      { name: 'agentEvalSet', authorizedAs: null },
      { name: 'agentEvalSetSkill', authorizedAs: 'settings:agents.skills' },
      { name: 'agentEvalHistoryDrawer', authorizedAs: null },
      { name: 'agentEvalHistoryDrawerRun', authorizedAs: null },
      { name: 'agentEvalSetHistory', authorizedAs: null },
      { name: 'agentEvalSetHistoryRun', authorizedAs: null },
      { name: 'agentEvalSkill', authorizedAs: 'settings:agents.skills' },
      { name: 'agentEvalDrawer', authorizedAs: null },
      { name: 'agentEval', authorizedAs: null },
      { name: 'models', authorizedAs: 'settings:agents.services' },
      { name: 'usage', authorizedAs: 'settings:agents.prices' },
      { name: 'agentRuns', authorizedAs: 'settings:support.agent' },
      { name: 'replyReviews', authorizedAs: 'settings:support.agent' },
      // System settings: its home lists what the viewer may open and grants nothing; the Business category first.
      { name: 'settingsHome', authorizedAs: null },
      // Services are created and edited in place, so the catalog has no child routes.
      { name: 'serviceCatalog', authorizedAs: 'settings:support.services' },
      // A new tag is created in a dialog; tags are edited in place.
      ...['ticketTags', 'ticketTagsNew'].map((name) => ({
        name,
        authorizedAs: 'settings:support.tags',
      })),
      // Assignment rules (preset workflows design §5): read opens it, update the editor pages.
      ...['assignmentRules', 'assignmentRulesNew', 'assignmentRulesEdit'].map(
        (name) => ({ name, authorizedAs: 'settings:support.assignmentRules' }),
      ),
      // Settings → Connections: the overview shows what each connection's own grant allows, and asks for none itself.
      { name: 'supportConnectionsOverview', authorizedAs: null },
      { name: 'supportFeishu', authorizedAs: 'settings:support.feishu' },
      { name: 'supportSlack', authorizedAs: 'settings:support.slack' },
      ...['supportWhatsapp', 'supportWhatsappGroupBinding'].map((name) => ({
        name,
        authorizedAs: 'settings:support.whatsapp',
      })),
      ...[
        'supportWhatsappCompany',
        ...companyTabs('supportWhatsappCompany'),
        'supportWhatsappContact',
        ...contactTabs('supportWhatsappContact'),
      ].map((name) => ({ name, authorizedAs: null })),
      { name: 'supportDiscord', authorizedAs: 'settings:support.discord' },
      { name: 'supportTeams', authorizedAs: 'settings:support.teams' },
      ...['supportWechat', 'supportWechatGroupBinding'].map((name) => ({
        name,
        authorizedAs: 'settings:support.wechat',
      })),
      ...[
        'supportWechatCompany',
        ...companyTabs('supportWechatCompany'),
        'supportWechatContact',
        ...contactTabs('supportWechatContact'),
      ].map((name) => ({ name, authorizedAs: null })),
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
      // Connections → the systems tasks follow, GitHub being also what the agents read: each under its own grant.
      { name: 'supportGithub', authorizedAs: 'settings:support.github' },
      { name: 'supportLinear', authorizedAs: 'settings:support.linear' },
      { name: 'supportJira', authorizedAs: 'settings:support.jira' },
      { name: 'supportStudio', authorizedAs: 'settings:support.studio' },
      // The two overviews Connections replaced: each only leads to it.
      { name: 'supportChannelsOverview', authorizedAs: null },
      { name: 'supportIntegrationsOverview', authorizedAs: null },
      // Settings → Attachments (attachments design §3.9): the upload policy and every file's metadata.
      ...['attachmentSettings', 'attachmentFiles'].map((name) => ({
        name,
        authorizedAs: 'settings:support.attachments',
      })),
      // The built-in categories follow in their order: Accounts and permissions, from the Users and authorization
      // plugins; Automation, this application's workflow management; Messages, Notifications' three tabs; AI, the old
      // address of Agent settings, which redirects to it and leaves the check to it; and System. The help center has
      // no settings page: its switch is on the knowledge base.
      ...systemSettingsAuthorizations,
      ...[
        'workflows',
        'workflowDefinitions',
        'workflowDefinition',
        'workflowExecutions',
        'workflowExecution',
        'workflowExecutionLegacy',
      ].map((name) => ({ name, authorizedAs: 'settings:support.workflows' })),
      // My notifications: every signed-in colleague's own (inbox design §8).
      { name: 'accountNotifications', authorizedAs: null },
      // Reminder rules, edited on the page itself: the workflow settings item, as the server checks.
      {
        name: 'notificationReminders',
        authorizedAs: 'settings:support.workflows',
      },
      // The page grant the notification logs' own API checks (inbox design §10).
      { name: 'notificationLogs', authorizedAs: 'notification.logs' },
      { name: 'supportAgentLegacy', authorizedAs: null },
      // Settings → Demo data: import and remove the demo dataset.
      { name: 'demoData', authorizedAs: 'settings:support.demoData' },
      // The page grant the scheduler's own API checks (inbox design §9.1).
      { name: 'scheduledTasks', authorizedAs: 'scheduler.schedules' },
      { name: 'scheduledTask', authorizedAs: 'scheduler.schedules' },
      // The template's Database Explorer, last in the System category.
      { name: 'databaseExplorer', authorizedAs: 'database-explorer' },
      // Personal settings belong to whoever is signed in, so they stay out of page authorization.
      { name: 'personalSettingsHome', authorizedAs: null },
      { name: 'personalAppearance', authorizedAs: null },
    ]);
  });

  it('registers Users, Roles and permissions beside the application settings, in their categories', async () => {
    // Users, roles and default access come from their plugins now; the application's own settings keep their URLs.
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
        '/settings/database-explorer',
      ]),
    );
    // The template's own notification template pages left with the Notification plugin's.
    expect(pagePaths(resolveRoutes().routes)).not.toContain(
      '/settings/notifications/templates',
    );
    const built = resolveAppClientContributions([
      registeredPluginRoutes('@nocobase/app-plugin-users'),
      authorizationPages(),
    ]);
    expect(pageAuthorizations(built.routes)).toEqual(
      systemSettingsAuthorizations,
    );
    for (const loader of componentLoadersIn(built.routes))
      await expect(loader()).resolves.toMatchObject({
        default: expect.any(Function),
      });
  });

  it('keeps 收件箱 out of the sidebar and gives System settings’ 通知 its three tabs', () => {
    // The inbox opens from the header's button beside the account menu, which carries its unread count; the personal
    // notification choices are the first tab of System settings' Notifications, which the inbox also links to.
    const [own, , settings] = applicationRoutes;
    const names = own.routes.map((route) => route.name);
    expect(names.slice(0, 2)).toEqual(['home', 'inbox']);
    const inbox = own.routes.find((route) => route.name === 'inbox');
    expect(inbox).not.toHaveProperty('navigation');
    expect(inbox).toHaveProperty('breadcrumb.title', 'navigation.inbox');
    const notifications = settings.routes.find(
      (route) => route.name === 'supportNotifications',
    );
    // In the built-in Messages category, one module whose pages are its tabs.
    expect(notifications).toMatchObject({
      parent: 'messages',
      kind: 'module',
      navigation: { title: 'navigation.notifications' },
    });
    // My notifications and the logs keep their addresses, and the logs their page grant; the reminder rules stand
    // between them behind the workflow settings item.
    expect(
      notifications?.children?.map((route) => [
        route.name,
        route.path,
        route.authz,
      ]),
    ).toEqual([
      ['accountNotifications', '/notification-preferences', 'skip'],
      [
        'notificationReminders',
        '/reminders',
        {
          resource: { type: 'settings', id: 'support.workflows' },
          action: 'read',
        },
      ],
      [
        'notificationLogs',
        '/notification-logs',
        {
          resource: { type: 'page', id: 'notification.logs' },
          action: 'access',
        },
      ],
    ]);
  });
});

/** Accounts and permissions: the Users and authorization plugins' System settings pages, in depth-first order. */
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
  // Each kind of data rule opens at its own address, guarded by its own read permission.
  {
    name: 'settingsSharingRules',
    authorizedAs: 'settings:authorization.sharing-rules',
  },
  {
    name: 'settingsRestrictionRules',
    authorizedAs: 'settings:authorization.restriction-rules',
  },
  // Reading anyone's permissions is for an unrestricted role only.
  { name: 'settingsPermissionCheck', authorizedAs: 'unrestricted' },
];

/** This application's own contribution, registered the way the client runtime registers it. */
function resolveRoutes() {
  return resolveAppClientContributions([
    {
      packageName: '@nocobase/app-template-default',
      routes: applicationRoutes,
      source: 'application',
    },
    registeredPluginRoutes('@nocobase/app-plugin-users'),
    authorizationPages(),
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
    `${owner}-ticket-agent-run`,
    `${owner}-ticket-agent-execution`,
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
    `${owner}-approval-change-ticket`,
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
