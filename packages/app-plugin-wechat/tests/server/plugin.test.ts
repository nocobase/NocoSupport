import { describe, expect, it } from 'vitest';

import plugin from '../../server/index.js';
import { defineWechatConfig } from '../../server/config.js';

describe('@nocobase/app-plugin-wechat', () => {
  it('declares its Server capabilities and a configuration section', () => {
    expect(plugin).toMatchObject({
      packageName: '@nocobase/app-plugin-wechat',
      locales: expect.objectContaining({ 'en-US': expect.any(Function) }),
      serviceProviders: expect.any(Array),
      routes: expect.any(Array),
    });
    expect(defineWechatConfig()).toBeDefined();
  });
});
