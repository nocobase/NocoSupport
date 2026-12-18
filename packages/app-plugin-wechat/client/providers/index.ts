import { lazy } from 'react';
import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { WecomMark } from '../components/mark.js';
import { WECHAT_NS, WECHAT_PLATFORM } from '../constants.js';
import { describeWechatIdentity } from '../identity.js';

/** Adds the WeCom connection form to the Connections page. */
export class WechatFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-wechat/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: WECHAT_PLATFORM,
      title: { key: 'connection.title', ns: WECHAT_NS },
      description: { key: 'connection.description', ns: WECHAT_NS },
      // Loaded when the Connections page first shows it: no other page needs it.
      Form: lazy(() =>
        import('../components/connection-form.js').then((module) => ({
          default: module.WechatConnectionForm,
        })),
      ),
      // Its webhook's secrets sit with the webhook's address, in the section the form places.
      webhookInForm: true,
      icon: WecomMark,
      // What an application does with this connection: two-way chat, through messaging.
      purposes: ['messaging'],
      // What the one capability the server side declares lets the application do, under its switch.
      capabilityDescriptions: {
        messaging: { key: 'capabilities.messaging', ns: WECHAT_NS },
      },
      account: { key: 'connection.account', ns: WECHAT_NS },
      // The identity line on its card, from what the last test found.
      describeIdentity: describeWechatIdentity,
      defaultSettings: { corpId: '' },
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  WechatFormProvider,
];

export default serviceProviders;
