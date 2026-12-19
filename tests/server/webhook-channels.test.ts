import { randomBytes, randomUUID } from 'node:crypto';

import { connectionsToken } from '@nocobase/app-plugin-connections/server';
import { messagingToken } from '@nocobase/app-plugin-messaging/server';
import { teamsToken } from '@nocobase/app-plugin-teams/server';
import { wechatToken } from '@nocobase/app-plugin-wechat/server';
import { whatsappToken } from '@nocobase/app-plugin-whatsapp/server';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect, vi } from 'vitest';

import { createSupportTestServer } from '../helpers/support-test-server.js';

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    secrets: { keys: [{ version: 1, key: randomBytes(32).toString('hex') }] },
    whatsapp: { templateSyncMinutes: 0 },
    wechat: { schedule: false },
  },
});

test('webhook connections join and leave the running messaging drain', async ({
  app,
  connection,
}) => {
  const connections = app.container.resolve(connectionsToken);
  const messaging = app.container.resolve(messagingToken);
  for (const input of [
    { platform: 'whatsapp', settings: { phoneNumberId: '12345' } },
    {
      platform: 'teams',
      settings: { appId: randomUUID(), tenantId: randomUUID() },
    },
    { platform: 'wechat', settings: { corpId: 'local' } },
  ]) {
    const { platform } = input;
    const record = { ...input, id: randomUUID(), enabled: true };
    const { id } = await connections.create(record);
    const channel = messaging.channel(platform, id);
    if (!channel) throw new Error(platform);
    // Replace only the platform send. Registration, claims and settlement use the running app.
    const send = vi
      .spyOn(channel as unknown as { send(): Promise<string> }, 'send')
      .mockResolvedValue('local');
    messaging.addChannel(channel);
    expect(messaging.channels().filter((c) => c.connectionId === id)).toEqual([
      channel,
    ]);
    const outboundId = await messaging.send(connection, {
      platform,
      connectionId: id,
      chatId: 'chat',
      targetMessageId: 'original',
      kind: 'reply',
      text: 'Hello',
    });
    await messaging.drain();
    await messaging.drain();
    expect(send).toHaveBeenCalledTimes(1);
    expect(
      await connection.query
        .selectFrom('messagingOutbound')
        .select(['state', 'sentMessageId'])
        .where('id', '=', outboundId)
        .executeTakeFirst(),
    ).toEqual({ state: 'sent', sentMessageId: 'local' });

    const poll = vi.spyOn(channel, 'drain');
    await connections.remove(id);
    expect(messaging.channel(platform, id)).toBeUndefined();
    await messaging.drain();
    expect(poll).not.toHaveBeenCalled();

    await connections.create(record);
    expect(messaging.channel(platform, id)).toBeDefined();
    expect(messaging.channel(platform, id)).not.toBe(channel);
    await connections.remove(id);
  }
});

test('webhook platforms clear local channels with an older messaging service', async ({
  app,
}) => {
  const messaging = app.container.resolve(messagingToken);
  const connections = app.container.resolve(connectionsToken);
  const remove = messaging.removeChannel?.bind(messaging);
  Object.defineProperty(messaging, 'removeChannel', {
    value: undefined,
    configurable: true,
  });
  try {
    for (const input of [
      {
        platform: 'whatsapp',
        settings: { phoneNumberId: '12345' },
        service: app.container.resolve(whatsappToken),
      },
      {
        platform: 'teams',
        settings: { appId: randomUUID(), tenantId: randomUUID() },
        service: app.container.resolve(teamsToken),
      },
      {
        platform: 'wechat',
        settings: { corpId: 'local' },
        service: app.container.resolve(wechatToken),
      },
    ]) {
      const { service, ...record } = input;
      const { id } = await connections.create({
        ...record,
        id: randomUUID(),
        enabled: true,
      });
      const cached = () =>
        service.channels().some((channel) => channel.connectionId === id);
      expect(cached()).toBe(true);
      await connections.remove(id);
      expect(cached()).toBe(false);
      remove?.(record.platform, id);
    }
  } finally {
    Reflect.deleteProperty(messaging, 'removeChannel');
  }
});
