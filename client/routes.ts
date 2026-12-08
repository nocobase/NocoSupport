import {
  BookOpenText,
  Bot,
  Building2,
  CircleHelp,
  ClipboardList,
  Contact,
  DatabaseZap,
  Globe,
  KeyRound,
  FileText,
  Mail,
  MessageCircle,
  MessagesSquare,
  Megaphone,
  Shuffle,
  Github,
  Slack,
  SquareCheckBig,
  Stamp,
  Tags,
  Ticket,
  TrendingUp,
  FlaskConical,
  UserRoundCheck,
  Waypoints,
  Workflow,
} from 'lucide-react';
import { skillsRoute } from '@nocobase/app-plugin-agents/client/routes';
import databaseExplorerRoutes from './pages/settings/database-explorer/routes.js';
import settingsShellRoutes from './pages/settings/shell-routes.js';
import {
  defineAppRoutes,
  defineSettingsCategories,
  defineSystemSettingsRoutes,
  SYSTEM_SETTINGS_CATEGORIES,
  type AppClientRouteContribution,
  type AppClientRouteDefinition,
  type AppClientRoutePageDefinition,
} from '@nocobase/app-client/plugins';

import type { ReactElement } from 'react';

import personalSettingsRoutes from './pages/me/routes.js';
import {
  JiraMark,
  NocoStudioMark,
  LinearMark,
} from './pages/support/integrations/marks.js';
import {
  DiscordGroupsMark,
  FeishuGroupsMark,
  SlackGroupsMark,
  TeamsGroupsMark,
} from './pages/support/channel-groups/marks.js';

/**
 * One group channel's groups under Service > Channels: the page, a group's binding, and its company's and default
 * contact's drawers over it.
 */
function channelGroupsRoute(
  provider: 'feishu' | 'slack' | 'discord' | 'teams',
  icon: NonNullable<AppClientRouteDefinition['navigation']>['icon'],
  componentLoader: () => Promise<{ default: () => ReactElement }>,
  settingsLoader: () => Promise<{ default: () => ReactElement }>,
): AppClientRouteDefinition {
  const name = `${provider}Groups`;
  return {
    parent: 'support',
    name,
    path: `/channel-groups/${provider}`,
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.imGroups' },
      action: 'read',
    },
    navigation: { title: `navigation.${name}`, icon },
    componentLoader,
    children: [
      {
        name: `${name}Binding`,
        path: 'groups/:groupId/binding',
        authz: {
          resource: { type: 'settings', id: 'support.imGroups' },
          action: 'update',
        },
        breadcrumb: { title: 'imChannel.bind' },
        componentLoader: () =>
          import('./pages/support/channel-groups/binding.js'),
      },
      // The channel's settings in a drawer over the page, as its settings page shows them.
      {
        name: `${name}Settings`,
        path: 'settings',
        authz: {
          resource: { type: 'settings', id: `support.${provider}` },
          action: 'read',
        },
        componentLoader: settingsLoader,
      },
      // A group's company in a drawer over the page, showing what its page shows.
      {
        name: `${name}Company`,
        path: 'companies/:companyId',
        authz: 'skip',
        componentLoader: () =>
          import('./pages/support/contacts/company-drawer.js'),
        children: companyTabRoutes(`${name}Company`),
      },
      // A group's default contact in a drawer over the page, as its company opens.
      {
        name: `${name}Contact`,
        path: 'contacts/:contactId',
        authz: 'skip',
        componentLoader: () =>
          import('./pages/support/contacts/contact-drawer.js'),
        children: contactTabRoutes(`${name}Contact`),
      },
    ],
  };
}

/** A route the page builders below return: a page with its children, checked by the page above it. */
type PageRoute = AppClientRoutePageDefinition & {
  readonly name: string;
  readonly path: string;
  readonly children: AppClientRouteDefinition[];
};

/**
 * A ticket's page and what opens over it, under every view that opens a ticket (design §3.1, I9): the edit dialog,
 * the task dialogs and, unless `nested`, a linked task's page (tasks design §3.1: one level of nesting between task
 * and ticket pages, so the routes do not recurse). The same modules, each route named after its owner so names
 * stay unique. The children inherit the parent's page check.
 */
function ticketPageRoutes(
  owner: string,
  nested = false,
  customerDrawers = false,
): PageRoute {
  return {
    name: `${owner}-ticket`,
    path: ':ticketId',
    authz: 'skip',
    componentLoader: customerDrawers
      ? () => import('./pages/support/tickets/detail/customer-drawers.js')
      : () => import('./pages/support/tickets/detail/index.js'),
    children: [
      // The ticket's company and contact in drawers over it, showing what their pages show. Only a ticket opened from
      // a ticket list has them: under a company's or a contact's page that record is already behind the ticket, and
      // the routes would nest company, ticket and contact pages without end.
      ...(customerDrawers
        ? [
            {
              name: `${owner}-ticket-company`,
              path: 'companies/:companyId',
              authz: 'skip' as const,
              componentLoader: () =>
                import('./pages/support/contacts/company-drawer.js'),
              children: companyTabRoutes(`${owner}-ticket-company`),
            },
            {
              name: `${owner}-ticket-contact`,
              path: 'contacts/:contactId',
              authz: 'skip' as const,
              componentLoader: () =>
                import('./pages/support/contacts/contact-drawer.js'),
              children: contactTabRoutes(`${owner}-ticket-contact`),
            },
            {
              // New ticket over the ticket, which stays in place behind it; beside no ticket it opens over the list.
              name: `${owner}-ticket-new-ticket`,
              path: 'new-ticket',
              authz: 'skip' as const,
              componentLoader: () => import('./pages/support/tickets/new.js'),
            },
          ]
        : []),
      {
        name: `${owner}-ticket-merge`,
        path: 'merge',
        authz: 'skip',
        componentLoader: () => import('./pages/support/mail/merge.js'),
        children: [],
      },
      {
        // How an agent's output on the ticket came about, in a drawer over it: a queued run, or an assistant answer.
        name: `${owner}-ticket-agent-run`,
        path: 'agent-runs/:runId',
        authz: 'skip',
        componentLoader: () =>
          import('./pages/support/tickets/detail/agent-process.js'),
        children: [],
      },
      {
        name: `${owner}-ticket-agent-execution`,
        path: 'agent-executions/:executionId',
        authz: 'skip',
        componentLoader: () =>
          import('./pages/support/tickets/detail/agent-process.js'),
        children: [],
      },
      {
        name: `${owner}-ticket-edit`,
        path: 'edit',
        authz: 'skip',
        componentLoader: () => import('./pages/support/tickets/edit.js'),
        children: [],
      },
      {
        name: `${owner}-ticket-new-task`,
        path: 'new-task',
        authz: 'skip',
        componentLoader: () => import('./pages/support/tasks/new.js'),
        children: [],
      },
      {
        name: `${owner}-ticket-link-task`,
        path: 'link-task',
        authz: 'skip',
        componentLoader: () => import('./pages/support/tasks/link-task.js'),
        children: [],
      },
      {
        // New approval over the ticket, the ticket fixed (approvals design §3.8).
        name: `${owner}-ticket-new-approval`,
        path: 'new-approval',
        authz: 'skip',
        componentLoader: () => import('./pages/support/approvals/new.js'),
        children: [],
      },
      ...(nested
        ? []
        : [
            {
              ...taskPageRoutes(`${owner}-ticket`, true),
              path: 'tasks/:taskId',
            },
            {
              ...approvalPageRoutes(`${owner}-ticket`, true),
              path: 'approvals/:approvalId',
            },
          ]),
    ],
  };
}

/**
 * An approval's page, its edit dialog and, unless `nested`, its ticket's page, under every view that opens
 * an approval (approvals design §3.1: one level of nesting between approval and ticket pages, as tasks).
 */
