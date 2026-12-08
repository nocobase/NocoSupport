import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { DefaultSlackService } from './services/slack.js';

/** The implementation behind `slackToken`, with what only this plugin's own code uses. */
export const slackInternalToken: ServiceToken<DefaultSlackService> =
  createServiceToken<DefaultSlackService>(
    '@nocobase/app-plugin-slack/internal',
  );
