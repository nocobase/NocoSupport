import {
  defineAppConfig,
  envBoolean,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SupportWebhooksConfig {
  /** Lets webhooks go to plain HTTP and private addresses. For development only: never in production. */
  readonly allowPrivateTargets?: boolean;
}

const supportWebhooks: AppConfigFactory<SupportWebhooksConfig> =
  defineAppConfig({
    env: {
      SUPPORT_WEBHOOKS_ALLOW_PRIVATE_TARGETS: envBoolean(
        'allowPrivateTargets',
        {
          description:
            'Lets API channel webhooks reach plain HTTP and private addresses; for local development only.',
          required: false,
        },
      ),
    },
    defaults: () => ({ allowPrivateTargets: false }),
  });

export default supportWebhooks;
