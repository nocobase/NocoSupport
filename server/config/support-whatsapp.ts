import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SupportWhatsappConfig {
  /** Where the Graph API is, in place of Meta's own: for tests. */
  readonly graphBase?: string;
}

const supportWhatsapp: AppConfigFactory<SupportWhatsappConfig> =
  defineAppConfig({ defaults: () => ({}) });

export default supportWhatsapp;
