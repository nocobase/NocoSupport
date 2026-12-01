import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  message: {
    attachment: '[Attachment not synced; see the group]',
    nonText: '[A {{type}} message whose content was not synced; see the group]',
  },
};

export type FeishuResource = LocaleResource<typeof enUS>;

export default enUS;
