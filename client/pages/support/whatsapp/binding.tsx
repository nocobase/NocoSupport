import type { ReactElement } from 'react';

import { ImBindingPage } from '../im-channel/binding.js';

/** Route `/settings/whatsapp/groups/:groupId/binding`. */
export default function WhatsappBindingPage(): ReactElement {
  return <ImBindingPage base='supportWhatsapp' personal />;
}
