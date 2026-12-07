import connections, {
  connectionTabsToken,
  type ConnectionView,
} from '@nocobase/app-plugin-connections/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ClientApplication } from '@nocobase/app-client';
import { defineClientPlugin } from '@nocobase/app-client/plugins';
import { ServiceProvider } from '@nocobase/service-provider';

import messaging, {
  MESSAGING_NS,
  MessagingChatsTab,
  messagingPlatformsToken,
} from '../../client/index.js';

const connection = {
  id: 'c1',
  platform: 'discord',
  name: 'Support',
  enabled: true,
  settings: {},
  identity: null,
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  capabilities: [],
  capabilityChecks: null,
  secretsSet: [],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
} satisfies ConnectionView;

const chats = [
  {
    id: 'row-1',
    platform: 'discord',
    connectionId: 'c1',
    chatId: 'chan-1',
    name: 'general',
    external: false,
    subject: { type: 'company', id: 'co-1' },
    messages: 5,
    threads: 2,
    waiting: 1,
    failed: 1,
    failedReplies: 0,
    lastMessageAt: '2026-12-01T00:30:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'row-2',
    platform: 'discord',
    connectionId: 'c1',
    chatId: 'chan-2',
    name: null,
    external: false,
    subject: null,
    messages: 0,
    threads: 0,
    waiting: 0,
    failed: 0,
    failedReplies: 0,
    lastMessageAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
];

/** A platform plugin that names its threads, as Discord's says Thread. */
class PlatformTermsProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = 'test-platform';
  public override boot(): Promise<void> {
    this.app.container.resolve(messagingPlatformsToken).register({
      platform: 'discord',
      thread: { key: 'thread', ns: 'test-platform' },
    });
    return Promise.resolve();
  }
}
const platformTerms = defineClientPlugin({
  packageName: 'test-platform',
  locales: {
    'en-US': () => Promise.resolve({ default: { thread: 'Forum posts' } }),
  },
  serviceProviders: [PlatformTermsProvider],
});

function render(
  editable: boolean,
  calls: ApiCall[],
  list = chats,
  named = false,
) {
  return renderWithApp(
    <MessagingChatsTab connection={connection} editable={editable} />,
    {
      namespace: MESSAGING_NS,
      plugins: named
        ? [connections(), messaging(), platformTerms()]
        : [connections(), messaging()],
      fetch: answerApi((call) => {
        calls.push(call);
        if (call.method === 'GET' && call.path === 'messaging/chats')
          return { data: list, meta: { total: list.length } };
        if (
          call.method === 'POST' &&
          call.path === 'messaging/chats/row-1/retry'
        )
          return { data: { retried: 2 } };
        return new Response(null, { status: 404 });
      }),
    },
  );
}

describe('Chats card', () => {
  it('registers itself for messaging platforms only', async () => {
    const view = await render(false, []);
    const tabs = view.app.container.resolve(connectionTabsToken);
    const form = (purposes: string[]) => ({
      id: purposes.join() || 'none',
      title: { key: 'x', ns: MESSAGING_NS },
      Form: () => null,
      purposes,
    });
    expect(tabs.for(form(['messaging'])).map((tab) => tab.id)).toEqual([
      'messaging.chats',
    ]);
    expect(tabs.for(form(['issues']))).toEqual([]);
  });

  it("lists a connection's chats with what waits or failed, and tries one again for an editor", async () => {
    const calls: ApiCall[] = [];
    const view = await render(true, calls);
    expect(await screen.findByText('general')).toBeInTheDocument();
    expect(
      calls.some(
        (call) =>
          call.path === 'messaging/chats' && call.query?.connectionId === 'c1',
      ),
    ).toBe(true);
    // A chat without a name shows as the platform's id for it.
    expect(screen.getByText('chan-2')).toBeInTheDocument();
    expect(screen.getByText('Handling failed 1')).toHaveClass(
      'text-destructive',
    );
    // Every count shows on every chat, zero included, and a zero is not marked as a failure.
    expect(screen.getAllByText('Handling failed 0')).toHaveLength(1);
    expect(screen.getAllByText(/^Waiting/)).toHaveLength(2);
    const noFailedReplies = screen.getAllByText(/^Replies failed 0$/);
    expect(noFailedReplies).toHaveLength(2);
    expect(noFailedReplies[0]).not.toHaveClass('text-destructive');
    // A platform that names nothing gets messaging's own word.
    expect(screen.getByText('Threads 2')).toBeInTheDocument();
    expect(screen.getByText('Messages 5')).toBeInTheDocument();
    // Only a chat with something owed offers to try again.
    const retry = screen.getAllByRole('button', { name: 'Try again' });
    expect(retry).toHaveLength(1);
    fireEvent.click(retry[0]!);
    await waitFor(() =>
      expect(view.toasts().map((toast) => toast.title)).toContain(
        'Sent back for handling: 2',
      ),
    );
  });

  it('calls threads what the platform calls them', async () => {
    await render(false, [], chats, true);
    expect(await screen.findByText('Forum posts 2')).toBeInTheDocument();
    expect(screen.queryByText('Threads 2')).toBeNull();
  });

  it('offers a reader no way to try again', async () => {
    await render(false, []);
    expect(await screen.findByText('general')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('says when there are no chats', async () => {
    await render(true, [], []);
    expect(
      await screen.findByText(
        'No chats yet. A chat shows here once the bot receives a message in it.',
      ),
    ).toBeInTheDocument();
  });
});