function approvalPageRoutes(owner: string, nested = false): PageRoute {
  return {
    name: `${owner}-approval`,
    path: ':approvalId',
    authz: 'skip',
    componentLoader: () => import('./pages/support/approvals/detail/index.js'),
    children: [
      {
        name: `${owner}-approval-edit`,
        path: 'edit',
        authz: 'skip',
        componentLoader: () => import('./pages/support/approvals/edit.js'),
        children: [],
      },
      {
        // A draft moved to another ticket, as a task's tickets are linked: a dialog of its own.
        name: `${owner}-approval-change-ticket`,
        path: 'change-ticket',
        authz: 'skip',
        componentLoader: () =>
          import('./pages/support/approvals/change-ticket.js'),
        children: [],
      },
      ...(nested
        ? []
        : [
            {
              ...ticketPageRoutes(`${owner}-approval`, true),
              path: 'tickets/:ticketId',
            },
          ]),
    ],
  };
}

/**
 * A task's page, its edit and link dialogs and, unless `nested`, a linked ticket's page, under every view that
 * opens a task (tasks design §3.1).
 */
function taskPageRoutes(owner: string, nested = false): PageRoute {
  return {
    name: `${owner}-task`,
    path: ':taskId',
    authz: 'skip',
    componentLoader: () => import('./pages/support/tasks/detail/index.js'),
    children: [
      {
        name: `${owner}-task-edit`,
        path: 'edit',
        authz: 'skip',
        componentLoader: () => import('./pages/support/tasks/edit.js'),
        children: [],
      },
      {
        name: `${owner}-task-link-ticket`,
        path: 'link-ticket',
        authz: 'skip',
        componentLoader: () => import('./pages/support/tasks/link-ticket.js'),
        children: [],
      },
      ...(nested
        ? []
        : [
            {
              ...ticketPageRoutes(`${owner}-task`, true),
              path: 'tickets/:ticketId',
            },
          ]),
    ],
  };
}

/**
 * A skill a capability follows or an eval set evaluates, in a drawer over Agent settings, the Evaluations page, a set's
 * drawer or a set's page, as the skill library shows it. It stands behind the skill library's own page grant, as that
 * page does.
 */
function skillDrawer(name: string): AppClientRoutePageDefinition {
  return {
    name,
    path: 'skills/:skillId',
    authz: skillsRoute.authz,
    componentLoader: () => import('./pages/support/agent/skill-drawer.js'),
  };
}

/**
 * A contact's page's tabs and the overlays each opens, named after `owner`: mounted under the contact page of the
 * contacts list (`contact-detail`) and under the contact drawer of a company's Contacts tab, which shows exactly what
 * the page shows. It is the company page's Tickets tab, which lists the contact's own when the page gives it the
 * contact (`RecordTabsContext`). No Tasks tab: a task belongs to tickets, not to a contact (2026-11-30).
 */
function contactTabRoutes(
  owner: string,
  companyDrawer = false,
): AppClientRouteDefinition[] {
  // …/<tab>/companies/:companyId: the contact's company in a drawer over the tab, with the company page's tabs. Only
  // the contact page has it: under a company's own Contacts tab the company is the page behind the drawer, and
  // mounting it there would nest company and contact drawers without end.
  const company = (tab: string): AppClientRouteDefinition[] =>
    companyDrawer
      ? [
          {
            name: `${owner}-${tab}-company`,
            path: 'companies/:companyId',
            authz: 'skip',
            componentLoader: () =>
              import('./pages/support/contacts/company-drawer.js'),
            children: companyTabRoutes(`${owner}-${tab}-company`),
          },
        ]
      : [];
  return [
    {
      name: `${owner}-tickets`,
      path: 'tickets',
      authz: 'skip',
      componentLoader: () =>
        import('./pages/support/companies/detail/tickets.js'),
      children: [
        {
          name: `${owner}-tickets-new`,
          path: 'new',
          authz: 'skip',
          componentLoader: () => import('./pages/support/tickets/new.js'),
        },
        ticketPageRoutes(`${owner}-tickets`),
        ...company('tickets'),
      ],
    },
  ];
}

/**
 * The company page's tabs and the overlays each opens, named after `owner`: mounted under the company page
 * (`company-detail`, whose names stored page grants rely on) and under the company drawer of the contacts list
 * (`contact-company`), which shows exactly what the page shows.
 */
function companyTabRoutes(owner: string): AppClientRouteDefinition[] {
  return [
    {
      name: `${owner}-contacts`,
      path: 'contacts',
      authz: 'skip',
      componentLoader: () =>
        import('./pages/support/companies/detail/contacts.js'),
      children: [
        {
          // …/contacts/new: the new-contact dialog, over the tab; opened from the header too.
          name: `${owner}-contacts-new`,
          path: 'new',
          authz: 'skip',
          componentLoader: () => import('./pages/support/contacts/new.js'),
        },
        {
          // …/contacts/:contactId: the contact's drawer, over the tab, showing what the contact's page shows.
          name: `${owner}-contacts-detail`,
          path: ':contactId',
          authz: 'skip',
          componentLoader: () =>
            import('./pages/support/contacts/contact-drawer.js'),
          children: contactTabRoutes(`${owner}-contacts-detail`),
        },
      ],
    },
    {
      name: `${owner}-services`,
      path: 'services',
      authz: 'skip',
      componentLoader: () =>
        import('./pages/support/companies/detail/services.js'),
      children: [
        {
          // …/services/new: the add-service dialog, over the tab; opened from the header too.
          name: `${owner}-services-new`,
          path: 'new',
          authz: 'skip',
          componentLoader: () =>
            import('./pages/support/company-services/new.js'),
        },
        {
          // …/services/:companyServiceId/edit: the edit dialog a row's menu opens, over the tab.
          name: `${owner}-services-edit`,
          path: ':companyServiceId/edit',
          authz: 'skip',
          componentLoader: () =>
            import('./pages/support/company-services/edit.js'),
        },
      ],
    },
    {
      // The company's tickets, the last tab (design §3.6).
      name: `${owner}-tickets`,
      path: 'tickets',
      authz: 'skip',
      componentLoader: () =>
        import('./pages/support/companies/detail/tickets.js'),
      children: [
        {
          name: `${owner}-tickets-new`,
          path: 'new',
          authz: 'skip',
          componentLoader: () => import('./pages/support/tickets/new.js'),
        },
        ticketPageRoutes(`${owner}-tickets`),
      ],
    },
    {
      // No Tasks tab: a task belongs to tickets, not to a company, and is reached from its ticket (2026-11-30).
      // The company's own files, after Contacts and Services (attachments design §3.8); staff who see the company.
      name: `${owner}-attachments`,
      path: 'attachments',
      authz: 'skip',
      componentLoader: () =>
        import('./pages/support/companies/detail/attachments.js'),
    },
  ];
}

