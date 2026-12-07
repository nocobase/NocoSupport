import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { WhatsappConnectionForm } from '../components/connection-form.js';
import { WhatsappMark } from '../components/mark.js';
import { WHATSAPP_NS, WHATSAPP_PLATFORM } from '../constants.js';

/** Adds the WhatsApp connection form to the Connections page. */
export class WhatsappFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-whatsapp/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: WHATSAPP_PLATFORM,
      title: { key: 'connection.title', ns: WHATSAPP_NS },
      description: { key: 'connection.description', ns: WHATSAPP_NS },
      Form: WhatsappConnectionForm,
      // Its webhook's secrets sit with the webhook's address, in the section the form places.
      webhookInForm: true,
      icon: WhatsappMark,
      // What an application does with this connection: two-way chat, through messaging.
      purposes: ['messaging'],
      defaultSettings: { phoneNumberId: '', wabaId: null },
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  WhatsappFormProvider,
];

export default serviceProviders;
