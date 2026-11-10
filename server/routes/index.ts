import type { Application } from '@nocobase/app-server/application';
import type { AppRouteContribution } from '@nocobase/app-server/router';

import {
  fileContentGuardRoutes,
  fileGuardRoutes,
  fileRepositoryRoutes,
} from './files.js';
import { githubWebhookRoutes } from './support/github.js';
import { jiraWebhookRoutes } from './support/jira.js';
import { linearWebhookRoutes } from './support/linear.js';
import { supportMailRoutes } from './support/mail.js';
import { supportMailServerRoutes } from './support/mail-servers.js';
import { supportWebFormRoutes } from './support/web-form.js';
import { supportRoutes } from './support/index.js';
import { teamsWebhookRoutes } from './support/teams.js';
import { wechatWebhookRoutes } from './support/wechat.js';
import { whatsappWebhookRoutes } from './support/whatsapp.js';

// The file guards come before the File Repository's routes: they authenticate and authorize the same paths first.
const routes: readonly AppRouteContribution<Application>[] = [
  supportRoutes,
  supportMailRoutes,
  supportMailServerRoutes,
  supportWebFormRoutes,
  whatsappWebhookRoutes,
  githubWebhookRoutes,
  linearWebhookRoutes,
  jiraWebhookRoutes,
  teamsWebhookRoutes,
  wechatWebhookRoutes,
  fileGuardRoutes,
  fileContentGuardRoutes,
  ...(fileRepositoryRoutes as readonly AppRouteContribution<Application>[]),
];

export default routes;
