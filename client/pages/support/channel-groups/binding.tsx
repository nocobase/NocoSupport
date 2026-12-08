import type { ReactElement } from 'react';
import { useLocation } from 'react-router';

import { ImBindingPage } from '../im-channel/binding.js';
import {
  IM_GROUP_BASES,
  IM_GROUP_PROVIDERS,
  PERSON_PROVIDERS,
} from '../im-channel/types.js';

/**
 * Routes `/channel-groups/<channel>/groups/:groupId/binding`: a group's company, through the group's own channel; a
 * person channel's customer needs their contact too.
 */
export default function ChannelGroupBindingPage(): ReactElement | null {
  const { pathname } = useLocation();
  const provider = IM_GROUP_PROVIDERS.find((name) =>
    pathname.includes(`/channel-groups/${name}/`),
  );
  return provider ? (
    <ImBindingPage
      base={IM_GROUP_BASES[provider]}
      personal={PERSON_PROVIDERS.has(provider)}
    />
  ) : null;
}
