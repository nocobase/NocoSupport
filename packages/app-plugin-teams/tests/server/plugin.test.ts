import { describe, expect, it } from 'vitest';

import plugin from '../../server/index.js';
import { defineTeamsConfig } from '../../server/config.js';

describe('@nocobase/app-plugin-teams', () => {
  it('declares its Server capabilities and a configuration section', () => {
    expect(plugin).toMatchObject({
      packageName: '@nocobase/app-plugin-teams',
      locales: expect.objectContaining({ 'en-US': expect.any(Function) }),
      serviceProviders: expect.any(Array),
      routes: expect.any(Array),
    });
    expect(defineTeamsConfig()).toBeDefined();
  });
});
