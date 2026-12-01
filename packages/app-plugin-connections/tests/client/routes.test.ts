import { describe, expect, it } from 'vitest';

import routes from '../../client/routes.js';

describe('@nocobase/app-plugin-connections client routes', () => {
  it('declares the Integrations category and the Connections settings page behind its settings item', () => {
    const declared = routes(undefined);
    expect(JSON.stringify(declared)).toContain('platform-connections');
    const [contribution] = declared;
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

  it('declares nothing for an application that routes the page itself', () => {
    expect(routes({ routes: false })).toEqual([]);
  });
});
