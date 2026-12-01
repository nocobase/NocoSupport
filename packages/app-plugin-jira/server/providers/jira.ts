import { connectionPlatformsToken } from '@nocobase/app-plugin-connections/server';
import { issueTrackingToken } from '@nocobase/app-plugin-issue-tracking/server';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import { DefaultJiraService } from '../services/jira.js';
import { jiraToken } from '../tokens.js';

/** The implementation behind `jiraToken`, with what only this plugin's provider uses. */
export const jiraInternalToken: ServiceToken<DefaultJiraService> =
  createServiceToken<DefaultJiraService>('@nocobase/app-plugin-jira/internal');

export class JiraProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-jira';

  public override register(): void {
    const { container } = this.app;
    container.singleton(
      jiraInternalToken,
      (resolver) =>
        new DefaultJiraService({
          issueTracking: () => resolver.resolve(issueTrackingToken),
          logger: resolver.resolve(loggingToken).getLogger('jira'),
        }),
    );
    container.singleton(jiraToken, (resolver) =>
      resolver.resolve(jiraInternalToken),
    );
  }

  public override boot(): Promise<void> {
    const service = this.app.container.resolve(jiraInternalToken);
    this.app.container
      .resolve(connectionPlatformsToken)
      .register(service.platform());
    this.app.container.resolve(issueTrackingToken).addTracker(service.tracker);
    return Promise.resolve();
  }
}
