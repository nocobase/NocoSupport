import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import Discord from '../../client/pages/support/discord/index.js';
import Feishu from '../../client/pages/support/feishu/index.js';
import Slack from '../../client/pages/support/slack/index.js';
import Teams from '../../client/pages/support/teams/index.js';
import Wechat from '../../client/pages/support/wechat/index.js';
import Whatsapp from '../../client/pages/support/whatsapp/index.js';
import { renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

it.each([
  ['discord', Discord, 'supportDiscord'],
  ['feishu', Feishu, 'supportFeishu'],
  ['slack', Slack, 'supportSlack'],
  ['teams', Teams, 'supportTeams'],
  ['wechat', Wechat, 'supportWechat'],
  ['whatsapp', Whatsapp, 'supportWhatsapp'],
] as const)(
  '%s confirms a disconnect and requires fresh credentials afterward',
  async (channel, Page, base) => {
    const user = userEvent.setup();
    let configured = true;
    const api = vi.fn((call: ApiCall) => {
      if (call.path !== base) return new Response(null, { status: 404 });
      if (call.method === 'DELETE') configured = false;
      return {
        data: {
          configured,
          appId: configured ? 'demo' : null,
          staffRoleIds: [],
          domain: 'feishu',
          multiTenant: false,
          connection: { state: configured ? 'connected' : 'off' },
        },
      };
    });
    await renderSupport(<Page inDrawer />, {
      api,
      grants: { [`resource:support.${channel}`]: ['read', 'update'] },
      route: `/settings/${channel}`,
    });
    const disconnect = { name: 'Disconnect' };
    await user.click(await screen.findByRole('button', disconnect));
    const dialog = await screen.findByRole('alertdialog');
    expect(configured).toBe(true);
    await user.click(within(dialog).getByRole('button', disconnect));
    expect(await screen.findByText('Not connected')).toBeTruthy();
    expect(screen.queryByRole('button', disconnect)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save and connect' }));
    expect(
      document.querySelector('input[type=password][aria-invalid=true]'),
    ).toBeTruthy();
    expect(
      api.mock.calls
        .filter(([call]) => call.method !== 'GET')
        .map(([call]) => [call.method, call.path]),
    ).toEqual([['DELETE', base]]);
  },
);
