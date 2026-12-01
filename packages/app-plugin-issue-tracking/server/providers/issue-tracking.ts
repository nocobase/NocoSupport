import { connectionsToken } from '@nocobase/app-plugin-connections/server';
import { jobExecutorServiceToken } from '@nocobase/app-server/jobs';
import { loggingToken } from '@nocobase/app-server/logging';
import { databaseManagerToken } from '@nocobase/db';
import {
  ServiceProvider,
  type ServiceContainer,
  type ServiceToken,
} from '@nocobase/service-provider';

import { DefaultIssueTrackingService } from '../services/issue-tracking.js';
import { issueTrackingToken } from '../tokens.js';

export interface IssueTrackingProviderApplication {
  readonly container: ServiceContainer;
}

/** How often the schedule looks for links due on every connection. */
export const ISSUE_SYNC_EVERY_MS = 60_000;

type Jobs =
  typeof jobExecutorServiceToken extends ServiceToken<infer T> ? T : never;
type Schedule = ReturnType<Jobs['getScheduleExecutor']>;

export class IssueTrackingProvider extends ServiceProvider<IssueTrackingProviderApplication> {
  public readonly name: string = '@nocobase/app-plugin-issue-tracking';
  private schedule?: Schedule;

  public override register(): void {
    const { container } = this.app;
    container.singleton(
      issueTrackingToken,
      () =>
        new DefaultIssueTrackingService({
          connection: () =>
            container.resolve(databaseManagerToken).connection(),
          connections: () => container.resolve(connectionsToken),
          logger: container.resolve(loggingToken).getLogger('issue-tracking'),
        }),
    );
  }

  public override async start(): Promise<void> {
    const service = this.app.container.resolve(issueTrackingToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app-plugin-issue-tracking');
    await this.schedule.addJob({
      name: 'sync',
      options: { every: ISSUE_SYNC_EVERY_MS },
      payload: {},
      execute: () => service.syncAll(),
    });
    await this.schedule.setup();
  }

  public override async shutdown(): Promise<void> {
    await this.schedule?.shutdown();
  }
}
