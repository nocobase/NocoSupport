import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

/** The `linear` configuration section. Both members are for tests; Linear's own addresses are used without them. */
export interface LinearConfig {
  /** Where the GraphQL API is, in place of `https://api.linear.app/graphql`. */
  readonly apiUrl?: string;
  /** Where issues are seen, in place of `https://linear.app`, for reading a pasted link. */
  readonly webUrl?: string;
}

/** The factory an application registers as its `linear` configuration section. */
export function defineLinearConfig(): AppConfigFactory<LinearConfig> {
  return defineAppConfig<LinearConfig>({
    defaults: () => ({}),
    validate(value, context) {
      for (const key of ['apiUrl', 'webUrl'] as const)
        if (value[key] !== undefined && typeof value[key] !== 'string')
          context.error(key, 'must be a URL.');
    },
  });
}
