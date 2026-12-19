import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { registerAnswers } from './agent-answers.js';
import { registerDrafts } from './agent-drafts.js';
import { registerGroups } from './agent-groups.js';
import { registerHistory } from './agent-history.js';
import { registerInsights } from './agent-insights.js';
import { registerKnowledge } from './agent-knowledge.js';
import { registerStatistics } from './agent-statistics.js';
import { registerTranslations } from './agent-translations.js';
import { registerTriage } from './agent-triage.js';
import { registerWeekly } from './agent-weekly.js';

import type { SupportAgentService } from '../../providers/support-agents/service.js';
import { type SupportEnv } from './shared.js';
// What the agents did and proposed. A ticket's page reads its summary and suggestions here; accepting one goes through the
// ticket's ordinary update, so its SLA, timeline and webhooks stay one rule.

export function agentRunRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
  service: () => SupportAgentService,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();
  const context = {
    routes,
    database,
    root,
    authenticate,
    authorization,
    service,
  };
  registerHistory(context);
  registerStatistics(context);
  registerGroups(context);
  registerAnswers(context);
  registerWeekly(context);
  registerInsights(context);
  registerTranslations(context);
  registerTriage(context);
  registerDrafts(context);
  registerKnowledge(context);
  return routes;
}
