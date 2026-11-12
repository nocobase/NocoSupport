import type { ReactElement } from 'react';
import { useLocation } from 'react-router';

import { ImBindingPage } from '../im-channel/binding.js';
import { IM_GROUP_BASES, IM_GROUP_PROVIDERS } from '../im-channel/types.js';

/** Routes `/channel-groups/<channel>/groups/:groupId/binding`: a group's company, through the group's own channel. */
export default function ChannelGroupBindingPage(): ReactElement | null {
  const { pathname } = useLocation();
  const provider = IM_GROUP_PROVIDERS.find((name) =>
    pathname.includes(`/channel-groups/${name}/`),
  );
  return provider ? <ImBindingPage base={IM_GROUP_BASES[provider]} /> : null;
}
