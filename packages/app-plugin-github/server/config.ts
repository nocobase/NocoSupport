import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

/** The `github` configuration section. Both members are for tests or GitHub Enterprise; GitHub's own are used without them. */
export interface GithubConfig {
  /** Where the REST API is, in place of `https://api.github.com`. */
  readonly apiUrl?: string;
  /** Where issues are seen, in place of `https://github.com`, for reading a pasted link. */
  readonly webUrl?: string;
}

/** The factory an application registers as its `github` configuration section. */
export function defineGithubConfig(): AppConfigFactory<GithubConfig> {
  return defineAppConfig<GithubConfig>({
    defaults: () => ({}),
    validate(value, context) {
      for (const key of ['apiUrl', 'webUrl'] as const)
        if (value[key] !== undefined && typeof value[key] !== 'string')
          context.error(key, 'must be a URL.');
    },
  });
}
