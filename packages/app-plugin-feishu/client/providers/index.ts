import { lazy } from 'react';
import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { notificationChannelTypesToken } from '@nocobase/app-plugin-notification/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { FeishuMark } from '../components/mark.js';
import { FEISHU_NS, FEISHU_PLATFORM } from '../constants.js';
import { describeFeishuIdentity } from '../identity.js';

/** Adds the Feishu connection form to the Connections page, and names its notification channel on the settings page. */
export class FeishuFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-feishu/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: FEISHU_PLATFORM,
      title: { key: 'connection.title', ns: FEISHU_NS },
      description: { key: 'connection.description', ns: FEISHU_NS },
      // Loaded when the Connections page first shows it: no other page needs it.
      Form: lazy(() =>
        import('../components/connection-form.js').then((module) => ({
          default: module.FeishuConnectionForm,
        })),
      ),
      icon: FeishuMark,
      // What an application does with this connection: two-way chat, through messaging, and posting notifications.
      purposes: ['messaging', 'notifications'],
      // What each capability the server side declares lets the application do, under its switch.
      capabilityDescriptions: {
        messaging: { key: 'capabilities.messaging', ns: FEISHU_NS },
        notifications: { key: 'capabilities.notifications', ns: FEISHU_NS },
      },
      account: { key: 'connection.account', ns: FEISHU_NS },
      // The identity line on its card, from what the last test found.
      describeIdentity: describeFeishuIdentity,
      // Events arrive over the long connection; nothing is scheduled, so there are no runs to show but tests.
      runs: false,
      defaultSettings: { appId: '', domain: 'feishu' },
    });
    // The notification settings page names a channel by its type's id unless the client registers a display for it: the
    // server's label is not shown for a type that is its own message family.
    this.app.container.resolve(notificationChannelTypesToken).register({
      type: FEISHU_PLATFORM,
      title: {
        key: 'connection.title',
        ns: FEISHU_NS,
        defaultValue: 'Lark / Feishu',
      },
      icon: FeishuMark,
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  FeishuFormProvider,
];

export default serviceProviders;
