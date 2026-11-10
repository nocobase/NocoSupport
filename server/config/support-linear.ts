import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SupportLinearConfig {
  /** Where the GraphQL API is, in place of Linear's own: for tests. */
  readonly apiUrl?: string;
  /** Where issues are seen, for reading a pasted link: for tests. */
  readonly webUrl?: string;
}

const supportLinear: AppConfigFactory<SupportLinearConfig> = defineAppConfig({
  env: {},
  defaults: () => ({}),
});

export default supportLinear;
