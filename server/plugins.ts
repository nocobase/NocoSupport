import concurrency from '@nocobase/app-plugin-concurrency/server';
import config from '@nocobase/app-plugin-config/server';
import messageBroker from '@nocobase/app-plugin-message-broker/server';
import agents from '@nocobase/app-plugin-agents/server';
import foundation from '@nocobase/app-plugin-foundation/server';
import defaultAccess from '@nocobase/app-plugin-authz-default-access/server';
import sharingRules from '@nocobase/app-plugin-authz-sharing-rules/server';
import restrictionRules from '@nocobase/app-plugin-authz-restriction-rules/server';
import apiKeys from '@nocobase/app-plugin-api-keys/server';
import authentication from '@nocobase/app-plugin-authentication/server';
import authorization from '@nocobase/app-plugin-authorization/server';
import databaseExplorer from '@nocobase/app-plugin-database-explorer/server';
import users from '@nocobase/app-plugin-users/server';
import i18n from '@nocobase/app-plugin-i18n/server';
import notification from '@nocobase/app-plugin-notification/server';
import notificationInApp from '@nocobase/app-plugin-notification-in-app/server';
import notificationProviders from '@nocobase/app-plugin-notification-providers/server';
import {
  defineServerPlugins,
  type AppServerPlugins,
} from '@nocobase/app-server/plugins';
import scheduler from '@nocobase/app-plugin-scheduler/server';
import file from '@nocobase/app-plugin-file/server';
import mail from '@nocobase/app-plugin-mail/server';
import knowledge from '@nocobase/app-plugin-knowledge/server';
import messaging from '@nocobase/app-plugin-messaging/server';
import connections from '@nocobase/app-plugin-connections/server';
import discord from '@nocobase/app-plugin-discord/server';
import feishu from '@nocobase/app-plugin-feishu/server';
import slack from '@nocobase/app-plugin-slack/server';
import teams from '@nocobase/app-plugin-teams/server';
import wechat from '@nocobase/app-plugin-wechat/server';
import whatsapp from '@nocobase/app-plugin-whatsapp/server';
import issueTracking from '@nocobase/app-plugin-issue-tracking/server';
import github from '@nocobase/app-plugin-github/server';
import linear from '@nocobase/app-plugin-linear/server';
import jira from '@nocobase/app-plugin-jira/server';
import nocobaseStudio from '@nocobase/app-plugin-nocobase-studio/server';
import demoMode from '@nocobase/app-plugin-demo-mode/server';
import approvals from '@nocobase/app-plugin-approvals/server';

const serverPlugins: AppServerPlugins = defineServerPlugins([
  concurrency,
  config,
  messageBroker,
  authentication,
  authorization,
  defaultAccess,
  sharingRules,
  restrictionRules,
  databaseExplorer,
  users,
  apiKeys,
  i18n,
  notification,
  notificationInApp,
  notificationProviders,
  file,
  scheduler,
  mail,
  agents,
  knowledge,
  foundation,
  messaging,
  connections,
  // The chat platforms in the order the Connections page and every list of channels show them.
  discord,
  slack,
  teams,
  whatsapp,
  feishu,
  wechat,
  issueTracking,
  github,
  linear,
  jira,
  nocobaseStudio,
  demoMode,
  approvals,
]);

export default serverPlugins;
