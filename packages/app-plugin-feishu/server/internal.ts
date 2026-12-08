import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { DefaultFeishuService } from './services/feishu.js';

/** The implementation behind `feishuToken`, with what only this plugin's own code uses. */
export const feishuInternalToken: ServiceToken<DefaultFeishuService> =
  createServiceToken<DefaultFeishuService>(
    '@nocobase/app-plugin-feishu/internal',
  );
