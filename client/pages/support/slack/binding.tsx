import type { ReactElement } from 'react';

import { ImBindingPage } from '../im-channel/binding.js';

/** Route `/settings/slack/groups/:groupId/binding`. */
export default function SlackBindingPage(): ReactElement {
  return <ImBindingPage base='supportSlack' />;
}
