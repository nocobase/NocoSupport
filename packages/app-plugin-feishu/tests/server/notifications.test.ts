import {
  connectionsToken,
  type ConnectionsService,
  type OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import { ServiceContainer } from '@nocobase/service-provider';
import { describe, expect, it } from 'vitest';

import { FEISHU_UNREACHABLE, FeishuApiError } from '../../server/gateway.js';
import { feishuInternalToken } from '../../server/internal.js';
import {
  FeishuNotificationChannel,
  type FeishuNotificationMessage,
} from '../../server/notifications.js';
import type { DefaultFeishuService } from '../../server/services/feishu.js';

// The `feishu` notification channel type with a stand-in gateway: what it accepts, the card it posts, and how it
// classifies what Feishu answers.

const GROUP = 'oc_0123456789abcdef0123456789abcdef';

function connection(
  id: string,
  overrides: Partial<OpenConnection> = {},
): OpenConnection {
  const now = new Date();
  return {
    id,
    platform: 'feishu',
    name: 'Feishu',
    enabled: true,
    settings: { appId: 'cli_x', domain: 'feishu' },
    identity: null,
    capabilities: ['messaging', 'notifications'],
    capabilityChecks: null,
    state: 'ok',
    lastError: null,
    checkedAt: null,
    failures: 0,
    pausedUntil: null,
    createdAt: now,
    updatedAt: now,
    secrets: { appSecret: 'secret' },
    ...overrides,
  };
}

const saved: readonly OpenConnection[] = [
  connection('bot'),
  connection('quiet', { capabilities: ['messaging'] }),
  connection('off', { enabled: false }),
  connection('discord', { platform: 'discord' }),
];

interface Posted {
  readonly chatId: string;
  readonly card: unknown;
  readonly uuid: string;
}

function channel(answer: (posted: Posted) => Promise<string>) {
  const posted: Posted[] = [];
  const container = new ServiceContainer();
  container.singleton(
    connectionsToken,
    () =>
      ({
        open: (id: string) =>
          Promise.resolve(saved.find((item) => item.id === id)),
      }) as unknown as ConnectionsService,
  );
  container.singleton(
    feishuInternalToken,
    () =>
      ({
        client: () =>
          Promise.resolve({
            sendCard: (input: Posted) => {
              posted.push(input);
              return answer(input);
            },
          }),
      }) as unknown as DefaultFeishuService,
  );
  return {
    posted,
    instance: new FeishuNotificationChannel(
      { channelName: 'feishu', container },
      { type: 'feishu' },
    ),
  };
}

async function send(
  message: FeishuNotificationMessage,
  answer: (posted: Posted) => Promise<string> = () => Promise.resolve('om_1'),
) {
  const { instance, posted } = channel(answer);
  const { message: valid, recipients } = instance.validateMessage(message);
  const prepared = await instance.prepare({
    notificationId: 'n-1',
    deliveryId: 'd-1',
    message: valid,
    recipient: recipients[0],
    signal: new AbortController().signal,
  });
  const result = await instance.send({
    message: prepared,
    notificationId: 'n-1',
    deliveryId: 'd-1',
    attemptId: 'a-1',
    deadline: new Date(Date.now() + 60_000).toISOString(),
    signal: new AbortController().signal,
  });
  return { result, posted };
}

const refused = (code: string) => () =>
  Promise.reject(new FeishuApiError(code, 'Refused.'));

describe('Feishu notification channel', () => {
  it('declares its type and accepts a complete message, one recipient, and nothing else', () => {
    expect(FeishuNotificationChannel.type).toBe('feishu');
    const { instance } = channel(() => Promise.resolve(''));
    const message = {
      connectionId: 'bot',
      chatId: GROUP,
      title: ' #12 Printer ',
      content: ' It jams. ',
      url: 'https://support.example.com/tickets/12',
      linkText: 'Open ticket',
      label: 'SLA breached',
      color: 'red' as const,
    };
    expect(instance.validateMessage(message)).toEqual({
      message: { ...message, title: '#12 Printer', content: 'It jams.' },
      recipients: [{ connectionId: 'bot', chatId: GROUP }],
    });
    expect(instance.recipientKey({ connectionId: 'bot', chatId: GROUP })).toBe(
      GROUP,
    );
    for (const wrong of [
      { ...message, chatId: '100000000000000011' },
      { ...message, color: 0xe5484d },
      { ...message, url: 'javascript:alert(1)' },
      { ...message, title: ' ' },
      { ...message, extra: true },
    ])
      expect(() => instance.validateMessage(wrong)).toThrow();
  });

  it('posts a card in the group: the title and label in the header, the text as plain text, a button to the link', async () => {
    const { result, posted } = await send({
      connectionId: 'bot',
      chatId: GROUP,
      title: '#12 Printer',
      content: '<at user_id="all"></at> **jams**',
      url: 'https://support.example.com/tickets/12',
      linkText: 'Open ticket',
      label: 'New ticket · Acme',
      color: 'blue',
    });
    expect(result).toEqual({ status: 'accepted', providerMessageId: 'om_1' });
    expect(posted).toHaveLength(1);
    expect(posted[0]!.chatId).toBe(GROUP);
    // The same delivery keeps one uuid, so a retry within the hour posts nothing more.
    expect(posted[0]!.uuid).toMatch(/^[0-9a-f]{50}$/u);
    expect(posted[0]!.card).toEqual({
      config: { wide_screen_mode: true },
      header: {
        title: { tag: 'plain_text', content: '#12 Printer' },
        subtitle: { tag: 'plain_text', content: 'New ticket · Acme' },
        template: 'blue',
      },
      elements: [
        {
          tag: 'div',
          text: {
            tag: 'plain_text',
            content: '<at user_id="all"></at> **jams**',
          },
        },
        {
          tag: 'action',
          actions: [
            {
              tag: 'button',
              text: { tag: 'plain_text', content: 'Open ticket' },
              type: 'primary',
              url: 'https://support.example.com/tickets/12',
            },
          ],
        },
      ],
    });
  });

  it('fails for good, without asking Feishu, when the connection cannot post', async () => {
    for (const [connectionId, code] of [
      ['gone', 'CONNECTION_NOT_FOUND'],
      ['quiet', 'NOTIFICATIONS_OFF'],
      ['off', 'CONNECTION_DISABLED'],
      ['discord', 'CONNECTION_NOT_FEISHU'],
    ] as const) {
      const { result, posted } = await send({
        connectionId,
        chatId: GROUP,
        title: 'Hi',
      });
      expect(posted).toEqual([]);
      expect(result).toMatchObject({
        status: 'failed',
        disposition: 'never',
        error: { code, category: 'configuration' },
      });
    }
  });

  it('classifies what Feishu answers', async () => {
    const message = { connectionId: 'bot', chatId: GROUP, title: 'Hi' };
    expect((await send(message, refused('99991400'))).result).toMatchObject({
      status: 'failed',
      disposition: 'same_provider',
      error: { code: '99991400', category: 'rate_limit' },
    });
    expect((await send(message, refused('99991663'))).result).toMatchObject({
      status: 'failed',
      disposition: 'never',
      error: { category: 'authentication' },
    });
    expect((await send(message, refused('230002'))).result).toMatchObject({
      status: 'failed',
      disposition: 'never',
      error: { code: '230002', category: 'configuration' },
    });
    expect((await send(message, refused('230099'))).result).toMatchObject({
      status: 'failed',
      error: { category: 'content' },
    });
    expect(
      (await send(message, refused(FEISHU_UNREACHABLE))).result,
    ).toMatchObject({
      status: 'submission_unknown',
      error: { code: 'UNREACHABLE', category: 'network' },
    });
  });
});
