import { describe, expect, it } from 'vitest';

import {
  DEMO_FEISHU_BOT_OPEN_ID,
  DEMO_FEISHU_GROUP_ID,
  DemoFeishuGateway,
} from '../../server/providers/support-feishu/demo-gateway.js';

describe('DemoFeishuGateway', () => {
  it('answers a connection test without reaching Feishu: its bot and the group it is in', async () => {
    const gateway = new DemoFeishuGateway('Demo Bot');
    expect(await gateway.bot()).toEqual({
      openId: DEMO_FEISHU_BOT_OPEN_ID,
      name: 'Demo Bot',
    });
    expect(await gateway.groups()).toEqual([
      { id: DEMO_FEISHU_GROUP_ID, name: 'Perchwood Support', avatar: null },
    ]);
  });
});
