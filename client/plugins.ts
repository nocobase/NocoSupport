import agents from '@nocobase/app-plugin-agents/client';
import foundation from '@nocobase/app-plugin-foundation/client';
import defaultAccess from '@nocobase/app-plugin-authz-default-access/client';
import sharingRules from '@nocobase/app-plugin-authz-sharing-rules/client';
import restrictionRules from '@nocobase/app-plugin-authz-restriction-rules/client';
import {
  defineClientPlugin,
  defineClientPlugins,
  type AppClientPlugins,
} from '@nocobase/app-client/plugins';
import auditLocales from '@nocobase/audit/locales';
import apiKeys from '@nocobase/app-plugin-api-keys/client';
import authentication from '@nocobase/app-plugin-authentication/client';
import authorization from '@nocobase/app-plugin-authorization/client';
import { pagePermissionTitles } from './pages/settings/page-permission-titles.js';
import { permissionPageCatalog } from './pages/settings/permission-catalog.js';
import { permissionWorkspaceSelection } from './pages/settings/permission-workspace.js';
import databaseExplorer from '@nocobase/app-plugin-database-explorer/client';
import users from '@nocobase/app-plugin-users/client';
import notificationInApp from '@nocobase/app-plugin-notification-in-app/client';
import i18n from '@nocobase/app-plugin-i18n/client';
import notification from '@nocobase/app-plugin-notification/client';
import scheduler from '@nocobase/app-plugin-scheduler/client';
import file from '@nocobase/app-plugin-file/client';
import mail from '@nocobase/app-plugin-mail/client';

const auditLabels = defineClientPlugin({
  packageName: '@nocobase/audit',
  locales: auditLocales,
});
import knowledge from '@nocobase/app-plugin-knowledge/client';
import connections from '@nocobase/app-plugin-connections/client';
import discord from '@nocobase/app-plugin-discord/client';
import feishu from '@nocobase/app-plugin-feishu/client';
import slack from '@nocobase/app-plugin-slack/client';
import teams from '@nocobase/app-plugin-teams/client';
import wechat from '@nocobase/app-plugin-wechat/client';
import whatsapp from '@nocobase/app-plugin-whatsapp/client';
import github from '@nocobase/app-plugin-github/client';
import linear from '@nocobase/app-plugin-linear/client';
import jira from '@nocobase/app-plugin-jira/client';
import nocobaseStudio from '@nocobase/app-plugin-nocobase-studio/client';
import messaging from '@nocobase/app-plugin-messaging/client';
import demoMode from '@nocobase/app-plugin-demo-mode/client';

// Array order is contribution order. A plugin is enabled by appearing in this
// list; removing its entry and its import disables it.
const clientPlugins: AppClientPlugins = defineClientPlugins([
  authentication(),
  // The Roles and permissions pages list this application's pages and business objects.
  authorization({
    pageCatalog: permissionPageCatalog,
    workspace: permissionWorkspaceSelection,
    pageTitles: pagePermissionTitles,
  }),
  defaultAccess(),
  sharingRules(),
  restrictionRules(),
  databaseExplorer(),
  users(),
  apiKeys(),
  i18n(),
  auditLabels(),
  notificationInApp(),
  notification(),
  file(),
  scheduler(),
  mail({ routes: { mail: false, mailTeam: false } }),
  // The agents work on tickets, and colleagues ask them from the ticket's own assistant: the plugin's general ✦
  // button, panel and conversation pages are left out. Its System settings › AI pages are excluded in
  // `client/runtime.ts`, as the application routes Skills, Models and Usage under Agent management itself.
  agents({ headerAction: false, panel: false, chatRoutes: false }),
  // The application routes its page itself, over its two spaces.
  knowledge({ routes: false }),
  foundation(),
  // The application routes its page itself, inside Connections, so System settings has one Connections entry.
  connections({ routes: false }),
  // The chat platforms in the order the Connections page and every list of channels show them.
  discord(),
  slack(),
  teams(),
  whatsapp(),
  feishu(),
  wechat(),
  github(),
  linear(),
  jira(),
  nocobaseStudio(),
  messaging(),
  demoMode(),
]);

export default clientPlugins;
