import { describe, expect, it } from 'vitest';

import routes from '../../server/routes/index.js';

describe('@nocobase/app-plugin-discord', () => {
  it('serves no HTTP route: settings go through the Connections page', () => {
    expect(routes).toEqual([]);
  });
});
