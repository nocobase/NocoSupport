import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import type { Application } from '@nocobase/app-server/application';
import { jobExecutorServiceToken } from '@nocobase/app-server/jobs';
import { loggingToken } from '@nocobase/app-server/logging';
import { databaseManagerToken } from '@nocobase/db';
import type { ScheduleExecutor } from '@nocobase/jobs';
import {
  createServiceToken,
  ServiceProvider,
} from '@nocobase/service-provider';

import {
  ASSISTANT_SOURCE,
  configureAssistant,
} from './support-agents/assistant.js';
import { supportGithubToken } from './support-github.js';
import { supportJiraToken } from './support-jira.js';
import { supportLinearToken } from './support-linear.js';
import { supportStudioToken } from './support-studio.js';
import { supportMailToken } from './support-mail.js';
import { ImChannelService } from './support-im/service.js';
import { SupportAgentService } from './support-agents/service.js';
import { EvalJobs } from './support-agents/eval-jobs.js';
import { provisionSkills } from './support-agents/skills.js';

export const supportAgentsToken =
  createServiceToken<SupportAgentService>('app/support-agents');
/** The evaluations started from the Evaluations page, queued and running (`support-agents/eval-jobs.ts`). */
export const supportEvalJobsToken = createServiceToken<EvalJobs>(
  'app/support-eval-jobs',
);

const DRAIN_EVERY_MS = 10_000;
const GROUP_CHECK_EVERY_MS = 5 * 60_000;

/** Carries out the agents' queued work on a short schedule; see `.agents/rules/agent-runs.md`. */
export default class SupportAgentsProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-agents';
  private schedule?: ScheduleExecutor;
  private evaluationStarted = false;

  override register(): void {
    this.app.container.singleton(
      supportAgentsToken,
      () =>
        new SupportAgentService(
          this.app.container.resolve(databaseManagerToken),
          () => this.app.container.resolve(agentsToken).models.gateway,
          this.app.container.resolve(loggingToken).getLogger('support-agents'),
          () => this.app.container.resolve(knowledgeToken),
          () => this.app.container.resolve(supportMailToken),
          () => this.app.container.resolve(agentsToken).skills,
          () => this.app.container.resolve(authorizationToken),
          () => this.app.publicBasePath,
          () => this.app.container.resolve(supportGithubToken),
        ),
    );
    this.app.container.singleton(
      supportEvalJobsToken,
      () =>
        new EvalJobs(
          this.app.container.resolve(databaseManagerToken),
          () => this.app.container.resolve(agentsToken),
          this.app.container.resolve(loggingToken).getLogger('support-evals'),
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    const agents = container.resolve(agentsToken);
    agents.conversations.sources.register({
      key: ASSISTANT_SOURCE,
      title: { key: 'supportAgents.assistantSource', ns: 'app' },
    });
    configureAssistant(
      agents.onlineAgent,
      container.resolve(databaseManagerToken),
      () => container.resolve(knowledgeToken),
      () => agents.skills,
      () => container.resolve(supportGithubToken),
      // As the task routes list them, GitHub's first, for an issue the assistant drafts.
      () => [
        container.resolve(supportGithubToken),
        container.resolve(supportLinearToken),
        container.resolve(supportJiraToken),
        container.resolve(supportStudioToken),
      ],
    );
    // An acknowledgement goes in the text kept for the customer's language, found here (the mail depends on nothing
    // here).
    container
      .resolve(supportMailToken)
      .languageAcknowledgementsWith((ticketId) =>
        container.resolve(supportAgentsToken).acknowledgementLanguage(ticketId),
      );
    // So does a group channel's, as it is sent.
    ImChannelService.languageAcknowledgementsWith((ticketId) =>
      container.resolve(supportAgentsToken).acknowledgementLanguage(ticketId),
    );
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportAgentsToken);
    // The methods into the skill library, where people read and edit them; never in the way of starting.
    const logger = this.app.container
      .resolve(loggingToken)
      .getLogger('support-agents');
    await provisionSkills(
      this.app.container.resolve(agentsToken).skills,
      this.app.container.resolve(databaseManagerToken).connection(),
      (message, details) => logger.warn(details, message),
    ).catch((error: unknown) =>
      logger.warn(
        { error: error instanceof Error ? error.message : String(error) },
        'The support skills could not be put into the skill library.',
      ),
    );
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-agents');
    await this.schedule.addJob({
      name: 'drain',
      options: { every: DRAIN_EVERY_MS },
      payload: {},
      execute: async () => {
        await service.drain();
      },
    });
    // Whether the open tickets are due to be read for one problem from several customers; `queueGrouping` decides.
    await this.schedule.addJob({
      name: 'group',
      options: { every: GROUP_CHECK_EVERY_MS },
      payload: {},
      execute: async () => {
        await service.group();
      },
    });
    // Whether replies are due to be sampled for review; `queueReviews` decides.
    await this.schedule.addJob({
      name: 'review',
      options: { every: GROUP_CHECK_EVERY_MS },
      payload: {},
      execute: async () => {
        await service.review();
      },
    });
    // Whether the week is due to be summed up; `queueInsight` decides.
    await this.schedule.addJob({
      name: 'insight',
      options: { every: GROUP_CHECK_EVERY_MS },
      payload: {},
      execute: async () => {
        await service.summarize();
      },
    });
    await this.schedule.setup();
    const evaluation = this.app.config.get<string>('supportEvals.onStart');
    if (evaluation && evaluation !== 'off' && !this.evaluationStarted) {
      this.evaluationStarted = true;
      // Evaluation-only modules stay out of normal startup. Never block serving on model calls.
      void import('./support-agents/eval-startup.js')
        .then(({ StartupEvaluation }) =>
          new StartupEvaluation().start(evaluation, {
            agents: this.app.container.resolve(agentsToken),
            connection: this.app.container
              .resolve(databaseManagerToken)
              .connection(),
            log: (data, event) => logger.info(data, event),
            diagnosticsDir: this.app.paths.storage('eval-diagnostics'),
          }),
        )
        .catch(() =>
          logger.warn({ status: 'unverified' }, 'support-eval-failed'),
        );
    }
  }

  // Whatever is running keeps its lease and is taken up again after a restart.
  override async shutdown(): Promise<void> {
    await this.schedule?.shutdown();
  }
}
