import { describe, expect, it } from 'vitest';

import {
  DEMO_SLACK_CHANNEL_ID,
  DemoSlackGateway,
} from '../../server/providers/support-slack/demo-gateway.js';

describe('DemoSlackGateway', () => {
  it('answers a connection test without reaching Slack: the channel the bot is in', async () => {
    const gateway = new DemoSlackGateway('Demo Bot', 'Demo Workspace');
    expect(await gateway.channels()).toEqual([
      { id: DEMO_SLACK_CHANNEL_ID, name: 'support', private: false },
    ]);
  });
});