const appRoutes: AppClientRouteContribution = defineAppRoutes([
  {
    // Where signing in lands: straight on to My tickets, or, for an account without a role yet, a notice saying so.
    // There is no home page and no sidebar entry. `authz: 'skip'` takes it out of page authorization entirely, so no
    // permission change can leave a user signed in with nowhere to land.
    authz: 'skip',
    auth: 'required',
    componentLoader: () => import('./pages/home/index.js'),
    name: 'home',
    path: '/',
  },
  {
    // Inbox: opened from the header's button beside the account menu, which carries the count of unread notifications
    // (`client/pages/inbox/header-button.tsx`), so it has no sidebar entry. The plugin's API answers each person's own
    // messages only, so the page needs no authorization of its own.
    authz: 'skip',
    auth: 'required',
    breadcrumb: { title: 'navigation.inbox' },
    componentLoader: () => import('./pages/inbox/index.js'),
    name: 'inbox',
    path: '/inbox',
  },
  {
    // Changing one's own password, opened from the account menu (`client/layouts/components/user-menu.tsx`), so it has
    // no sidebar entry. It concerns only the person signed in, and Better Auth checks the current password itself.
    authz: 'skip',
    auth: 'required',
    breadcrumb: { title: 'navigation.changePassword' },
    componentLoader: () => import('./pages/account/password.js'),
    name: 'accountPassword',
    path: '/account/password',
  },
  {
    // The customer portal (portal design §3.1): the top-level group `portal` renders in the portal shell
    // (`client/routing/app-router.tsx`), never in the staff one. Customers hold no business grants, so every page
    // skips page authorization; the server authorizes every `/portal/*` call by the contact link.
    name: 'portal',
    path: '/portal',
    auth: 'required',
    authz: 'skip',
    componentLoader: () => import('./pages/portal/index.js'),
    children: [
      {
        name: 'portal-tickets',
        path: 'tickets',
        authz: 'skip',
        componentLoader: () => import('./pages/portal/index.js'),
        children: [
          {
            // /portal/tickets/:scope: Mine or My company's, as a tab.
            name: 'portal-tickets-view',
            path: ':scope',
            authz: 'skip',
            componentLoader: () => import('./pages/portal/tickets/list.js'),
            children: [
              {
                name: 'portal-tickets-view-new',
                path: 'new',
                authz: 'skip',
                componentLoader: () => import('./pages/portal/tickets/new.js'),
              },
              {
                name: 'portal-ticket',
                path: ':ticketId',
                authz: 'skip',
                componentLoader: () =>
                  import('./pages/portal/tickets/detail.js'),
                children: [
                  {
                    // New ticket over the ticket page (design §3.3).
                    name: 'portal-ticket-new',
                    path: 'new',
                    authz: 'skip',
                    componentLoader: () =>
                      import('./pages/portal/tickets/new.js'),
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        name: 'portal-account',
        path: 'account',
        authz: 'skip',
        componentLoader: () => import('./pages/portal/account.js'),
      },
    ],
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/login.js'),
    name: 'login',
    path: '/login',
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/register.js'),
    name: 'register',
    path: '/register',
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/forgot-password.js'),
    name: 'forgot-password',
    path: '/forgot-password',
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/reset-password.js'),
    name: 'reset-password',
    path: '/reset-password',
  },
  {
    // The public help center. Optional so a customer signed in to their portal reads the same pages.
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/help/index.js'),
    name: 'help',
    path: '/help',
  },
  {
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/help/article.js'),
    name: 'helpArticle',
    path: '/help/:articleId',
  },
  {
    // The public web form. Optional rather than guest so staff can open the address they hand out to check it; a signed-in
    // customer goes to their portal, which does this better.
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/support-request/index.js'),
    name: 'supportRequest',
    path: '/support-request',
  },
  {
    // Where a command line's sign-in sends the person to approve it (`pages/auth/device.tsx`). Optional rather than
    // required so it renders outside the shell, like the sign-in pages; the page sends a guest to sign in and back.
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/device.js'),
    name: 'device',
    path: '/device',
  },
  {
    // The customers feature: a sidebar section of its own, the group itself without an icon (design §Navigation).
    name: 'support',
    navigation: { title: 'navigation.support' },
    children: [
      {
        // My tickets: beside all tickets, the first of the section, its unfinished tickets counted beside it.
        name: 'myTickets',
        path: '/my-tickets',
        auth: 'required',
        authz: {
          resource: { type: 'page', id: 'support.myTickets' },
          action: 'access',
        },
        navigation: { title: 'navigation.myTickets', icon: UserRoundCheck },
        componentLoader: () => import('./pages/support/my-tickets.js'),
        children: [
          {
            // …/new: the create dialog, over the list.
            name: 'my-tickets-new',
            path: 'new',
            authz: 'skip',
            componentLoader: () => import('./pages/support/tickets/new.js'),
          },
          ticketPageRoutes('my-tickets', false, true),
          {
            // The address of My tickets' former Tasks tab, and of a task under it: goes to Tasks → Mine, so older
            // links keep working.
            name: 'my-tickets-tasks',
            path: 'tasks',
            authz: 'skip',
            componentLoader: () =>
              import('./pages/support/tasks/my-tasks-legacy.js'),
            children: [
              {
                name: 'my-tickets-tasks-task',
                path: ':taskId',
                authz: 'skip',
                componentLoader: () =>
                  import('./pages/support/tasks/my-tasks-legacy.js'),
                children: [],
              },
            ],
          },
        ],
      },
      {
        // The tickets: /tickets goes to its first view, /tickets/:view is a view as a tab (design §3.2).
        name: 'tickets',
        path: '/tickets',
        auth: 'required',
        authz: {
          resource: { type: 'page', id: 'support.tickets' },
          action: 'access',
        },
        navigation: { title: 'navigation.tickets', icon: Ticket },
        componentLoader: () => import('./pages/support/tickets/index.js'),
        children: [
          {
            name: 'tickets-view',
            path: ':view',
            authz: 'skip',
            componentLoader: () => import('./pages/support/tickets/list.js'),
            children: [
              {
                // …/:view/new: the create dialog, over the view.
                name: 'tickets-view-new',
                path: 'new',
                authz: 'skip',
                componentLoader: () => import('./pages/support/tickets/new.js'),
              },
              ticketPageRoutes('tickets-view', false, true),
            ],
          },
        ],
      },
      {
        // The tasks: /tasks goes to Mine, /tasks/:view is a view as a tab (tasks design §3.2).
        name: 'tasks',
        path: '/tasks',
        auth: 'required',
        authz: {
          resource: { type: 'page', id: 'support.tasks' },
          action: 'access',
        },
        navigation: { title: 'navigation.tasks', icon: SquareCheckBig },
        componentLoader: () => import('./pages/support/tasks/index.js'),
        children: [
          {
            name: 'tasks-view',
            path: ':view',
            authz: 'skip',
            componentLoader: () => import('./pages/support/tasks/list.js'),
            children: [
              {
                // …/:view/new: the create dialog, over the view.
                name: 'tasks-view-new',
                path: 'new',
                authz: 'skip',
                componentLoader: () => import('./pages/support/tasks/new.js'),
              },
              taskPageRoutes('tasks-view'),
            ],
          },
        ],
      },
      {
        // The approvals: /approvals goes to its first allowed view, /approvals/:view is a view as a tab (approvals
        // design §3.2).
        name: 'approvals',
        path: '/approvals',
        auth: 'required',
        authz: {
          resource: { type: 'page', id: 'support.approvals' },
          action: 'access',
        },
        navigation: { title: 'navigation.approvals', icon: Stamp },
        componentLoader: () => import('./pages/support/approvals/index.js'),
        children: [
          {
            name: 'approvals-view',
            path: ':view',
            authz: 'skip',
            componentLoader: () => import('./pages/support/approvals/list.js'),
            children: [
              {
                // …/:view/new: the create dialog, over the view.
                name: 'approvals-view-new',
                path: 'new',
                authz: 'skip',
                componentLoader: () =>
                  import('./pages/support/approvals/new.js'),
              },
              approvalPageRoutes('approvals-view'),
            ],
          },
        ],
      },
      {
        name: 'companies',
        path: '/companies',
        auth: 'required',
        // Opens the page; its endpoints check the `support.companies` business actions instead.
        authz: {
          resource: { type: 'page', id: 'support.companies' },
          action: 'access',
        },
        navigation: { title: 'navigation.companies', icon: Building2 },
        componentLoader: () => import('./pages/support/companies/index.js'),
        children: [
          {
            // /companies/new: the create dialog, over the list.
            name: 'company-new',
            path: 'new',
            authz: 'skip',
            componentLoader: () => import('./pages/support/companies/new.js'),
          },
          {
            // /companies/:companyId: the company's page, covering the list, with a tab per child.
            name: 'company-detail',
            path: ':companyId',
            authz: 'skip',
            componentLoader: () =>
              import('./pages/support/companies/detail/index.js'),
            children: companyTabRoutes('company-detail'),
          },
        ],
      },
      {
        name: 'contacts',
        path: '/contacts',
        auth: 'required',
        authz: {
          resource: { type: 'page', id: 'support.contacts' },
          action: 'access',
        },
        navigation: { title: 'navigation.contacts', icon: Contact },
        componentLoader: () => import('./pages/support/contacts/index.js'),
        children: [
          {
            name: 'contact-new',
            path: 'new',
            authz: 'skip',
            componentLoader: () => import('./pages/support/contacts/new.js'),
          },
          {
            // A contact's company in a drawer over the list, with the company page's tabs; its endpoint checks the
            // companies' `view`.
            name: 'contact-company',
            path: 'companies/:companyId',
            authz: 'skip',
            componentLoader: () =>
              import('./pages/support/contacts/company-drawer.js'),
            children: companyTabRoutes('contact-company'),
          },
          {
            // /contacts/:contactId: the contact's page, covering the list, with a tab per child.
            name: 'contact-detail',
            path: ':contactId',
            authz: 'skip',
            componentLoader: () => import('./pages/support/contacts/detail.js'),
            children: contactTabRoutes('contact-detail', true),
          },
        ],
      },
      {
        // How support is doing: the Report over a chosen period and the weekly Themes. Read with the Agent settings'
        // `read`, as its endpoints are, until it has a grant of its own.
        name: 'insights',
        path: '/insights',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.agent' },
          action: 'read',
        },
        navigation: { title: 'navigation.insights', icon: TrendingUp },
        componentLoader: () => import('./pages/support/insights/index.js'),
      },
    ],
  },
  {
    // Agents and knowledge, a sidebar section below Service: Agent settings, the one agents' page kept in the sidebar
    // (their other pages are in System settings › AI), then the knowledge the team and the agents answer from (the
    // knowledge base, the gaps the agents found in it, the external documents it reads).
    name: 'knowledgeSection',
    navigation: { title: 'navigation.knowledgeSection' },
    children: [
      {
        // Whether the agents are on, with which model and how far they may go (.agents/rules/agent-runs.md).
        // Administration, but kept in the sidebar at the user's request, since a supervisor reads what each capability did
        // there every day: first in Agents and knowledge, ahead of the knowledge the agents answer from. Its Models, Skills,
        // Evaluations and Usage are in System settings › AI. It was Settings → AI → Agent, whose address redirects here
        // (`supportAgentLegacy`).
        name: 'supportAgent',
        path: '/agent-settings',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.agent' },
          action: 'read',
        },
        navigation: { title: 'navigation.agentSettings', icon: Bot },
        componentLoader: () => import('./pages/support/agent/index.js'),
        children: [
          {
            // One capability's figures taken apart, covering the settings: what it found or set, what people took
            // back or answered, and its runs. Opened from the acceptance row of its capability's card; read as the settings are,
            // which its endpoints check.
            name: 'agentResults',
            path: 'results/:capability',
            authz: 'skip',
            breadcrumb: { title: 'agentResults.title' },
            componentLoader: () => import('./pages/support/agent/results.js'),
            children: [
              {
                // How one of the listed runs went, in a drawer over the page, opened from when it started: the
                // ticket's own process drawer, which reads the run by its ticket.
                name: 'agentResultsRun',
                path: 'tickets/:ticketId/runs/:runId',
                authz: 'skip',
                componentLoader: () =>
                  import('./pages/support/tickets/detail/agent-process.js'),
              },
            ],
          },
          skillDrawer('agentSettingsSkill'),
          {
            // The eval set that checks a capability's skill, in a drawer over the settings, opened from the
            // capability's card: the set's cases as its page on Evaluations shows them, with the skill opening over it.
            name: 'agentSettingsEvalSet',
            path: 'evals/:evalSet',
            authz: 'skip',
            componentLoader: () =>
              import('./pages/support/agent/evals/set-drawer.js'),
            children: [skillDrawer('agentSettingsEvalSetSkill')],
          },
        ],
      },
      {
        // The knowledge base, over its two spaces. The plugin's page grant, which the plugin also checks.
        name: 'knowledge',
        path: '/knowledge',
        auth: 'required',
        authz: {
          resource: { type: 'page', id: 'knowledge' },
          action: 'access',
        },
        navigation: { title: 'navigation.knowledge', icon: BookOpenText },
        componentLoader: () => import('./pages/support/knowledge/index.js'),
      },
      {
        // Questions the knowledge base could not answer, for a person to fill.
        name: 'knowledgeGaps',
        path: '/knowledge-gaps',
        auth: 'required',
        authz: {
          resource: { type: 'page', id: 'knowledge' },
          action: 'access',
        },
        navigation: { title: 'navigation.knowledgeGaps', icon: CircleHelp },
        componentLoader: () =>
          import('./pages/support/knowledge-gaps/index.js'),
        children: [
          {
            // One gap and the advice on filling it, in a drawer over the list. The API checks who may read and ask.
            name: 'knowledgeGap',
            path: ':gapId',
            authz: 'skip',
            breadcrumb: { title: 'knowledgeGaps.adviceTitle' },
            componentLoader: () =>
              import('./pages/support/knowledge-gaps/advice.js'),
          },
        ],
      },
      {
        // Other websites whose pages the Public space keeps as articles. Under the knowledge base's page grant, as the
        // gaps are; what a person may change is the knowledge base's own `edit.all`, which the API checks.
        name: 'knowledgeSources',
        path: '/knowledge-sources',
        auth: 'required',
        authz: {
          resource: { type: 'page', id: 'knowledge' },
          action: 'access',
        },
        navigation: { title: 'navigation.knowledgeSources', icon: Globe },
        componentLoader: () =>
          import('./pages/support/knowledge-sources/index.js'),
        children: [
          {
            // A source, added or edited in a drawer over the list.
            name: 'knowledgeSourceNew',
            path: 'new',
            authz: {
              resource: { type: 'kb', id: 'kb.knowledge' },
              action: 'edit.all',
            },
            breadcrumb: { title: 'knowledgeSources.add' },
            componentLoader: () =>
              import('./pages/support/knowledge-sources/editor.js'),
          },
          {
            name: 'knowledgeSourceEdit',
            path: ':sourceId/edit',
            authz: {
              resource: { type: 'kb', id: 'kb.knowledge' },
              action: 'edit.all',
            },
            breadcrumb: { title: 'knowledgeSources.edit' },
            componentLoader: () =>
              import('./pages/support/knowledge-sources/editor.js'),
          },
        ],
      },
    ],
  },
  {
    // Every agent run in one list, until each capability's card opened its own runs on Agent settings
    // (`agentResults`); its address goes there, so a link to it, as an older failure notice holds, still works.
    name: 'agentRuns',
    path: '/agent-runs',
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.agent' },
      action: 'read',
    },
    componentLoader: () => import('./pages/support/agent/runs-legacy.js'),
  },
  {
    // The reviews of the replies the automatic reply sent had a sidebar page of their own, then a list on its card's
    // page (`agentResults`, `results/customerAgent`), until replies stopped being reviewed after sending; its address
    // goes to that card's page.
    name: 'replyReviews',
    path: '/agent-reviews',
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.agent' },
      action: 'read',
    },
    componentLoader: () => import('./pages/support/agent/reviews-legacy.js'),
  },
  {
    // Models, Skills, Usage and Evaluations' addresses while they were in the agents' sidebar section, before they moved
    // to System settings › AI: each goes to the same path under `/settings`, so old links and notices keep working.
    // A route takes no wildcard, so the deepest of each page's addresses are spelled out. The page there checks the grant.
    name: 'agentPagesLegacy',
    path: '/agent-evals',
    auth: 'required',
    authz: 'skip',
    componentLoader: () => import('./pages/support/agent/settings-legacy.js'),
    children: [':a', ':a/:b', ':a/:b/:c', ':a/:b/:c/:d', ':a/:b/:c/:d/:e'].map(
      (path, index) => ({
        name: `agentEvalsLegacy${index}`,
        path,
        authz: 'skip' as const,
        componentLoader: () =>
          import('./pages/support/agent/settings-legacy.js'),
      }),
    ),
  },
  {
    name: 'agentSkillsLegacy',
    path: '/skills',
    auth: 'required',
    authz: 'skip',
    componentLoader: () => import('./pages/support/agent/settings-legacy.js'),
    children: [
      {
        name: 'agentSkillLegacy',
        path: ':skillId',
        authz: 'skip',
        componentLoader: () =>
          import('./pages/support/agent/settings-legacy.js'),
      },
    ],
  },
  {
    name: 'agentModelsLegacy',
    path: '/models',
    auth: 'required',
    authz: 'skip',
    componentLoader: () => import('./pages/support/agent/settings-legacy.js'),
  },
  {
    name: 'agentUsageLegacy',
    path: '/usage',
    auth: 'required',
    authz: 'skip',
    componentLoader: () => import('./pages/support/agent/settings-legacy.js'),
  },
  {
    // What the web form brought in, for a person to make a ticket of or set aside.
    parent: 'support',
    name: 'formRequests',
    path: '/form-requests',
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.formRequests' },
      action: 'read',
    },
    navigation: { title: 'formRequests.title', icon: FileText },
    componentLoader: () => import('./pages/support/form-requests/index.js'),
    children: [
      {
        name: 'formRequestDetail',
        path: ':id',
        authz: 'skip',
        componentLoader: () =>
          import('./pages/support/form-requests/detail.js'),
      },
      // The web form's settings in a drawer over the requests, as its settings page shows them.
      {
        name: 'formRequestsSettings',
        path: 'settings',
        authz: {
          resource: { type: 'settings', id: 'support.webForm' },
          action: 'read',
        },
        componentLoader: () =>
          import('./pages/support/web-form/settings-drawer.js'),
      },
    ],
  },
  {
    parent: 'support',
    name: 'pendingMail',
    path: '/pending-mail',
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.pendingMail' },
      action: 'read',
    },
    navigation: { title: 'mail.pending', icon: Mail },
    componentLoader: () => import('./pages/support/mail/pending.js'),
    children: [
      {
        name: 'pendingMailDetail',
        path: ':id',
        authz: 'skip',
        componentLoader: () => import('./pages/support/mail/pending-detail.js'),
      },
      // The support mailboxes in a drawer over pending mail, as their settings page shows them, adding and editing a
      // mailbox over it as there.
      {
        name: 'pendingMailSettings',
        path: 'settings',
        authz: {
          resource: { type: 'settings', id: 'support.mailboxes' },
          action: 'read',
        },
        componentLoader: () =>
          import('./pages/support/mail/settings-drawer.js'),
        children: [
          {
            name: 'pendingMailSettingsMailboxNew',
            path: 'new',
            authz: {
              resource: { type: 'settings', id: 'support.mailboxes' },
              action: 'update',
            },
            breadcrumb: { title: 'mail.addMailbox' },
            componentLoader: () =>
              import('./pages/support/mail/mailbox-editor.js'),
          },
          {
            name: 'pendingMailSettingsMailboxEdit',
            path: ':mailboxId/edit',
            authz: {
              resource: { type: 'settings', id: 'support.mailboxes' },
              action: 'update',
            },
            breadcrumb: { title: 'mail.editMailbox' },
            componentLoader: () =>
              import('./pages/support/mail/mailbox-editor.js'),
            children: [
              {
                name: 'pendingMailSettingsMailboxServerEdit',
                path: 'server/:serverId',
                authz: {
                  resource: { type: 'settings', id: 'support.mailboxes' },
                  action: 'connect',
                },
                componentLoader: () =>
                  import('./pages/support/mail/mail-server-dialog.js'),
              },
            ],
          },
        ],
      },
    ],
  },
  // Each group channel's groups (Feishu groups, Slack, Discord and Teams channels), one entry per channel under
  // Service > Channels (`intakeNavigation`), the channel's mark as its icon; `ChannelGroupsMenu` leaves out a channel
  // that is neither connected nor has a group. Daily work, while each channel's connection stays in its settings; their
  // own item, `support.imGroups`, so binding groups can be given without the connection.
  channelGroupsRoute(
    'feishu',
    FeishuGroupsMark,
    () => import('./pages/support/channel-groups/feishu.js'),
    () => import('./pages/support/feishu/settings-drawer.js'),
  ),
  channelGroupsRoute(
    'slack',
    SlackGroupsMark,
    () => import('./pages/support/channel-groups/slack.js'),
    () => import('./pages/support/slack/settings-drawer.js'),
  ),
  channelGroupsRoute(
    'discord',
    DiscordGroupsMark,
    () => import('./pages/support/channel-groups/discord.js'),
    () => import('./pages/support/discord/settings-drawer.js'),
  ),
  channelGroupsRoute(
    'teams',
    TeamsGroupsMark,
    () => import('./pages/support/channel-groups/teams.js'),
    () => import('./pages/support/teams/settings-drawer.js'),
  ),
]);

