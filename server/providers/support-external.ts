import { issueTrackingToken } from '@nocobase/app-plugin-issue-tracking/server';
import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
} from '@nocobase/service-provider';

import { lifecycleRuntimeToken } from './lifecycles.js';
import { SupportTaskTracking } from './support-external/service.js';
import { supportGithubToken } from './support-github.js';
import { supportJiraToken } from './support-jira.js';
import { supportLinearToken } from './support-linear.js';
import { supportStudioToken } from './support-studio.js';

export const supportTaskTrackingToken = createServiceToken<SupportTaskTracking>(
  'app/support-task-tracking',
);

/**
 * Tasks that follow an issue on GitHub, Linear, Jira or NocoBase Studio: the issue-tracking plugin keeps the links and
 * reads them again; this registers what a change to an issue means for its task.
 */
export default class SupportExternalProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-task-tracking';

  override register(): void {
    const { container } = this.app;
    container.singleton(
      supportTaskTrackingToken,
      () =>
        new SupportTaskTracking(
          container.resolve(databaseManagerToken),
          () => container.resolve(issueTrackingToken),
          () => container.resolve(lifecycleRuntimeToken),
          // Every platform a task can follow an issue on, GitHub's first.
          () => [
            container.resolve(supportGithubToken),
            container.resolve(supportLinearToken),
            container.resolve(supportJiraToken),
            container.resolve(supportStudioToken),
          ],
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    container
      .resolve(issueTrackingToken)
      .handle(container.resolve(supportTaskTrackingToken).handler());
    return Promise.resolve();
  }
}
