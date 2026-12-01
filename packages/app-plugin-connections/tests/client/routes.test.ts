import { describe, expect, it } from 'vitest';

import routes from '../../client/routes.js';

describe('@nocobase/app-plugin-connections client routes', () => {
  it('declares the Integrations category and the Connections settings page behind its settings item', () => {
    expect(JSON.stringify(routes)).toContain('platform-connections');
    const [contribution] = routes;
    expect(contribution).toMatchObject({
      routes: expect.arrayContaining([
        expect.objectContaining({ name: 'integrations', category: true }),
        expect.objectContaining({
          name: 'connectionsSettings',
          parent: 'integrations',
          path: '/platform-connections',
          authz: {
            resource: { type: 'settings', id: 'connections' },
            action: 'read',
          },
        }),
      ]),
    });
  });
});
