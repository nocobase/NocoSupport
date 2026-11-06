import type { ReactElement } from 'react';

import { ImBindingPage } from '../im-channel/binding.js';

/** Route `/settings/teams/groups/:groupId/binding`. */
export default function TeamsBindingPage(): ReactElement {
  return <ImBindingPage base='supportTeams' />;
}
