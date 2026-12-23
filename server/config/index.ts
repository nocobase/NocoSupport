import { defineApprovalsConfig } from '@nocobase/app-plugin-approvals/server';
import { defineAuditConfig, type AuditConfig } from '@nocobase/audit';
import agents from './agents.js';
import apiKeys from './api-keys.js';
import mailers from './mailers.js';
import {
  defaultAppConfigs,
  type AppConfigFactory,
} from '@nocobase/app-server/config';
import auth from './auth.js';
import authorization from './authorization.js';
import notification from './notification.js';
import mail from './mail.js';
import secrets from './secrets.js';
// Application change: which sites may embed the application (`server/support/security-headers.ts`).
import security from './security.js';
import session from './session.js';
import server from './server.js';
import spa from './spa.js';
import logging from './logging.js';
import drive from './drive.js';
import concurrency from './concurrency.js';
import queue from './queue.js';
import messageBroker from './message-broker.js';
import jobs from './jobs.js';
import scheduler from './scheduler.js';
import caching from './caching.js';
import realtime from './realtime.js';
import i18n from './i18n.js';
import client from './client.js';
import config from './config-store.js';
import app from './app.js';
import api from './api.js';
import database from './database.js';
import snowflake from './snowflake.js';
import users from './users.js';
// Application change: Support keeps the Knowledge plugin, which the template no longer registers.
import knowledge from './knowledge.js';
import feishu from './feishu.js';
import connections from './connections.js';
import github from './github.js';
import linear from './linear.js';
import slack from './slack.js';
import supportWebhooks from './support-webhooks.js';
import supportApi from './support-api.js';
import whatsapp from './whatsapp.js';
import discord from './discord.js';
import teams from './teams.js';
import wechat from './wechat.js';
import supportEvals from './support-evals.js';
import demoMode from './demo-mode.js';

const audit = defineAuditConfig();
// The approvals plugin (Community): Support's business approval is delivered from `approvals/` (`.agents/rules/approvals.md`).
const approvals: ReturnType<typeof defineApprovalsConfig> =
  defineApprovalsConfig();

const defaultConfigs: AppConfigFactory<{
  agents: ReturnType<typeof agents>;
  apiKeys: ReturnType<typeof apiKeys>;
  mailers: ReturnType<typeof mailers>;
  auth: ReturnType<typeof auth>;
  authorization: ReturnType<typeof authorization>;
  notification: ReturnType<typeof notification>;
  mail: ReturnType<typeof mail>;
  secrets: ReturnType<typeof secrets>;
  security: ReturnType<typeof security>;
  session: ReturnType<typeof session>;
  server: ReturnType<typeof server>;
  spa: ReturnType<typeof spa>;
  logging: ReturnType<typeof logging>;
  drive: ReturnType<typeof drive>;
  concurrency: ReturnType<typeof concurrency>;
  queue: ReturnType<typeof queue>;
  messageBroker: ReturnType<typeof messageBroker>;
  jobs: ReturnType<typeof jobs>;
  scheduler: ReturnType<typeof scheduler>;
  caching: ReturnType<typeof caching>;
  realtime: ReturnType<typeof realtime>;
  i18n: ReturnType<typeof i18n>;
  client: ReturnType<typeof client>;
  config: ReturnType<typeof config>;
  app: ReturnType<typeof app>;
  api: ReturnType<typeof api>;
  audit: AuditConfig;
  database: ReturnType<typeof database>;
  snowflake: ReturnType<typeof snowflake>;
  users: ReturnType<typeof users>;
  knowledge: ReturnType<typeof knowledge>;
  feishu: ReturnType<typeof feishu>;
  connections: ReturnType<typeof connections>;
  github: ReturnType<typeof github>;
  linear: ReturnType<typeof linear>;
  slack: ReturnType<typeof slack>;
  whatsapp: ReturnType<typeof whatsapp>;
  discord: ReturnType<typeof discord>;
  teams: ReturnType<typeof teams>;
  wechat: ReturnType<typeof wechat>;
  supportWebhooks: ReturnType<typeof supportWebhooks>;
  supportApi: ReturnType<typeof supportApi>;
  supportEvals: ReturnType<typeof supportEvals>;
  demoMode: ReturnType<typeof demoMode>;
  approvals: ReturnType<typeof approvals>;
}> = defaultAppConfigs({
  agents,
  apiKeys,
  mailers,
  auth,
  authorization,
  notification,
  mail,
  secrets,
  security,
  session,
  server,
  spa,
  logging,
  drive,
  concurrency,
  queue,
  messageBroker,
  jobs,
  scheduler,
  caching,
  realtime,
  i18n,
  client,
  config,
  app,
  api,
  audit,
  database,
  snowflake,
  users,
  knowledge,
  feishu,
  connections,
  github,
  linear,
  slack,
  whatsapp,
  discord,
  teams,
  wechat,
  supportWebhooks,
  supportApi,
  supportEvals,
  demoMode,
  approvals,
});

export default defaultConfigs;
