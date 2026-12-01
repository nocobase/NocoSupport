import { describe, expect, it } from 'vitest';

import routes from '../../server/routes/index.js';

describe('@nocobase/app-plugin-wechat', () => {
  it('serves no HTTP route: settings go through the Connections page, callbacks through its webhook', () => {
    expect(routes).toEqual([]);
  });
});
