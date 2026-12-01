import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  message: {
    nonText: '[A {{type}} message whose content was not synced; see the group]',
  },
};

export type WechatResource = LocaleResource<typeof enUS>;

export default enUS;
