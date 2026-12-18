import { lazy } from 'react';
import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { WhatsappMark } from '../components/mark.js';
import { WHATSAPP_NS, WHATSAPP_PLATFORM } from '../constants.js';
import { describeWhatsappIdentity } from '../identity.js';

/** Adds the WhatsApp connection form to the Connections page. */
export class WhatsappFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-whatsapp/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: WHATSAPP_PLATFORM,
      title: { key: 'connection.title', ns: WHATSAPP_NS },
      description: { key: 'connection.description', ns: WHATSAPP_NS },
      // Loaded when the Connections page first shows it: no other page needs it.
      Form: lazy(() =>
        import('../components/connection-form.js').then((module) => ({
          default: module.WhatsappConnectionForm,
        })),
      ),
      // Its webhook's secrets sit with the webhook's address, in the section the form places.
      webhookInForm: true,
      icon: WhatsappMark,
      // What an application does with this connection: two-way chat, through messaging.
      purposes: ['messaging'],
      // What the one capability the server side declares lets the application do, under its switch.
      capabilityDescriptions: {
        messaging: { key: 'capabilities.messaging', ns: WHATSAPP_NS },
      },
      account: { key: 'connection.account', ns: WHATSAPP_NS },
      // The identity line on its card, from what the last test found.
      describeIdentity: describeWhatsappIdentity,
      defaultSettings: { phoneNumberId: '', wabaId: null },
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  WhatsappFormProvider,
];

export default serviceProviders;
