import { ClientApplication, toasterToken } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import {
  connectionsPageToken,
  connectionTabsToken,
} from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';
import { lazy } from 'react';

import { createToaster } from './lib/toaster.js';
import { registerSupportInbox } from './pages/inbox/register.js';

/** One of Support's cards on the Connections page, loaded with the page. */
const card = (
  name:
    'PortalCard' | 'MailCard' | 'FormCard' | 'ApiCard' | 'DocumentSourcesCard',
) =>
  lazy(() =>
    import('./pages/support/connections/cards.js').then((module) => ({
      default: module[name],
    })),
  );

// Support's sections on a connection's page, loaded with that page rather than with the application.
const ConnectionNotificationsTab = lazy(() =>
  import('./components/connection-notifications-tab.js').then((module) => ({
    default: module.ConnectionNotificationsTab,
  })),
);
const ConnectionAutoRepliesTab = lazy(() =>
  import('./components/connection-auto-replies-tab.js').then((module) => ({
    default: module.ConnectionAutoRepliesTab,
  })),
);
const ConnectionAgentReposTab = lazy(() =>
  import('./components/connection-agent-repos-tab.js').then((module) => ({
    default: module.ConnectionAgentReposTab,
  })),
);

/**
 * System settings › Connections, the Connections plugin's page, grouped by what a connection is for: where tickets come
 * from, the team chats ticket events are posted to, the systems tasks follow, and what the agents read. Beside the
 * connections each group holds, Support adds cards for what it connects that is not a connection platform. The group ids
 * are the anchors old links use (`pages/support/connections/legacy.tsx`).
 */
function registerConnectionGroups(app: ClientApplication): void {
  const page = app.container.resolve(connectionsPageToken);
  const title = (key: string) => ({ key, ns: 'nocosupport' });
  page.addGroup({
    id: 'channels',
    title: title('connections.groups.channels.title'),
    description: title('connections.groups.channels.description'),
    purposes: ['messaging'],
  });
  page.addGroup({
    id: 'notifications',
    title: title('connections.groups.notifications.title'),
    description: title('connections.groups.notifications.description'),
    purposes: ['notifications'],
  });
  page.addGroup({
    id: 'tasks',
    title: title('connections.groups.tasks.title'),
    description: title('connections.groups.tasks.description'),
    purposes: ['issues', 'pullRequests'],
  });
  page.addGroup({
    id: 'agent-read',
    title: title('connections.groups.agentRead.title'),
    description: title('connections.groups.agentRead.description'),
    purposes: ['code'],
  });
  // The portal, mailboxes and the web form before the chat platforms, the API after them.
  page.addCard({
    id: 'nocosupport.portal',
    group: 'channels',
    position: 'start',
    Component: card('PortalCard'),
  });
  page.addCard({
    id: 'nocosupport.mail',
    group: 'channels',
    position: 'start',
    Component: card('MailCard'),
  });
  page.addCard({
    id: 'nocosupport.form',
    group: 'channels',
    position: 'start',
    Component: card('FormCard'),
  });
  page.addCard({
    id: 'nocosupport.api',
    group: 'channels',
    Component: card('ApiCard'),
  });
  page.addCard({
    id: 'nocosupport.documentSources',
    group: 'agent-read',
    Component: card('DocumentSourcesCard'),
  });
}

export class DefaultClientServiceProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = 'nocosupport/client';
  private previousDocumentTitle: string | undefined;

  public override register(): void {
    // What plugins and pages report through useToaster() reaches the Toaster in client/react-providers.ts from here.
    this.app.container.instance(toasterToken, createToaster());
  }

  public override boot(): Promise<void> {
    const configuredTitle = this.app.config.get<unknown>('app.title');
    const title =
      typeof configuredTitle === 'string' && configuredTitle.trim()
        ? configuredTitle.trim()
        : 'NocoSupport';
    this.previousDocumentTitle = document.title;
    document.title = title;
    // The support notifications in the in-app plugin's inbox page and header button.
    registerSupportInbox(this.app.container);
    // The cards and groups below are the Connections plugin's; an application started without it, such as a test of
    // the shell alone, has neither.
    if (!this.app.container.has(connectionTabsToken)) return Promise.resolve();
    const tabs = this.app.container.resolve(connectionTabsToken);
    // A Notifications card on the page of a connection that posts notifications, beside the messaging plugin's Chats
    // card: neither the Connections plugin nor the notification plugin offers one (see the component).
    tabs.register({
      id: 'nocosupport.notifications',
      title: { key: 'connectionNotifications.title', ns: 'nocosupport' },
      purposes: ['notifications'],
      Component: ConnectionNotificationsTab,
    });
    // What Support's bot says by itself on a chat platform, edited on the platform's own page before the Connections
    // page opened the connection's page instead (see the component).
    tabs.register({
      id: 'nocosupport.autoReplies',
      title: { key: 'imChannel.autoReplies.title', ns: 'nocosupport' },
      purposes: ['messaging'],
      Component: ConnectionAutoRepliesTab,
    });
    // The repositories the agents read through Support's GitHub connection, on that connection's page (see the
    // component).
    tabs.register({
      id: 'nocosupport.agentRepos',
      title: { key: 'github.purposes.agentRead.title', ns: 'nocosupport' },
      purposes: ['code', 'issues', 'pullRequests'],
      Component: ConnectionAgentReposTab,
    });
    registerConnectionGroups(this.app);
    return Promise.resolve();
  }

  public override shutdown(): Promise<void> {
    if (this.previousDocumentTitle !== undefined) {
      document.title = this.previousDocumentTitle;
    }
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  DefaultClientServiceProvider,
];

export default serviceProviders;