/**
 * The application's System settings pages, under `/settings` (`defineSystemSettingsRoutes()`), each in a category: its
 * own Business category, the support configuration its administrators open most, ahead of the built-in ones (it was
 * the template's `settingsBusiness`, which the user asked to come first), and the built-in Automation, AI, System and
 * Messages. Their names, paths and grants are those they had under the template's own settings group, so their URLs
 * and stored grants are unchanged.
 */
const settingsRoutes: AppClientRouteContribution = defineSystemSettingsRoutes([
  {
    name: 'settingsBusiness',
    category: true,
    navigation: { title: 'settings.categories.business', order: 50 },
    children: [],
  },
  {
    // The service catalog, in System settings' Business category: /settings/services. It checks the
    // `support.services` settings item, `read` to open and `update` to change, as its endpoints do. Services are
    // created and edited in place on the page, so it has no child routes.
    parent: 'settingsBusiness',
    name: 'serviceCatalog',
    path: '/services',
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.services' },
      action: 'read',
    },
    // First in the Business category, then the tags: the two people set up most.
    navigation: {
      title: 'navigation.services',
      description: 'navigation.descriptions.services',
      icon: ClipboardList,
      order: -2,
    },
    componentLoader: () => import('./pages/support/service-catalog/index.js'),
  },
  {
    // The tag dictionary: /settings/tags. `read` opens it; creating (in a dialog) and editing (in place) need `update`.
    parent: 'settingsBusiness',
    name: 'ticketTags',
    path: '/tags',
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.tags' },
      action: 'read',
    },
    navigation: {
      title: 'navigation.tags',
      description: 'navigation.descriptions.tags',
      icon: Tags,
      order: -1,
    },
    componentLoader: () => import('./pages/support/tags/index.js'),
    children: [
      {
        // /settings/tags/new: a new tag in a dialog over the list; editing happens in place in the list.
        name: 'ticketTagsNew',
        path: 'new',
        authz: {
          resource: { type: 'settings', id: 'support.tags' },
          action: 'update',
        },
        componentLoader: () => import('./pages/support/tags/new.js'),
      },
    ],
  },
  {
    // Who gets a new ticket created without an owner: /settings/assignment-rules (preset workflows design §5). `read` opens it; the editor pages and every change need `update`.
    parent: 'settingsBusiness',
    name: 'assignmentRules',
    path: '/assignment-rules',
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.assignmentRules' },
      action: 'read',
    },
    navigation: {
      title: 'navigation.assignmentRules',
      description: 'navigation.descriptions.assignmentRules',
      icon: Shuffle,
    },
    componentLoader: () => import('./pages/support/assignment-rules/index.js'),
    children: [
      {
        name: 'assignmentRulesNew',
        path: 'new',
        authz: {
          resource: { type: 'settings', id: 'support.assignmentRules' },
          action: 'update',
        },
        breadcrumb: { title: 'assignmentRules.newTitle' },
        componentLoader: () =>
          import('./pages/support/assignment-rules/editor.js'),
      },
      {
        name: 'assignmentRulesEdit',
        path: ':ruleId/edit',
        authz: {
          resource: { type: 'settings', id: 'support.assignmentRules' },
          action: 'update',
        },
        breadcrumb: { title: 'assignmentRules.editBreadcrumb' },
        componentLoader: () =>
          import('./pages/support/assignment-rules/editor.js'),
      },
    ],
  },
  {
    // Workflow management: one page listing every workflow; a workflow's page shows its diagram, parameters and
    // executions, and a record's run opens under it. It had Definitions and Executions tabs until 2026-11-30, whose
    // addresses redirect (`workflows/legacy.tsx`, .agents/rules/workflows.md).
    // It had a Presets tab; each preset is now set where it acts.
    parent: SYSTEM_SETTINGS_CATEGORIES.automation,
    name: 'workflows',
    path: '/workflows',
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.workflows' },
      action: 'read',
    },
    navigation: {
      title: 'navigation.workflows',
      description: 'navigation.descriptions.workflows',
      icon: Workflow,
    },
    componentLoader: () => import('./pages/support/workflows/index.js'),
    children: [
      {
        name: 'workflowDefinitionsLegacy',
        path: 'definitions',
        componentLoader: () =>
          import('./pages/support/workflows/legacy.js').then((module) => ({
            default: module.DefinitionsRedirect,
          })),
      },
      {
        name: 'workflowDefinitionLegacy',
        path: 'definitions/:lifecycle',
        componentLoader: () =>
          import('./pages/support/workflows/legacy.js').then((module) => ({
            default: module.DefinitionRedirect,
          })),
      },
      {
        name: 'workflowExecutionsLegacy',
        path: 'executions',
        componentLoader: () =>
          import('./pages/support/workflows/legacy.js').then((module) => ({
            default: module.ExecutionsRedirect,
          })),
      },
      {
        name: 'workflowExecutionLegacy',
        path: 'executions/:lifecycle/:recordId',
        componentLoader: () =>
          import('./pages/support/workflows/legacy.js').then((module) => ({
            default: module.ExecutionRedirect,
          })),
      },
      {
        // The address before tasks had a workflow.
        name: 'workflowTicketExecutionLegacy',
        path: 'executions/:legacyTicketId',
        componentLoader: () =>
          import('./pages/support/workflows/legacy.js').then((module) => ({
            default: module.LegacyTicketExecutionRedirect,
          })),
      },
      {
        name: 'workflowDefinition',
        path: ':lifecycle',
        breadcrumb: { title: 'workflows.definitions.detailTitle' },
        componentLoader: () =>
          import('./pages/support/workflows/definition.js'),
        children: [
          {
            // One record's run: `tickets/:id`, `tasks/:id` or `approvals/:id` (tasks design §3.10).
            name: 'workflowExecution',
            path: ':recordId',
            breadcrumb: { title: 'workflows.executions.detailTitle' },
            componentLoader: () =>
              import('./pages/support/workflows/execution.js'),
          },
        ],
      },
    ],
  },
  {
    // One entry for everything that joins the support system to another one (.agents/rules/shell.md): the overview at
    // /settings/connections, grouped by what a connection is for, and below it the pages of the channels tickets come
    // from and of the systems whose items tasks follow, which keep their names, addresses and permissions.
    parent: 'settingsBusiness',
    name: 'supportConnections',
    // A settings group is a module: one entry in the settings menu, its pages below it.
    kind: 'module',
    navigation: {
      title: 'navigation.connections',
      description: 'navigation.descriptions.connections',
      icon: Waypoints,
    },
    breadcrumb: { title: 'navigation.connections' },
    children: [
      {
        // Every connection to an external platform and what else Support connects, grouped by what it is for: the
        // Connections plugin's page, routed here rather than in the plugin's own Integrations category
        // (`connections({ routes: false })` in client/plugins.ts), so System settings has one Connections entry. The
        // groups and Support's own cards in them are registered in client/service-provider.ts. It keeps the plugin's
        // route name and settings item; its address before (`/platform-connections`) redirects here.
        name: 'connectionsSettings',
        path: '/connections',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'connections' },
          action: 'read',
        },
        navigation: { title: 'navigation.connections', icon: Waypoints },
        componentLoader: () =>
          import('@nocobase/app-plugin-connections/client').then((module) => ({
            default: module.ConnectionsPage,
          })),
        // The plugin's two pages over the list, at the paths its cards link to and with the route names it gives them.
        children: [
          {
            name: 'connectionsSettingsConnect',
            path: 'connect/:platform',
            authz: {
              resource: { type: 'settings', id: 'connections' },
              action: 'manage',
            },
            breadcrumb: { title: 'navigation.connectPlatform' },
            presentation: { kind: 'child-page' },
            componentLoader: () =>
              import('@nocobase/app-plugin-connections/client').then(
                (module) => ({ default: module.ConnectionConnectPage }),
              ),
          },
          {
            name: 'connectionsSettingsDetail',
            path: ':connectionId',
            breadcrumb: { title: 'navigation.connectionDetail' },
            presentation: { kind: 'child-page' },
            componentLoader: () =>
              import('@nocobase/app-plugin-connections/client').then(
                (module) => ({ default: module.ConnectionDetailPage }),
              ),
          },
        ],
      },
      {
        // The Feishu connection, and which group is which company: /settings/feishu.
        name: 'supportFeishu',
        path: '/feishu',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.feishu' },
          action: 'read',
        },
        navigation: { title: 'navigation.feishu', icon: MessagesSquare },
        componentLoader: () => import('./pages/support/feishu/index.js'),
      },
      {
        // The Slack connection, and which channel is which company: /settings/slack.
        name: 'supportSlack',
        path: '/slack',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.slack' },
          action: 'read',
        },
        navigation: { title: 'navigation.slack', icon: Slack },
        componentLoader: () => import('./pages/support/slack/index.js'),
      },
      {
        // The WhatsApp number, and which customer is which contact: /settings/whatsapp.
        name: 'supportWhatsapp',
        path: '/whatsapp',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.whatsapp' },
          action: 'read',
        },
        navigation: { title: 'navigation.whatsapp', icon: MessageCircle },
        componentLoader: () => import('./pages/support/whatsapp/index.js'),
        children: [
          {
            name: 'supportWhatsappGroupBinding',
            path: 'groups/:groupId/binding',
            authz: {
              resource: { type: 'settings', id: 'support.whatsapp' },
              action: 'update',
            },
            breadcrumb: { title: 'whatsapp.bind' },
            componentLoader: () =>
              import('./pages/support/whatsapp/binding.js'),
          },
          // A group's company in a drawer over the page, showing what its page shows.
          {
            name: 'supportWhatsappCompany',
            path: 'companies/:companyId',
            authz: 'skip',
            componentLoader: () =>
              import('./pages/support/contacts/company-drawer.js'),
            children: companyTabRoutes('supportWhatsappCompany'),
          },
          // A group's default contact in a drawer over the page, as its company opens.
          {
            name: 'supportWhatsappContact',
            path: 'contacts/:contactId',
            authz: 'skip',
            componentLoader: () =>
              import('./pages/support/contacts/contact-drawer.js'),
            children: contactTabRoutes('supportWhatsappContact'),
          },
        ],
      },
      {
        // The Discord bot, and which channel is which company: /settings/discord.
        name: 'supportDiscord',
        path: '/discord',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.discord' },
          action: 'read',
        },
        navigation: { title: 'navigation.discord', icon: MessagesSquare },
        componentLoader: () => import('./pages/support/discord/index.js'),
      },
      {
        // The Teams bot, and which channel is which company: /settings/teams.
        name: 'supportTeams',
        path: '/teams',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.teams' },
          action: 'read',
        },
        navigation: { title: 'navigation.teams', icon: MessagesSquare },
        componentLoader: () => import('./pages/support/teams/index.js'),
      },
      {
        // The WeChat customer service connection, and which customer is which contact: /settings/wechat.
        name: 'supportWechat',
        path: '/wechat',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.wechat' },
          action: 'read',
        },
        navigation: { title: 'navigation.wechat', icon: MessageCircle },
        componentLoader: () => import('./pages/support/wechat/index.js'),
        children: [
          {
            name: 'supportWechatGroupBinding',
            path: 'groups/:groupId/binding',
            authz: {
              resource: { type: 'settings', id: 'support.wechat' },
              action: 'update',
            },
            breadcrumb: { title: 'wechat.bind' },
            componentLoader: () => import('./pages/support/wechat/binding.js'),
          },
          // A group's company in a drawer over the page, showing what its page shows.
          {
            name: 'supportWechatCompany',
            path: 'companies/:companyId',
            authz: 'skip',
            componentLoader: () =>
              import('./pages/support/contacts/company-drawer.js'),
            children: companyTabRoutes('supportWechatCompany'),
          },
          // A group's default contact in a drawer over the page, as its company opens.
          {
            name: 'supportWechatContact',
            path: 'contacts/:contactId',
            authz: 'skip',
            componentLoader: () =>
              import('./pages/support/contacts/contact-drawer.js'),
            children: contactTabRoutes('supportWechatContact'),
          },
        ],
      },
      {
        // The public web form: whether it is open, and the mailbox that answers from it: /settings/web-form.
        name: 'supportWebForm',
        path: '/web-form',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.webForm' },
          action: 'read',
        },
        navigation: { title: 'navigation.form', icon: FileText },
        componentLoader: () => import('./pages/support/web-form/index.js'),
      },
      {
        // The systems that may call the API for a company: /settings/api-access.
        name: 'supportApiClients',
        path: '/api-access',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.apiClients' },
          action: 'read',
        },
        navigation: { title: 'navigation.apiClients', icon: KeyRound },
        componentLoader: () => import('./pages/support/api-clients/index.js'),
        children: [
          {
            name: 'supportApiClientNew',
            path: 'new',
            authz: {
              resource: { type: 'settings', id: 'support.apiClients' },
              action: 'update',
            },
            breadcrumb: { title: 'apiClients.newTitle' },
            componentLoader: () => import('./pages/support/api-clients/new.js'),
          },
          {
            name: 'supportApiClientWebhook',
            path: ':clientId/webhook',
            authz: {
              resource: { type: 'settings', id: 'support.apiClients' },
              action: 'read',
            },
            breadcrumb: { title: 'apiClients.webhook.menu' },
            componentLoader: () =>
              import('./pages/support/api-clients/webhook.js'),
          },
        ],
      },
      {
        name: 'supportMailboxes',
        path: '/support-mailboxes',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.mailboxes' },
          action: 'read',
        },
        navigation: { title: 'mail.mailboxes', icon: Mail },
        componentLoader: () => import('./pages/support/mail/mailboxes.js'),
        children: [
          {
            name: 'supportMailboxNew',
            path: 'new',
            authz: {
              resource: { type: 'settings', id: 'support.mailboxes' },
              action: 'update',
            },
            breadcrumb: { title: 'mail.addMailbox' },
            componentLoader: () =>
              import('./pages/support/mail/mailbox-editor.js'),
          },
          {
            // What the mailbox took in and sent, from Mail: System settings › Mail's logs until 2026-11-30.
            name: 'supportMailboxLog',
            path: ':mailboxId/log',
            authz: {
              resource: { type: 'settings', id: 'support.mailboxes' },
              action: 'read',
            },
            breadcrumb: { title: 'mail.log.title' },
            componentLoader: () =>
              import('./pages/support/mail/mailbox-log.js'),
          },
          {
            name: 'supportMailboxEdit',
            path: ':mailboxId/edit',
            authz: {
              resource: { type: 'settings', id: 'support.mailboxes' },
              action: 'update',
            },
            breadcrumb: { title: 'mail.editMailbox' },
            componentLoader: () =>
              import('./pages/support/mail/mailbox-editor.js'),
            children: [
              {
                // The server this mailbox connects through, over its form.
                name: 'supportMailboxServerEdit',
                path: 'server/:serverId',
                authz: {
                  resource: { type: 'settings', id: 'support.mailboxes' },
                  action: 'connect',
                },
                componentLoader: () =>
                  import('./pages/support/mail/mail-server-dialog.js'),
              },
            ],
          },
        ],
      },
      // The systems whose items tasks follow, of which GitHub is also what the agents read: each page under its own
      // permission, at the address it had under Integrations.
      {
        // The GitHub connection tasks follow their issues through, not a channel: no ticket comes from it.
        name: 'supportGithub',
        path: '/integrations/github',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.github' },
          action: 'read',
        },
        navigation: { title: 'navigation.github', icon: Github },
        componentLoader: () => import('./pages/support/github/index.js'),
      },
      {
        // The Linear connection, as GitHub's: tasks follow Linear issues through it.
        name: 'supportLinear',
        path: '/integrations/linear',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.linear' },
          action: 'read',
        },
        navigation: { title: 'navigation.linear', icon: LinearMark },
        componentLoader: () => import('./pages/support/linear/index.js'),
      },
      {
        // The Jira connection, as GitHub's and Linear's: tasks follow Jira issues through it.
        name: 'supportJira',
        path: '/integrations/jira',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.jira' },
          action: 'read',
        },
        navigation: { title: 'navigation.jira', icon: JiraMark },
        componentLoader: () => import('./pages/support/jira/index.js'),
      },
      {
        // The NocoBase Studio connection, as Jira's: tasks follow Studio issues through it.
        name: 'supportStudio',
        path: '/integrations/studio',
        auth: 'required',
        authz: {
          resource: { type: 'settings', id: 'support.studio' },
          action: 'read',
        },
        navigation: { title: 'navigation.studio', icon: NocoStudioMark },
        componentLoader: () => import('./pages/support/studio/index.js'),
      },
    ],
  },
  {
    // Channel notifications: /settings/channel-notifications. Which team chat channels new tickets, SLA breaches and
    // tickets nobody has taken are posted to (server/support/channel-notifications.ts). `read` opens it; adding and editing (in dialogs), switching, testing
    // and deleting need `update`, as its endpoints do.
    parent: 'settingsBusiness',
    name: 'channelNotifications',
    path: '/channel-notifications',
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.channelNotifications' },
      action: 'read',
    },
    navigation: {
      title: 'navigation.channelNotifications',
      description: 'navigation.descriptions.channelNotifications',
      icon: Megaphone,
    },
    componentLoader: () =>
      import('./pages/support/channel-notifications/index.js'),
    children: [
      {
        // /settings/channel-notifications/new: a new rule in a dialog over the list.
        name: 'channelNotificationsNew',
        path: 'new',
        authz: {
          resource: { type: 'settings', id: 'support.channelNotifications' },
          action: 'update',
        },
        componentLoader: () =>
          import('./pages/support/channel-notifications/new.js'),
      },
      {
        // /settings/channel-notifications/:ruleId/edit: where a rule posts, changed in a dialog over the list.
        name: 'channelNotificationsEdit',
        path: ':ruleId/edit',
        authz: {
          resource: { type: 'settings', id: 'support.channelNotifications' },
          action: 'update',
        },
        breadcrumb: { title: 'channelNotifications.editTitle' },
        componentLoader: () =>
          import('./pages/support/channel-notifications/edit.js'),
      },
    ],
  },
  {
    // The two overviews Connections replaced, /settings/channels and /settings/integrations: each goes to it, at the
    // group that holds what was there, so old links keep working. The page there checks the grants.
    parent: 'settingsBusiness',
    name: 'supportChannelsOverview',
    path: '/channels',
    auth: 'required',
    authz: 'skip',
    componentLoader: () => import('./pages/support/connections/legacy.js'),
  },
  {
    // The Connections plugin's page and the pages over it at their address before they became the Connections page.
    parent: 'settingsBusiness',
    name: 'supportPlatformConnections',
    path: '/platform-connections',
    auth: 'required',
    authz: 'skip',
    componentLoader: () => import('./pages/support/connections/legacy.js'),
    children: [
      {
        name: 'supportPlatformConnectionsConnect',
        path: 'connect/:platform',
        componentLoader: () => import('./pages/support/connections/legacy.js'),
      },
      {
        name: 'supportPlatformConnectionsDetail',
        path: ':connectionId',
        componentLoader: () => import('./pages/support/connections/legacy.js'),
      },
    ],
  },
  {
    parent: 'settingsBusiness',
    name: 'supportIntegrationsOverview',
    path: '/integrations',
    auth: 'required',
    authz: 'skip',
    componentLoader: () => import('./pages/support/connections/legacy.js'),
  },
  {
    // The agents' evaluations by eval set: what each set checks, and every result. Read like the runs, with the
    // Agent settings' `read`; starting one here (`run`) takes its `evaluate`. Its endpoints check the same
    // (ai/evals/README.md). In System settings › AI beside the Agents plugin's Models, Skills and Usage: a set is
    // one skill's, so its results are read beside the library. Its address before (`/agent-evals`) redirects here.
    parent: SYSTEM_SETTINGS_CATEGORIES.ai,
    name: 'agentEvals',
    path: '/agent-evals',
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.agent' },
      action: 'read',
    },
    navigation: {
      title: 'navigation.agentEvals',
      description: 'navigation.descriptions.agentEvals',
      icon: FlaskConical,
      // After the Agents plugin's Models, Skills and Usage, which carry no order of their own (0): it cannot stand
      // between Skills and Usage without the plugin ordering its pages.
      order: 1,
    },
    componentLoader: () => import('./pages/support/agent/evals/index.js'),
    children: [
      {
        // Start evaluations on a model, in a dialog over the list; they run in the background.
        name: 'agentEvalRun',
        path: 'run',
        authz: {
          resource: { type: 'settings', id: 'support.agent' },
          action: 'evaluate',
        },
        componentLoader: () => import('./pages/support/agent/evals/run.js'),
      },
      {
        // A set's cases in a drawer over the list, opened from its card, as its page shows them.
        name: 'agentEvalSetDrawer',
        path: 'cases/:evalSet',
        authz: 'skip',
        componentLoader: () =>
          import('./pages/support/agent/evals/set-drawer.js'),
        children: [skillDrawer('agentEvalSetDrawerSkill')],
      },
      {
        // A set's cases, covering the list: each case's input, what is expected and its latest results.
        name: 'agentEvalSet',
        path: 'sets/:evalSet',
        authz: 'skip',
        breadcrumb: { title: 'agentEvals.viewCases' },
        componentLoader: () => import('./pages/support/agent/evals/set.js'),
        children: [skillDrawer('agentEvalSetSkill')],
      },
      {
        // Every evaluation of a set in a drawer over the list, a page at a time, opened from the foot of the set's
        // card, which keeps to the latest few. One of them opens in a drawer over this one.
        name: 'agentEvalHistoryDrawer',
        path: 'history/:evalSet',
        authz: 'skip',
        componentLoader: () =>
          import('./pages/support/agent/evals/history-drawer.js'),
        children: [
          {
            name: 'agentEvalHistoryDrawerRun',
            path: 'runs/:runId',
            authz: 'skip',
            componentLoader: () =>
              import('./pages/support/agent/evals/run-drawer.js'),
          },
        ],
      },
      {
        // The same history, covering the list: what the drawer opens in full.
        name: 'agentEvalSetHistory',
        path: 'sets/:evalSet/history',
        authz: 'skip',
        breadcrumb: { title: 'agentEvals.history.breadcrumb' },
        componentLoader: () => import('./pages/support/agent/evals/history.js'),
        children: [
          {
            name: 'agentEvalSetHistoryRun',
            path: 'runs/:runId',
            authz: 'skip',
            componentLoader: () =>
              import('./pages/support/agent/evals/run-drawer.js'),
          },
        ],
      },
      skillDrawer('agentEvalSkill'),
      {
        // One evaluation in a drawer over the list, opened from a set's card, as its page shows it.
        name: 'agentEvalDrawer',
        path: 'runs/:runId',
        authz: 'skip',
        componentLoader: () =>
          import('./pages/support/agent/evals/run-drawer.js'),
      },
      {
        // One evaluation, covering the list: every case's attempts, and how it compares with the one before.
        name: 'agentEval',
        path: ':runId',
        authz: 'skip',
        breadcrumb: { title: 'agentEvals.detail' },
        componentLoader: () => import('./pages/support/agent/evals/detail.js'),
      },
    ],
  },
  {
    // Agent settings' address while it was in System settings (/settings/agent): it goes to /agent-settings, so old
    // links keep working. The page there checks the grant.
    parent: SYSTEM_SETTINGS_CATEGORIES.ai,
    name: 'supportAgentLegacy',
    path: '/agent',
    auth: 'required',
    authz: 'skip',
    componentLoader: () => import('./pages/support/agent/legacy.js'),
  },
  {
    // System settings › Mail's address, the Mail plugin's page this application leaves out (`excludedRouteIds` in
    // `client/runtime.ts`): it goes to the support mailboxes, whose own page shows what it showed of them. The page
    // there checks the grant.
    parent: SYSTEM_SETTINGS_CATEGORIES.system,
    name: 'mailSettingsLegacy',
    path: '/mail',
    auth: 'required',
    authz: 'skip',
    componentLoader: () => import('./pages/support/mail/settings-legacy.js'),
  },
  {
    // The demo dataset (.agents/rules/demo-data.md): import it into this installation and remove it again. The settings
    // item `support.demoData` its endpoints check, `read` to open and `update` to import or remove.
    parent: SYSTEM_SETTINGS_CATEGORIES.system,
    name: 'demoData',
    path: '/demo-data',
    auth: 'required',
    authz: {
      resource: { type: 'settings', id: 'support.demoData' },
      action: 'read',
    },
    navigation: {
      title: 'navigation.demoData',
      description: 'navigation.descriptions.demoData',
      icon: DatabaseZap,
    },
    componentLoader: () => import('./pages/support/demo-data/index.js'),
  },
]);

// AI follows the application's Business category (order 50) rather than sitting at its built-in place between
// Messages and Data: models, skills, usage and evaluations are what support administrators configure next.
const settingsCategoryOrder = defineSettingsCategories('systemSettings', {
  [SYSTEM_SETTINGS_CATEGORIES.ai]: { order: 60 },
});

// The System settings home (`./pages/settings/shell-routes.js`), the application's settings pages, the personal settings
// (`./pages/me/routes.js`) and the Database Explorer. Users, Roles and permissions, and the notification pages come from
// their plugins (`client/plugins.ts`), at the same addresses they had here.
export function createApplicationRoutes(): readonly AppClientRouteContribution[] {
  return [
    appRoutes,
    settingsShellRoutes,
    settingsRoutes,
    settingsCategoryOrder,
    personalSettingsRoutes,
    databaseExplorerRoutes,
  ];
}

const routes: readonly AppClientRouteContribution[] = createApplicationRoutes();

export default routes;
