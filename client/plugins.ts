import { appEdition } from '#lib/edition';
import agentSettings from '@nocobase/app-plugin-agents/client/settings';
import config from '@nocobase/app-plugin-config/client';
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
import databaseExplorer from '@nocobase/app-plugin-database-explorer/client';
import users from '@nocobase/app-plugin-users/client/plugin';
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
import approvals from '@nocobase/app-plugin-approvals/client';

// Array order is contribution order. A plugin is enabled by appearing in this
// list; removing its entry and its import disables it.
const clientPlugins: AppClientPlugins = defineClientPlugins([
  // client/pages/auth/login.tsx shows every authenticator in use, so nothing is declared here. Once the page renders
  // fixed entries instead, name them with `signInButtons` and `signInMethods` for System settings › Authentication.
  authentication(),
  // The Roles and permissions pages list this application's pages and business objects.
  authorization({
    pageCatalog: permissionPageCatalog,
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
  // Ticket assistance has its own UI. The regular factory mounts ChatProvider even
  // with panel, headerAction and chatRoutes disabled, pulling the AI SDK into login.
  agentSettings(),
  // The application routes its page itself, over its two spaces.
  knowledge({ routes: false }),
  // System settings › Plugins, and in Community applications, Edition and support.
  foundation({ edition: appEdition }),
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
  // System settings › Appearance: the title, logos, icon, watermark and the defaults everyone starts with.
  config(),
  approvals(),
]);

export default clientPlugins;
