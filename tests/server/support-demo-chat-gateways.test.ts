import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DemoTeamsGateway,
  DemoTeamsGraph,
} from '../../server/providers/support-teams/demo-gateway.js';
import {
  DEMO_WECHAT_KF_ID,
  DemoWechatGateway,
} from '../../server/providers/support-wechat/demo-gateway.js';
import {
  DEMO_WHATSAPP_DISPLAY_PHONE,
  DEMO_WHATSAPP_PHONE_NUMBER_ID,
  demoWhatsappCloudApi,
} from '../../server/providers/support-whatsapp/demo-gateway.js';

// Every answer is local: a request to any platform fails the test.
const fetch = vi.fn(() => Promise.reject(new Error('No network in the demo')));
beforeEach(() => {
  vi.stubGlobal('fetch', fetch);
});
afterEach(() => {
  vi.unstubAllGlobals();
  if (fetch.mock.calls.length)
    throw new Error('A demo client reached the network.');
});

describe('DemoTeamsGateway and DemoTeamsGraph', () => {
  it('sign in, post and report file consent without reaching Microsoft', async () => {
    const gateway = new DemoTeamsGateway();
    expect(await gateway.signIn()).toBeTruthy();
    const first = await gateway.post();
    const second = await gateway.post();
    expect(first).toMatch(/^\d+$/u);
    expect(Number(second)).toBeGreaterThan(Number(first));
    await expect(gateway.image()).rejects.toMatchObject({
      code: 'DEMO_NOT_AVAILABLE',
    });
    const graph = new DemoTeamsGraph();
    expect(await graph.consent()).toBe('consented');
    expect(await graph.references()).toEqual([]);
    expect(await graph.upload()).toMatch(
      /^https:\/\/perchwood\.demo\.example\//u,
    );
  });
});

describe('DemoWechatGateway', () => {
  it('lists its one account and accepts sends without reaching WeCom', async () => {
    const gateway = new DemoWechatGateway('Perchwood Support');
    expect(await gateway.accounts()).toEqual([
      { openKfId: DEMO_WECHAT_KF_ID, name: 'Perchwood Support' },
    ]);
    expect(await gateway.sync({ cursor: 'c1' })).toEqual({
      messages: [],
      nextCursor: 'c1',
      hasMore: false,
    });
    expect(await gateway.send()).toMatch(/^[0-9a-f]{24}$/u);
    await expect(gateway.media()).rejects.toMatchObject({
      code: 'DEMO_NOT_AVAILABLE',
    });
  });
});

describe('demoWhatsappCloudApi', () => {
  it('answers the number in good standing and accepts sends without reaching Meta', async () => {
    const api = demoWhatsappCloudApi('Perchwood Support');
    expect(await api.standing(DEMO_WHATSAPP_PHONE_NUMBER_ID)).toEqual({
      displayName: 'Perchwood Support',
      displayPhone: DEMO_WHATSAPP_DISPLAY_PHONE,
      qualityRating: 'GREEN',
      status: 'CONNECTED',
    });
    expect(
      (
        await api.send(DEMO_WHATSAPP_PHONE_NUMBER_ID, {
          to: '493023125417',
          text: 'Hallo',
        })
      ).waMessageId,
    ).toMatch(/^wamid\./u);
    expect(api.verify(new Uint8Array(), 'sha256=00')).toBe(false);
  });
});
