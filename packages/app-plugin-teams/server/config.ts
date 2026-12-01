import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

/** The `teams` configuration section. Every member is for tests; Microsoft's own addresses are used without them. */
export interface TeamsConfig {
  /** Where Microsoft's sign-in is, in place of its own. Also lets a service address be plain HTTP. */
  readonly loginUrl?: string;
  /** Where the keys that sign incoming activities are, in place of the Bot Framework's own. */
  readonly keysUrl?: string;
  /** The Graph API base, in place of Microsoft's own. */
  readonly graphUrl?: string;
}

/** The factory an application registers as its `teams` configuration section. */
export function defineTeamsConfig(): AppConfigFactory<TeamsConfig> {
  return defineAppConfig<TeamsConfig>({
    defaults: () => ({}),
    validate(value, context) {
      for (const key of ['loginUrl', 'keysUrl', 'graphUrl'] as const)
        if (value[key] !== undefined && typeof value[key] !== 'string')
          context.error(key, 'must be a URL.');
    },
  });
}
