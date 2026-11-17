import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SupportTeamsConfig {
  /** Where Microsoft's sign-in is, in place of its own: for tests. Also lets a service address be plain HTTP. */
  readonly loginUrl?: string;
  /** Where the keys that sign incoming activities are, in place of Microsoft's own: for tests. */
  readonly keysUrl?: string;
  /** Graph API base for isolated tests. */
  readonly graphUrl?: string;
}

const supportTeams: AppConfigFactory<SupportTeamsConfig> = defineAppConfig({
  defaults: () => ({}),
});

export default supportTeams;
