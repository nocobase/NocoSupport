import { lazy } from 'react';
import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { messagingPlatformsToken } from '@nocobase/app-plugin-messaging/client';
import { notificationChannelTypesToken } from '@nocobase/app-plugin-notification/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { SlackMark } from '../components/mark.js';
import { SLACK_NS, SLACK_PLATFORM } from '../constants.js';
import { describeSlackIdentity } from '../identity.js';

/**
 * Adds the Slack connection form to the Connections page,
 * tells messaging what Slack calls a thread, and names its notification channel on the settings page.
 */
export class SlackFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-slack/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: SLACK_PLATFORM,
      title: { key: 'connection.title', ns: SLACK_NS },
      description: { key: 'connection.description', ns: SLACK_NS },
      // Loaded when the Connections page first shows it: no other page needs it.
      Form: lazy(() =>
        import('../components/connection-form.js').then((module) => ({
          default: module.SlackConnectionForm,
        })),
      ),
      icon: SlackMark,
      // What an application does with this connection: two-way chat, through messaging, and posting notifications.
      purposes: ['messaging', 'notifications'],
      // What each capability the server side declares lets the application do, under its switch.
      capabilityDescriptions: {
        messaging: { key: 'capabilities.messaging', ns: SLACK_NS },
        notifications: { key: 'capabilities.notifications', ns: SLACK_NS },
      },
      account: { key: 'connection.account', ns: SLACK_NS },
      // The identity line on its card, from what the last test found.
      describeIdentity: describeSlackIdentity,
      // Events arrive over Socket Mode; nothing is scheduled, so there are no runs to show but tests.
      runs: false,
      defaultSettings: {},
    });
    this.app.container.resolve(messagingPlatformsToken).register({
      platform: SLACK_PLATFORM,
      thread: { key: 'messaging.thread', ns: SLACK_NS },
    });
    // The notification settings page names a channel by its type's id unless the client registers a display for it: the
    // server's label is not shown for a type that is its own message family.
    this.app.container.resolve(notificationChannelTypesToken).register({
      type: SLACK_PLATFORM,
      title: {
        key: 'connection.title',
        ns: SLACK_NS,
        defaultValue: 'Slack',
      },
      icon: SlackMark,
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  SlackFormProvider,
];

export default serviceProviders;
