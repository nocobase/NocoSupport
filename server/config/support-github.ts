import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SupportGithubConfig {
  /** Where the API is, in place of GitHub's own: for tests, or GitHub Enterprise. */
  readonly apiUrl?: string;
  /** Where issues are seen, for reading a pasted link: for tests, or GitHub Enterprise. */
  readonly webUrl?: string;
}

const supportGithub: AppConfigFactory<SupportGithubConfig> = defineAppConfig({
  env: {},
  defaults: () => ({}),
});

export default supportGithub;
