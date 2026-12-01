import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  message: {
    attachment: '[Attachment not synced; see the channel]',
  },
};

export type DiscordResource = LocaleResource<typeof enUS>;

export default enUS;
