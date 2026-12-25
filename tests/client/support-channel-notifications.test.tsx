import {
  connectionFormsToken,
  DefaultConnectionFormRegistry,
} from '@nocobase/app-plugin-connections/client';
import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import ChannelNotificationsPage from '../../client/pages/support/channel-notifications/index.js';
import EditChannelNotificationPage from '../../client/pages/support/channel-notifications/edit.js';
import NewChannelNotificationPage from '../../client/pages/support/channel-notifications/new.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';
import { expectFailureAbove } from '../helpers/form-failure.js';

// System settings › Business › Ticket push, against server/routes/support/channel-notifications.ts.

const copy = enUS.channelNotifications;
const bot = {
  id: 'bot',
  platform: 'discord',
  name: 'discord',
  account: 'NocoSupport',
  enabled: true,
  usable: true,
};
// A second Discord bot, posting alerts.
const hook = {
  id: 'hook',
  platform: 'discord',
  name: 'discord',
  account: 'Alerts',
  enabled: true,
  usable: true,
};
const ALERTS = '100000000000000003';
const rule = (
  id: string,
  connection: typeof bot,
  channelId: string | null,
) => ({
  id,
  event: 'ticketCreated',
  connectionId: connection.id,
  channelId,
  delayMinutes: null as number | null,
  enabled: true,
  connection,
  createdAt: '2026-12-07T08:00:00.000Z',
  updatedAt: '2026-12-07T08:00:00.000Z',
});

const supervisor: Grants = {
  'resource:support.channelNotifications': ['read', 'update'],
};

let rules: unknown[] = [];
let connections: unknown[] = [];
let postRule: (call: ApiCall) => unknown;
let patchRule: (call: ApiCall) => unknown;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'channelNotificationRules')
    return { data: rules };
  if (call.method === 'GET' && call.path === 'channelNotificationConnections')
    return { data: connections };
  if (
    call.method === 'GET' &&
    call.path === 'channelNotificationConnections/bot/channels'
  )
    return {
      data: [
        {
          serverId: 's-1',
          serverName: 'NocoBase',
          channels: [
            { id: '100000000000000001', name: 'support' },
            { id: '100000000000000002', name: 'staff' },
          ],
        },
      ],
    };
  if (
    call.method === 'GET' &&
    call.path === 'channelNotificationConnections/hook/channels'
  )
    return {
      data: [
        {
          serverId: 's-2',
          serverName: 'Alerts',
          channels: [{ id: ALERTS, name: 'alerts' }],
        },
      ],
    };
  if (call.method === 'POST' && call.path === 'channelNotificationRules')
    return postRule(call);
  const one = /^channelNotificationRules\/([^/]+)$/u.exec(call.path)?.[1];
  if (one && call.method === 'GET') {
    const found = (rules as { id: string }[]).find((each) => each.id === one);
    return found
      ? { data: found }
      : apiError(404, 'CHANNEL_NOTIFICATION_RULE_NOT_FOUND');
  }
  if (one && call.method === 'PATCH') return patchRule(call);
  return apiError(404, 'NOT_HANDLED');
});

function Pages() {
  return (
    <Routes>
      <Route
        path='/settings/channel-notifications'
        element={<ChannelNotificationsPage />}
      >
        <Route path='new' element={<NewChannelNotificationPage />} />
        <Route path=':ruleId/edit' element={<EditChannelNotificationPage />} />
      </Route>
    </Routes>
  );
}

/** The platforms' connection forms, as the Discord plugin registers them: only their logo matters here. */
function forms(): DefaultConnectionFormRegistry {
  const registry = new DefaultConnectionFormRegistry();
  for (const id of ['discord'])
    registry.register({
      id,
      title: id,
      icon: ({ className }) => (
        <svg data-testid={`logo-${id}`} className={className} />
      ),
      Form: () => null,
    });
  return registry;
}

/** Picks a channel in the rule form once the connection's channels are read. */
async function chooseChannel(dialog: HTMLElement, name: string): Promise<void> {
  const channel = within(dialog).getByRole('combobox', {
    name: new RegExp(copy.form.channel, 'u'),
  });
  await waitFor(() =>
    expect(channel.hasAttribute('data-disabled')).toBe(false),
  );
  await userEvent.click(channel);
  await userEvent.click(await screen.findByRole('option', { name }));
}

