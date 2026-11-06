import type { ReactElement } from 'react';

import { ImBindingPage } from '../im-channel/binding.js';

/** Route `/settings/feishu/groups/:groupId/binding`. */
export default function FeishuBindingPage(): ReactElement {
  return <ImBindingPage base='supportFeishu' />;
}
