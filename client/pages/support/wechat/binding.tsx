import type { ReactElement } from 'react';

import { ImBindingPage } from '../im-channel/binding.js';

/** Route `/settings/wechat/groups/:groupId/binding`. */
export default function WechatBindingPage(): ReactElement {
  return <ImBindingPage base='supportWechat' personal />;
}
