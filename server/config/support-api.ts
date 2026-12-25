import { defineAppConfig, envInteger } from '@nocobase/app-server/config';

export const defaultSupportApiLimits = {
  writesPerMinute: 60,
  readsPerMinute: 300,
  uploadsPerMinute: 30,
  pendingUploads: 100,
  pendingUploadMb: 500,
  failedKeysPerMinute: 30,
};

export type SupportApiConfig = Readonly<typeof defaultSupportApiLimits>;

export default defineAppConfig<SupportApiConfig>({
  defaults: defaultSupportApiLimits,
  env: {
    SUPPORT_API_WRITES_PER_MINUTE: envInteger('writesPerMinute', {
      description: 'Ticket and message requests per minute per API access.',
    }),
    SUPPORT_API_READS_PER_MINUTE: envInteger('readsPerMinute', {
      description: 'Read and download requests per minute per API access.',
    }),
    SUPPORT_API_UPLOADS_PER_MINUTE: envInteger('uploadsPerMinute', {
      description:
        'Upload requests per minute per API access or portal customer; a colleague may send four times as many.',
    }),
    SUPPORT_API_PENDING_UPLOADS: envInteger('pendingUploads', {
      description:
        'Live unattached files per API access, portal customer or colleague.',
    }),
    SUPPORT_API_PENDING_UPLOAD_MB: envInteger('pendingUploadMb', {
      description:
        'Total size in MiB of live unattached files per API access, portal customer or colleague.',
    }),
    SUPPORT_API_FAILED_KEYS_PER_MINUTE: envInteger('failedKeysPerMinute', {
      description:
        'Authentication failures per minute per connection address before answering 429.',
    }),
  },
  validate(config, context) {
    for (const field of Object.keys(
      defaultSupportApiLimits,
    ) as (keyof SupportApiConfig)[]) {
      const value = config?.[field];
      // The same upper bound fits the integer counter and keeps the bytes conversion exact.
      if (!Number.isInteger(value) || value < 1 || value > 2_147_483_647)
        context.error(field, 'Set a positive integer up to 2147483647.');
    }
  },
});
