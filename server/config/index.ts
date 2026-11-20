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
import session from './session.js';
import server from './server.js';
import spa from './spa.js';
import logging from './logging.js';
import drive from './drive.js';
import concurrency from './concurrency.js';
import queue from './queue.js';
import jobs from './jobs.js';
import scheduler from './scheduler.js';
import caching from './caching.js';
import realtime from './realtime.js';
import i18n from './i18n.js';
import app from './app.js';
import api from './api.js';
import database from './database.js';
import snowflake from './snowflake.js';
import users from './users.js';
import knowledge from './knowledge.js';
import supportFeishu from './support-feishu.js';
import supportGithub from './support-github.js';
import supportLinear from './support-linear.js';
import supportSlack from './support-slack.js';
import supportWebhooks from './support-webhooks.js';
import supportApi from './support-api.js';
import supportWhatsapp from './support-whatsapp.js';
import supportDiscord from './support-discord.js';
import supportTeams from './support-teams.js';
import supportWechat from './support-wechat.js';
import foundation from './foundation.js';
import supportEvals from './support-evals.js';

const defaultConfigs: AppConfigFactory<{
  mailers: ReturnType<typeof mailers>;
  auth: ReturnType<typeof auth>;
  authorization: ReturnType<typeof authorization>;
  notification: ReturnType<typeof notification>;
  mail: ReturnType<typeof mail>;
  secrets: ReturnType<typeof secrets>;
  session: ReturnType<typeof session>;
  server: ReturnType<typeof server>;
  spa: ReturnType<typeof spa>;
  logging: ReturnType<typeof logging>;
  drive: ReturnType<typeof drive>;
  concurrency: ReturnType<typeof concurrency>;
  queue: ReturnType<typeof queue>;
  jobs: ReturnType<typeof jobs>;
  scheduler: ReturnType<typeof scheduler>;
  caching: ReturnType<typeof caching>;
  realtime: ReturnType<typeof realtime>;
  i18n: ReturnType<typeof i18n>;
  app: ReturnType<typeof app>;
  api: ReturnType<typeof api>;
  database: ReturnType<typeof database>;
  snowflake: ReturnType<typeof snowflake>;
  users: ReturnType<typeof users>;
  knowledge: ReturnType<typeof knowledge>;
  supportFeishu: ReturnType<typeof supportFeishu>;
  supportGithub: ReturnType<typeof supportGithub>;
  supportLinear: ReturnType<typeof supportLinear>;
  supportSlack: ReturnType<typeof supportSlack>;
  supportWhatsapp: ReturnType<typeof supportWhatsapp>;
  supportDiscord: ReturnType<typeof supportDiscord>;
  supportTeams: ReturnType<typeof supportTeams>;
  supportWechat: ReturnType<typeof supportWechat>;
  supportWebhooks: ReturnType<typeof supportWebhooks>;
  supportApi: ReturnType<typeof supportApi>;
  foundation: ReturnType<typeof foundation>;
  supportEvals: ReturnType<typeof supportEvals>;
}> = defaultAppConfigs({
  mailers,
  auth,
  authorization,
  notification,
  mail,
  secrets,
  session,
  server,
  spa,
  logging,
  drive,
  concurrency,
  queue,
  jobs,
  scheduler,
  caching,
  realtime,
  i18n,
  app,
  api,
  database,
  snowflake,
  users,
  knowledge,
  supportFeishu,
  supportGithub,
  supportLinear,
  supportSlack,
  supportWhatsapp,
  supportDiscord,
  supportTeams,
  supportWechat,
  supportWebhooks,
  supportApi,
  foundation,
  supportEvals,
});

export default defaultConfigs;
