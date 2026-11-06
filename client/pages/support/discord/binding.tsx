import type { ReactElement } from 'react';

import { ImBindingPage } from '../im-channel/binding.js';

/** Route `/settings/discord/groups/:groupId/binding`. */
export default function DiscordBindingPage(): ReactElement {
  return <ImBindingPage base='supportDiscord' />;
}