function render(route: string, grants: Grants = supervisor) {
  return renderSupport(<Pages />, {
    route,
    grants,
    api,
    services: (app) => {
      app.container.instance(connectionFormsToken, forms());
    },
  });
}

beforeEach(() => {
  api.mockClear();
  rules = [];
  connections = [bot, hook];
  postRule = () => apiError(500);
  patchRule = () => apiError(500);
});

describe('channel notifications', () => {
  it('lists each rule with its event, connection and channel', async () => {
    rules = [
      rule('r-1', bot, '100000000000000001'),
      rule('r-2', hook, ALERTS),
      // An older rule made through a Discord webhook, which named no channel.
      rule('r-3', hook, null),
    ];
    await render('/settings/channel-notifications');

    const table = await screen.findByRole('table');
    // Each bot's channel by its name, read from the connection; none for the older rule.
    expect(await within(table).findByText('#support')).toBeTruthy();
    expect(await within(table).findByText('#alerts')).toBeTruthy();
    expect(within(table).getByText('—')).toBeTruthy();
    expect(within(table).getAllByText(copy.events.ticketCreated)).toHaveLength(
      3,
    );
    expect(within(table).getByText('NocoSupport')).toBeTruthy();
    expect(within(table).getAllByText('Alerts')).toHaveLength(2);
    // Each connection with its platform's logo.
    expect(within(table).getAllByTestId('logo-discord')).toHaveLength(3);
    expect(screen.getAllByRole('switch')).toHaveLength(3);
    expect(
      screen.getByRole('button', {
        name: copy.rowActions.replace('{{name}}', '#support'),
      }),
    ).toBeTruthy();
  });

  it('shows an unassigned rule with its minutes', async () => {
    rules = [
      {
        ...rule('r-1', hook, ALERTS),
        event: 'ticketUnassigned',
        delayMinutes: 30,
      },
      { ...rule('r-2', bot, '100000000000000001'), event: 'ticketSlaBreached' },
    ];
    await render('/settings/channel-notifications');
    const table = await screen.findByRole('table');
    expect(
      await within(table).findByText(
        copy.eventWithDelay
          .replace('{{event}}', copy.events.ticketUnassigned)
          .replace('{{minutes}}', '30'),
      ),
    ).toBeTruthy();
    expect(within(table).getByText(copy.events.ticketSlaBreached)).toBeTruthy();
  });

  it('says when there is no rule, and offers to add one only to who may', async () => {
    await render('/settings/channel-notifications');
    expect(await screen.findByText(copy.empty.title)).toBeTruthy();
    expect(screen.getByText(copy.empty.description)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.add })).toBeTruthy();
  });

  it('is read-only without update', async () => {
    rules = [rule('r-1', bot, '100000000000000001')];
    await render('/settings/channel-notifications', {
      'resource:support.channelNotifications': ['read'],
    });
    expect(await screen.findByText(copy.readOnly)).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', { name: copy.add })).toBeNull();
  });

  it('adds an unassigned rule with the minutes it waits', async () => {
    let sent: unknown;
    postRule = (call) => {
      sent = call.json;
      rules = [
        {
          ...rule('r-new', hook, ALERTS),
          event: 'ticketUnassigned',
          delayMinutes: 45,
        },
      ];
      return Response.json({ data: rules[0] }, { status: 201 });
    };
    await render('/settings/channel-notifications/new');

    const dialog = await screen.findByRole('dialog', { name: copy.newTitle });
    // The minutes are asked for only once the event waits for them.
    expect(
      within(dialog).queryByRole('spinbutton', {
        name: new RegExp(copy.form.delay, 'u'),
      }),
    ).toBeNull();
    const event = await within(dialog).findByRole('combobox', {
      name: new RegExp(copy.form.event, 'u'),
    });
    await userEvent.click(event);
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      copy.events.ticketCreated,
      copy.events.ticketSlaBreached,
      copy.events.ticketUnassigned,
    ]);
    await userEvent.click(
      screen.getByRole('option', { name: copy.events.ticketUnassigned }),
    );
    const minutes = await within(dialog).findByRole('spinbutton', {
      name: new RegExp(copy.form.delay, 'u'),
    });
    expect((minutes as HTMLInputElement).value).toBe('60');
    expect(within(dialog).getByText(copy.form.minutes)).toBeTruthy();

    await userEvent.click(
      within(dialog).getByRole('combobox', {
        name: new RegExp(copy.form.connection, 'u'),
      }),
    );
    await userEvent.click(
      await screen.findByRole('option', {
        name: `Alerts · ${copy.platforms.discord}`,
      }),
    );
    await chooseChannel(dialog, '#alerts');

    // Out of range: said before anything is sent.
    await userEvent.clear(minutes);
    await userEvent.type(minutes, '2');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.actions.create }),
    );
    expect(
      await within(dialog).findByText(copy.form.delayInvalid),
    ).toBeTruthy();
    expect(sent).toBeUndefined();

    await userEvent.clear(minutes);
    await userEvent.type(minutes, '45');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.actions.create }),
    );
    await waitFor(() =>
      expect(sent).toEqual({
        event: 'ticketUnassigned',
        delayMinutes: 45,
        connectionId: 'hook',
        channelId: ALERTS,
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('points to the connections when none can post', async () => {
    connections = [{ ...bot, usable: false }];
    await render('/settings/channel-notifications/new');
    const dialog = await screen.findByRole('dialog', { name: copy.newTitle });
    expect(
      await within(dialog).findByText(copy.form.noConnections),
    ).toBeTruthy();
    expect(
      within(dialog)
        .getByRole('button', { name: copy.form.openConnections })
        .getAttribute('href'),
    ).toMatch(/\/settings\/connections$/u);
    expect(
      screen.queryByRole('button', { name: enUS.actions.create }),
    ).toBeNull();
  });

  it('offers Edit in a rule’s menu only to who may change it', async () => {
    rules = [rule('r-1', bot, '100000000000000001')];
    await render('/settings/channel-notifications');
    await userEvent.click(
      await screen.findByRole('button', {
        name: copy.rowActions.replace('{{name}}', '#support'),
      }),
    );
    const edit = await screen.findByRole('menuitem', {
      name: enUS.support.actions.edit,
    });
    expect(edit.getAttribute('href')).toMatch(
      /\/settings\/channel-notifications\/r-1\/edit$/u,
    );
  });

  it('has no rule menu, and so no Edit, without update', async () => {
    rules = [rule('r-1', bot, '100000000000000001')];
    await render('/settings/channel-notifications', {
      'resource:support.channelNotifications': ['read'],
    });
    expect(await screen.findByRole('table')).toBeTruthy();
    expect(
      screen.queryByRole('button', {
        name: copy.rowActions.replace('{{name}}', '#support'),
      }),
    ).toBeNull();
    expect(
      screen.queryByRole('menuitem', { name: enUS.support.actions.edit }),
    ).toBeNull();
  });

  it('edits a rule from where it posts: its connection and channel preselected', async () => {
    rules = [rule('r-1', bot, '100000000000000001')];
    let sent: unknown;
    patchRule = (call) => {
      sent = call.json;
      rules = [rule('r-1', bot, '100000000000000002')];
      return { data: rules[0] };
    };
    await render('/settings/channel-notifications/r-1/edit');

    const dialog = await screen.findByRole('dialog', { name: copy.editTitle });
    expect(
      await within(dialog).findByText(copy.events.ticketCreated),
    ).toBeTruthy();
    const connection = await within(dialog).findByRole('combobox', {
      name: new RegExp(copy.form.connection, 'u'),
    });
    expect(connection.textContent).toContain(
      `NocoSupport · ${copy.platforms.discord}`,
    );
    expect(within(connection).getByTestId('logo-discord')).toBeTruthy();
    const channel = within(dialog).getByRole('combobox', {
      name: new RegExp(copy.form.channel, 'u'),
    });
    await waitFor(() => expect(channel.textContent).toContain('#support'));
    expect(within(dialog).getByText(copy.form.privateHint)).toBeTruthy();

    await waitFor(() =>
      expect(channel.hasAttribute('data-disabled')).toBe(false),
    );
    await userEvent.click(channel);
    await userEvent.click(
      await screen.findByRole('option', { name: '#staff' }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: enUS.actions.save }),
    );
    await waitFor(() =>
      expect(sent).toEqual({
        connectionId: 'bot',
        channelId: '100000000000000002',
      }),
    );
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'PATCH' &&
          call.path === 'channelNotificationRules/r-1',
      ),
    ).toBe(true);
    expect(
      await screen.findByText(copy.form.saved.replace('{{name}}', '#staff')),
    ).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('moves a rule to another bot, in one of its channels', async () => {
    rules = [rule('r-1', bot, '100000000000000001')];
    let sent: unknown;
    patchRule = (call) => {
      sent = call.json;
      return { data: rule('r-1', hook, ALERTS) };
    };
    await render('/settings/channel-notifications/r-1/edit');
    const dialog = await screen.findByRole('dialog', { name: copy.editTitle });
    await userEvent.click(
      await within(dialog).findByRole('combobox', {
        name: new RegExp(copy.form.connection, 'u'),
      }),
    );
    await userEvent.click(
      await screen.findByRole('option', {
        name: `Alerts · ${copy.platforms.discord}`,
      }),
    );
    await chooseChannel(dialog, '#alerts');
    expect(within(dialog).getByText(copy.form.privateHint)).toBeTruthy();
    await userEvent.click(
      screen.getByRole('button', { name: enUS.actions.save }),
    );
    await waitFor(() =>
      expect(sent).toEqual({ connectionId: 'hook', channelId: ALERTS }),
    );
  });

  it('says a rule that is gone is gone, with only Close', async () => {
    await render('/settings/channel-notifications/missing/edit');
    const dialog = await screen.findByRole('dialog', { name: copy.editTitle });
    expect(await within(dialog).findByText(copy.gone)).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: enUS.actions.save }),
    ).toBeNull();
    // The footer's Close, beside the dialog's own close button.
    const closes = within(dialog).getAllByRole('button', {
      name: enUS.actions.close,
    });
    expect(closes).toHaveLength(2);
    await userEvent.click(closes[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

it('checks an uncertain edit against the same rule, including its original delay', async () => {
  const current = {
    ...rule('r-1', bot, '100000000000000001'),
    event: 'ticketUnassigned',
    delayMinutes: 45,
  };
  rules = [current];
  patchRule = () => apiError(500);
  await render('/settings/channel-notifications/r-1/edit');
  const dialog = await screen.findByRole('dialog', { name: copy.editTitle });
  await within(dialog).findByRole('combobox', { name: /Channel/u });
  await chooseChannel(dialog, '#staff');
  await userEvent.click(
    screen.getByRole('button', { name: enUS.actions.save }),
  );
  const unknown = enUS.support.unknownOutcome;
  const moved = { ...current, channelId: '100000000000000002' };
  rules = [
    { ...moved, id: 'other' },
    { ...moved, delayMinutes: 60 },
  ];
  await userEvent.click(await screen.findByText(unknown.check));
  expect(await screen.findByText(unknown.notFound)).toBeTruthy();
  await userEvent.click(screen.getByText(unknown.discard));
  await userEvent.click(
    screen.getByRole('button', { name: enUS.actions.save }),
  );
  rules = [moved];
  await userEvent.click(await screen.findByText(unknown.check));
  expect(await screen.findByText(unknown.found)).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('confirms a newly created rule after losing its response', async () => {
  postRule = () => {
    rules = [
      { ...rule('new', hook, ALERTS), createdAt: new Date().toISOString() },
    ];
    return apiError(500);
  };
  await render('/settings/channel-notifications/new');
  const dialog = await screen.findByRole('dialog', { name: copy.newTitle });
  await userEvent.click(
    await within(dialog).findByRole('combobox', {
      name: new RegExp(copy.form.connection, 'u'),
    }),
  );
  await userEvent.click(
    await screen.findByRole('option', {
      name: `Alerts · ${copy.platforms.discord}`,
    }),
  );
  await chooseChannel(dialog, '#alerts');
  await userEvent.click(
    screen.getByRole('button', { name: enUS.actions.create }),
  );
  await userEvent.click(
    await screen.findByText(enUS.support.unknownOutcome.check),
  );
  expect(
    await screen.findByText(enUS.support.unknownOutcome.found),
  ).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('says a rule that was not saved above its fields', async () => {
  rules = [rule('r-1', bot, '100000000000000001')];
  patchRule = () => apiError(400);
  await render('/settings/channel-notifications/r-1/edit');
  const dialog = await screen.findByRole('dialog', { name: copy.editTitle });
  await within(dialog).findByText(copy.events.ticketCreated);
  await chooseChannel(dialog, '#staff');
  await userEvent.click(
    screen.getByRole('button', { name: enUS.actions.save }),
  );
  expectFailureAbove(
    await screen.findByText(enUS.supportEdit.saveFailed),
    within(dialog).getByRole('combobox', {
      name: new RegExp(copy.form.event, 'u'),
    }),
  );
});
