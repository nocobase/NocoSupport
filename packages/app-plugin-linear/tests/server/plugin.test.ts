import { describe, expect, it } from 'vitest';

import plugin from '../../server/index.js';

describe('@nocobase/app-plugin-linear', () => {
  it('declares only its selected Server capabilities', () => {
    expect(plugin).toMatchObject({
      packageName: '@nocobase/app-plugin-linear',
      locales: expect.objectContaining({ 'en-US': expect.any(Function) }),
      serviceProviders: expect.any(Array),
    });
  });
});
