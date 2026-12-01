import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

/** The `whatsapp` configuration section. */
export interface WhatsappConfig {
  /** Where the Graph API is, in place of Meta's own (`https://graph.facebook.com/v25.0`): for tests. */
  readonly graphBase?: string;
  /** Copies every connection's templates from Meta this often; on by default, hourly. 0 turns it off. */
  readonly templateSyncMinutes?: number;
}

/** The factory an application registers as its `whatsapp` configuration section. */
export function defineWhatsappConfig(): AppConfigFactory<WhatsappConfig> {
  return defineAppConfig<WhatsappConfig>({
    defaults: () => ({ templateSyncMinutes: 60 }),
    validate(value, context) {
      if (value.graphBase !== undefined && typeof value.graphBase !== 'string')
        context.error('graphBase', 'must be a URL.');
      if (
        value.templateSyncMinutes !== undefined &&
        (typeof value.templateSyncMinutes !== 'number' ||
          value.templateSyncMinutes < 0)
      )
        context.error('templateSyncMinutes', 'must be 0 or more minutes.');
    },
  });
}
