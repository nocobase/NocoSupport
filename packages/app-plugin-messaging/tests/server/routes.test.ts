import { describe, expect, it } from 'vitest';

import routes from '../../server/routes/index.js';

describe('@nocobase/app-plugin-messaging', () => {
  it('starts without an accidentally public HTTP route', () => {
    expect(routes).toEqual([]);
  });
});
