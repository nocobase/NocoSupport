import {
  connectionsToken,
  type ConnectionsService,
  type OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import { ServiceContainer } from '@nocobase/service-provider';
import { describe, expect, it } from 'vitest';

import { SLACK_UNREACHABLE, SlackApiError } from '../../server/gateway.js';
import { slackInternalToken } from '../../server/internal.js';
import {
  SlackNotificationChannel,
  type SlackNotificationMessage,
} from '../../server/notifications.js';
import type { DefaultSlackService } from '../../server/services/slack.js';

// The `slack` notification channel type with a stand-in gateway: what it accepts, the message it posts, and how it
// classifies what Slack answers.

const CHANNEL = 'C0123456789';

function connection(
  id: string,
  overrides: Partial<OpenConnection> = {},
): OpenConnection {
  const now = new Date();
  return {
    id,
    platform: 'slack',
    name: 'Slack',
    enabled: true,
    settings: {},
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
    secrets: { botToken: 'xoxb-good', appToken: 'xapp-good' },
    ...overrides,
  };
}

const saved: readonly OpenConnection[] = [
  connection('bot'),
  connection('quiet', { capabilities: ['messaging'] }),
  connection('off', { enabled: false }),
  connection('feishu', { platform: 'feishu' }),
];

interface Posted {
  readonly channel: string;
  readonly text: string;
  readonly blocks: readonly unknown[];
  readonly color?: string;
}

function channel(
  answer: (posted: Posted, signal: AbortSignal) => Promise<string>,
) {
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
    slackInternalToken,
    () =>
      ({
        client: () =>
          Promise.resolve({
            notify: (input: Posted, signal: AbortSignal) => {
              posted.push(input);
              return answer(input, signal);
            },
          }),
      }) as unknown as DefaultSlackService,
  );
  return {
    posted,
    instance: new SlackNotificationChannel(
      { channelName: 'slack', container },
      { type: 'slack' },
    ),
  };
}

async function send(
  message: SlackNotificationMessage,
  answer: (posted: Posted, signal: AbortSignal) => Promise<string> = () =>
    Promise.resolve('1700000000.000100'),
  signal = new AbortController().signal,
) {
  const { instance, posted } = channel(answer);
  const { message: valid, recipients } = instance.validateMessage(message);
  const prepared = await instance.prepare({
    notificationId: 'n-1',
    deliveryId: 'd-1',
    message: valid,
    recipient: recipients[0]!,
    signal: new AbortController().signal,
  });
  const result = await instance.send({
    message: prepared,
    notificationId: 'n-1',
    deliveryId: 'd-1',
    attemptId: 'a-1',
    deadline: new Date(Date.now() + 60_000).toISOString(),
    signal,
  });
  return { result, posted };
}

const refused = (code: string) => () =>
  Promise.reject(new SlackApiError(code, code));

const plain = (text: string) => ({ type: 'plain_text', text, emoji: false });

describe('Slack notification channel', () => {
  it('skips canceled posts and treats cancellation during a post as unknown', async () => {
    const message = {
      connectionId: 'bot',
      channelId: CHANNEL,
      title: 'Update',
    };
    const controller = new AbortController();
    const pending = await send(
      message,
      (_, signal) => {
        controller.abort();
        return Promise.reject(signal.reason);
      },
      controller.signal,
    );
    expect(pending.posted).toHaveLength(1);
    const canceled = await send(message, undefined, controller.signal);
    expect(canceled.posted).toHaveLength(0);
    for (const { result } of [pending, canceled])
      expect(result).toMatchObject({
        status: 'submission_unknown',
        error: { code: 'ABORTED', category: 'timeout' },
      });
  });

  it('declares its type and accepts a complete message, one recipient, and nothing else', () => {
    expect(SlackNotificationChannel.type).toBe('slack');
    const { instance } = channel(() => Promise.resolve(''));
    const message = {
      connectionId: 'bot',
      channelId: CHANNEL,
      title: ' #12 Printer ',
      content: ' It jams. ',
      url: 'https://support.example.com/tickets/12',
      linkText: 'Open ticket',
      label: 'SLA breached',
      color: '#e5484d',
    };
    expect(instance.validateMessage(message)).toEqual({
      message: { ...message, title: '#12 Printer', content: 'It jams.' },
      recipients: [{ connectionId: 'bot', channelId: CHANNEL }],
    });
    expect(
      instance.recipientKey({ connectionId: 'bot', channelId: CHANNEL }),
    ).toBe(CHANNEL);
    for (const wrong of [
      { ...message, channelId: '100000000000000011' },
      { ...message, channelId: 'oc_abc' },
      { ...message, color: 'red' },
      { ...message, url: 'javascript:alert(1)' },
      { ...message, title: ' ' },
      { ...message, extra: true },
    ])
      expect(() => instance.validateMessage(wrong)).toThrow();
  });

  it('posts in the channel: the label above the heading, the text as plain text, a button to the link, the color as its bar', async () => {
    const { result, posted } = await send({
      connectionId: 'bot',
      channelId: CHANNEL,
      title: '#12 <!channel> Printer',
      content: '<!here> *jams*',
      url: 'https://support.example.com/tickets/12',
      linkText: 'Open ticket',
      label: 'New ticket · Acme',
      color: '#3e63dd',
    });
    expect(result).toEqual({
      status: 'accepted',
      providerMessageId: '1700000000.000100',
    });
    expect(posted).toEqual([
      {
        channel: CHANNEL,
        // What a notification says is read as markup, so it is escaped and mentions nobody.
        text: '#12 &lt;!channel&gt; Printer',
        color: '#3e63dd',
        blocks: [
          { type: 'context', elements: [plain('New ticket · Acme')] },
          { type: 'header', text: plain('#12 <!channel> Printer') },
          { type: 'section', text: plain('<!here> *jams*') },
          {
            type: 'actions',
            elements: [
              {
                type: 'button',
                text: plain('Open ticket'),
                url: 'https://support.example.com/tickets/12',
                style: 'primary',
              },
            ],
          },
        ],
      },
    ]);
  });

  it('fails for good, without asking Slack, when the connection cannot post', async () => {
    for (const [connectionId, code] of [
      ['gone', 'CONNECTION_NOT_FOUND'],
      ['quiet', 'NOTIFICATIONS_OFF'],
      ['off', 'CONNECTION_DISABLED'],
      ['feishu', 'CONNECTION_NOT_SLACK'],
    ] as const) {
      const { result, posted } = await send({
        connectionId,
        channelId: CHANNEL,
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

  it('classifies what Slack answers', async () => {
    const message = { connectionId: 'bot', channelId: CHANNEL, title: 'Hi' };
    expect((await send(message, refused('ratelimited'))).result).toMatchObject({
      status: 'failed',
      disposition: 'same_provider',
      error: { code: 'ratelimited', category: 'rate_limit' },
    });
    expect((await send(message, refused('invalid_auth'))).result).toMatchObject(
      {
        status: 'failed',
        disposition: 'never',
        error: { category: 'authentication' },
      },
    );
    expect(
      (await send(message, refused('not_in_channel'))).result,
    ).toMatchObject({
      status: 'failed',
      disposition: 'never',
      error: { code: 'not_in_channel', category: 'configuration' },
    });
    expect(
      (await send(message, refused('invalid_blocks'))).result,
    ).toMatchObject({ status: 'failed', error: { category: 'content' } });
    expect(
      (await send(message, refused(SLACK_UNREACHABLE))).result,
    ).toMatchObject({
      status: 'submission_unknown',
      error: { code: 'UNREACHABLE', category: 'network' },
    });
  });
});
