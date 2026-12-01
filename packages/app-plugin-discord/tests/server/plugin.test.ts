import { describe, expect, it } from 'vitest';

import plugin from '../../server/index.js';
import { defineDiscordConfig } from '../../server/config.js';

describe('@nocobase/app-plugin-discord', () => {
  it('declares its Server capabilities and a configuration section', () => {
    expect(plugin).toMatchObject({
      packageName: '@nocobase/app-plugin-discord',
      locales: expect.objectContaining({ 'en-US': expect.any(Function) }),
      serviceProviders: expect.any(Array),
      routes: expect.any(Array),
    });
    expect(defineDiscordConfig()).toBeDefined();
  });
});
