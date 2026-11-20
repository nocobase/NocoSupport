import {
  PageBreadcrumbProvider,
  usePageBreadcrumbLevels,
} from '@nocobase/app-client';
import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import ConnectionsPage from '../../client/pages/support/connections/index.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.channels;
const mailbox = { id: 'm-1', enabled: true, syncError: null };
const client = {
  id: 'c-1',
  revokedAt: null,
  webhook: null,
};
const feishuApp = {
  configured: true,
  appId: 'cli_1',
  domain: 'feishu',
  enabled: true,
  botName: 'Support',
  connection: { state: 'connected', error: null },
};
const both: Grants = {
  'settings:support.mailboxes': ['read'],
  'settings:support.apiClients': ['read'],
};

async function setup(
  grants: Grants,
  answers: {
    mailboxes?: () => unknown;
    clients?: () => unknown;
    portal?: (call: ApiCall) => unknown;
    feishu?: () => unknown;
    impact?: (call: ApiCall) => unknown;
  } = {},
) {
  const api = vi.fn((call: ApiCall) => {
    if (call.path === 'supportSettings/portalImpact')
      return (
        answers.impact?.(call) ?? {
          data: {
            values: {
              unsure: 'normal',
              self: 'normal',
              team: 'high',
              business: 'urgent',
            },
            version: 1,
          },
        }
      );
    if (call.path === 'supportSettings/portal')
      return (
        answers.portal?.(call) ?? {
          data: { values: { enabled: true }, version: 2 },
        }
      );
    if (call.method === 'GET' && call.path === 'supportFeishu')
      return answers.feishu?.() ?? { data: feishuApp };
    if (call.method === 'GET' && call.path === 'supportFeishu/groups')
      return {
        data: [
          { id: 'g-1', company: { id: 'c', name: 'Acme' } },
          { id: 'g-2', company: null },
        ],
      };
    if (call.method === 'GET' && call.path === 'supportSlack')
      return {
        data: {
          configured: true,
          enabled: true,
          botName: 'support-bot',
          teamName: 'Our team',
          connection: { state: 'connected', error: null },
        },
      };
    if (call.method === 'GET' && call.path === 'supportSlack/groups')
      return { data: [{ id: 'g-3', company: { id: 'c', name: 'Acme' } }] };
    if (call.method === 'GET' && call.path === 'supportSettings/webForm')
      return {
        data: {
          key: 'webForm',
          version: 1,
          values: { enabled: true, mailboxId: 'm-1' },
        },
      };
    if (call.method === 'GET' && call.path === 'supportWechat')
      return {
        data: {
          configured: true,
          enabled: true,
          connection: { state: 'connected', error: null },
        },
      };
    if (call.method === 'GET' && call.path === 'supportWechat/groups')
      return { data: [{ id: 'g-7', company: { id: 'c', name: 'Acme' } }] };
    if (call.method === 'GET' && call.path === 'supportTeams')
      return {
        data: {
          configured: true,
          enabled: true,
          connection: { state: 'connected', error: null },
        },
      };
    if (call.method === 'GET' && call.path === 'supportTeams/groups')
      return { data: [{ id: 'g-6', company: { id: 'c', name: 'Acme' } }] };
    if (call.method === 'GET' && call.path === 'supportDiscord')
      return {
        data: {
          configured: true,
          enabled: true,
          connection: { state: 'connected', error: null },
        },
      };
    if (call.method === 'GET' && call.path === 'supportDiscord/groups')
      return { data: [{ id: 'g-5', company: { id: 'c', name: 'Acme' } }] };
    if (call.method === 'GET' && call.path === 'supportWhatsapp')
      return {
        data: {
          configured: true,
          enabled: true,
          connection: { state: 'connected', error: null },
        },
      };
    if (call.method === 'GET' && call.path === 'supportWhatsapp/groups')
      return { data: [{ id: 'g-4', company: { id: 'c', name: 'Acme' } }] };
    if (call.method === 'GET' && call.path === 'supportMailboxes')
      return answers.mailboxes?.() ?? { data: [mailbox] };
    if (call.method === 'GET' && call.path === 'supportApiClients')
      return answers.clients?.() ?? { data: [client] };
    return new Response(null, { status: 404 });
  });
  await renderSupport(
    <Routes>
      <Route path='/settings/connections' element={<ConnectionsPage />} />
      <Route path='*' element={null} />
    </Routes>,
    { route: '/settings/connections', grants, api },
  );
  return api;
}

it('lists each channel with how it stands, and opens the one that has a page', async () => {
  await setup(both, {
    mailboxes: () => ({
      data: [
        mailbox,
        { ...mailbox, id: 'm-2' },
        { ...mailbox, id: 'm-3', enabled: false, syncError: 'BAD' },
      ],
    }),
    clients: () => ({
      data: [client, { ...client, id: 'c-2', revokedAt: '2026-11-05' }],
    }),
  });
  expect(
    await screen.findByText(copy.email.summary_other.replace('{{count}}', '2')),
  ).toBeInTheDocument();
  expect(
    screen.getByText(copy.email.problem_one.replace('{{count}}', '1')),
  ).toBeInTheDocument();
  // A revoked access is no longer a way in.
  expect(
    await screen.findByText(copy.api.summary_one.replace('{{count}}', '1')),
  ).toBeInTheDocument();
  // Entering a ticket by hand needs no setting.
  expect(screen.queryByText(enUS.tickets.source.manual)).toBeNull();

  // A set-up channel says so, and the viewer who may only read is offered a look.
  const mail = screen.getByText(enUS.tickets.source.email).closest('li')!;
  expect(within(mail).getByText(copy.status.configured)).toBeInTheDocument();
  await userEvent.click(
    within(mail).getByRole('button', {
      name: `${copy.view} ${enUS.tickets.source.email}`,
    }),
  );
  expect(screen.getByTestId('location')).toHaveTextContent(
    '/settings/support-mailboxes',
  );
});

it('offers to set up what is missing to who may, and manage what is there', async () => {
  await setup(
    {
      'settings:support.mailboxes': ['read', 'update'],
      'settings:support.apiClients': ['read', 'update'],
    },
    { mailboxes: () => ({ data: [] }) },
  );
  const mail = await screen.findByRole('button', {
    name: `${copy.setUp} ${enUS.tickets.source.email}`,
  });
  expect(
    within(mail.closest('li')!).getByText(copy.status.notConfigured),
  ).toBeInTheDocument();
  expect(
    await screen.findByRole('button', {
      name: `${copy.manage} ${enUS.tickets.source.api}`,
    }),
  ).toBeInTheDocument();
});

it('gives the portal address to copy, as there is nothing to set', async () => {
  await setup(both);
  const row = (await screen.findByText(enUS.tickets.source.portal)).closest(
    'li',
  )!;
  // Its mark as the application's header shows it, not greyed.
  expect(row.querySelector('svg')).toHaveClass('text-foreground');
  // One paragraph, the address in it as it is.
  expect(row).toHaveTextContent(`${window.location.origin}/portal`);
  expect(
    within(row).getByRole('button', { name: copy.portal.copy }),
  ).toBeInTheDocument();
  expect(within(row).queryByRole('link')).toBeNull();
  // No workflow settings here: the address, but neither its state nor its switch.
  expect(within(row).queryByText(copy.status.enabled)).toBeNull();
  expect(within(row).queryByRole('switch')).toBeNull();
});

it('shows only what the viewer may read, and asks nothing of the rest', async () => {
  const api = await setup({ 'settings:support.apiClients': ['read'] });
  expect(
    await screen.findByText(copy.api.summary_one.replace('{{count}}', '1')),
  ).toBeInTheDocument();
  expect(screen.queryByText(enUS.tickets.source.email)).toBeNull();
  expect(
    api.mock.calls.some(([call]) => call.path === 'supportMailboxes'),
  ).toBe(false);
});

it('keeps a channel that could not be read, with a retry', async () => {
  let fail = true;
  await setup(both, {
    mailboxes: () =>
      fail ? new Response(null, { status: 500 }) : { data: [mailbox] },
  });
  const row = (await screen.findByText(enUS.tickets.source.email)).closest(
    'li',
  )!;
  await within(row).findByText(copy.failed);
  fail = false;
  await userEvent.click(within(row).getByRole('button', { name: 'Retry' }));
  expect(
    await within(row).findByText(
      copy.email.summary_one.replace('{{count}}', '1'),
    ),
  ).toBeInTheDocument();
});

it('turns the portal off after asking, and shows what was saved', async () => {
  let enabled = true;
  const api = await setup(
    { 'settings:support.workflows': ['read', 'update'] },
    {
      portal: (call) => {
        if (call.method === 'PUT') enabled = false;
        return { data: { values: { enabled }, version: enabled ? 2 : 3 } };
      },
    },
  );
  const row = (await screen.findByText(enUS.tickets.source.portal)).closest(
    'li',
  )!;
  expect(await within(row).findByText(copy.status.enabled)).toBeInTheDocument();
  await userEvent.click(
    within(row).getByRole('switch', { name: copy.portal.switch }),
  );
  await userEvent.click(
    await screen.findByRole('button', { name: copy.portal.offAction }),
  );
  await within(row).findByText(copy.status.disabled);
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({
      path: 'supportSettings/portal',
      method: 'PUT',
      json: { version: 2, values: { enabled: false } },
    }),
  );
});

it('keeps the priority by impact off the page and inside the portal: its Manage button opens it', async () => {
  const api = await setup(
    {
      'settings:support.workflows': ['read', 'update'],
      'settings:support.apiClients': ['read'],
    },
    {
      impact: (call) => ({
        data: {
          values: {
            unsure: 'normal',
            self: call.method === 'PUT' ? 'low' : 'normal',
            team: 'high',
            business: 'urgent',
          },
          version: call.method === 'PUT' ? 2 : 1,
        },
      }),
    },
  );
  const title = enUS.workflowPresets.portalImpact.title;
  const portal = (await screen.findByText(enUS.tickets.source.portal)).closest(
    'li',
  ) as HTMLElement;
  // A rule about tickets, not a connection: nothing on the page names it, on a card or beside the cards, and it is
  // read only when it is opened. The API has it inside its own page.
  expect(screen.queryByText(title)).toBeNull();
  expect(
    api.mock.calls.some(
      ([call]) => call.path === 'supportSettings/portalImpact',
    ),
  ).toBe(false);

  // Manage, once it is known that the viewer may change it; View until then, and for who may only read.
  await userEvent.click(
    await within(portal).findByRole('button', {
      name: `${copy.manage} ${enUS.tickets.source.portal}`,
    }),
  );
  const dialog = await screen.findByRole('dialog', { name: title });
  await userEvent.click(
    await within(dialog).findByRole('combobox', {
      name: enUS.tickets.impact.self,
    }),
  );
  await userEvent.click(
    await screen.findByRole('option', { name: enUS.services.priority.low }),
  );
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'supportSettings/portalImpact',
        method: 'PUT',
        json: {
          version: 1,
          values: {
            unsure: 'normal',
            self: 'low',
            team: 'high',
            business: 'urgent',
          },
        },
      }),
    ),
  );
});

it('gives the portal no Manage button for who may not read the workflow settings', async () => {
  const api = await setup(both);
  await screen.findByText(copy.api.summary_one.replace('{{count}}', '1'));
  expect(
    screen.queryByRole('button', {
      name: `${copy.manage} ${enUS.tickets.source.portal}`,
    }),
  ).toBeNull();
  expect(
    api.mock.calls.some(
      ([call]) => call.path === 'supportSettings/portalImpact',
    ),
  ).toBe(false);
});

it('shows the portal state but no switch to who may only read it', async () => {
  await setup({ 'settings:support.workflows': ['read'] });
  const row = (await screen.findByText(enUS.tickets.source.portal)).closest(
    'li',
  )!;
  expect(await within(row).findByText(copy.status.enabled)).toBeInTheDocument();
  expect(within(row).queryByRole('switch')).toBeNull();
});

it('shows Feishu by its own item: how many groups are bound, and a connection in trouble', async () => {
  await setup(
    { 'settings:support.feishu': ['read', 'update'] },
    {
      feishu: () => ({
        data: {
          ...feishuApp,
          connection: { state: 'error', error: 'BAD_APP' },
        },
      }),
    },
  );
  const row = (await screen.findByText(enUS.tickets.source.feishu)).closest(
    'li',
  )!;
  // Whether it is connected, not only filled in.
  expect(
    await within(row).findByText(copy.status.connectionFailed),
  ).toBeInTheDocument();
  // On its own card it wears its own colours.
  expect(row.querySelector('svg [fill="#3370FF"]')).not.toBeNull();
  expect(
    await within(row).findByText(
      copy.feishu.summary_one.replace('{{count}}', '1'),
    ),
  ).toBeInTheDocument();
  expect(
    within(row).getByRole('button', {
      name: `${copy.manage} ${enUS.tickets.source.feishu}`,
    }),
  ).toBeInTheDocument();
  expect(screen.queryByText(enUS.tickets.source.email)).toBeNull();
});

it('shows Slack by its own item: how many channels are bound', async () => {
  await setup({ 'settings:support.slack': ['read', 'update'] });
  const row = (await screen.findByText(enUS.tickets.source.slack)).closest(
    'li',
  )!;
  expect(row.querySelector('svg [fill="#E01E5A"]')).not.toBeNull();
  expect(
    await within(row).findByText(copy.status.connected),
  ).toBeInTheDocument();
  expect(
    await within(row).findByText(
      copy.slack.summary_one.replace('{{count}}', '1'),
    ),
  ).toBeInTheDocument();
  expect(
    within(row).getByRole('button', {
      name: `${copy.manage} ${enUS.tickets.source.slack}`,
    }),
  ).toBeInTheDocument();
  expect(screen.queryByText(enUS.tickets.source.feishu)).toBeNull();
});

it('shows the web form by its own item: open, with a way to manage it', async () => {
  await setup({ 'settings:support.webForm': ['read', 'update'] });
  const row = (await screen.findByText(enUS.tickets.source.form)).closest(
    'li',
  )!;
  expect(
    await within(row).findByText(copy.status.configured),
  ).toBeInTheDocument();
  expect(
    within(row).getByRole('button', {
      name: `${copy.manage} ${enUS.tickets.source.form}`,
    }),
  ).toBeInTheDocument();
});

it('shows WeChat by its own item: how many customers are bound', async () => {
  await setup({ 'settings:support.wechat': ['read', 'update'] });
  const row = (await screen.findByText(enUS.tickets.source.wechat)).closest(
    'li',
  )!;
  expect(row.querySelector('svg [fill="#07C160"]')).not.toBeNull();
  expect(
    await within(row).findByText(
      copy.wechat.summary_one.replace('{{count}}', '1'),
    ),
  ).toBeInTheDocument();
});

it('shows Teams by its own item: how many channels are bound', async () => {
  await setup({ 'settings:support.teams': ['read', 'update'] });
  const row = (await screen.findByText(enUS.tickets.source.teams)).closest(
    'li',
  )!;
  expect(row.querySelector('svg [fill="#4B53BC"]')).not.toBeNull();
  expect(
    await within(row).findByText(
      copy.teams.summary_one.replace('{{count}}', '1'),
    ),
  ).toBeInTheDocument();
});

it('shows Discord by its own item: how many channels are bound', async () => {
  await setup({ 'settings:support.discord': ['read', 'update'] });
  const row = (await screen.findByText(enUS.tickets.source.discord)).closest(
    'li',
  )!;
  expect(row.querySelector('svg [fill="#5865F2"]')).not.toBeNull();
  expect(
    await within(row).findByText(
      copy.discord.summary_one.replace('{{count}}', '1'),
    ),
  ).toBeInTheDocument();
  expect(
    within(row).getByRole('button', {
      name: `${copy.manage} ${enUS.tickets.source.discord}`,
    }),
  ).toBeInTheDocument();
});

it('shows WhatsApp by its own item: how many customers are matched', async () => {
  await setup({ 'settings:support.whatsapp': ['read', 'update'] });
  const row = (await screen.findByText(enUS.tickets.source.whatsapp)).closest(
    'li',
  )!;
  // On its own card it wears its own colour.
  expect(row.querySelector('svg [fill="#25D366"]')).not.toBeNull();
  expect(
    await within(row).findByText(
      copy.whatsapp.summary_one.replace('{{count}}', '1'),
    ),
  ).toBeInTheDocument();
});

it('offers to set Feishu up when it has no app, with nothing to say of its connection', async () => {
  await setup(
    { 'settings:support.feishu': ['read', 'update'] },
    {
      feishu: () => ({
        data: {
          ...feishuApp,
          configured: false,
          enabled: false,
          connection: { state: 'off', error: null },
        },
      }),
    },
  );
  const action = await screen.findByRole('button', {
    name: `${copy.setUp} ${enUS.tickets.source.feishu}`,
  });
  expect(
    within(action.closest('li')!).getByText(copy.status.notConfigured),
  ).toBeInTheDocument();
});

it('calls a channel whose every mailbox is off disabled, not missing', async () => {
  await setup(
    { 'settings:support.mailboxes': ['read'] },
    { mailboxes: () => ({ data: [{ ...mailbox, enabled: false }] }) },
  );
  const row = (await screen.findByText(enUS.tickets.source.email)).closest(
    'li',
  )!;
  expect(
    await within(row).findByText(copy.status.disabled),
  ).toBeInTheDocument();
});

it('declares the channels as the one level of its trail, under System settings', async () => {
  // The route trail would name them twice: their group and its overview both stand for them. A declared trail replaces
  // the route's, so it starts with System settings itself.
  function Trail() {
    const levels = usePageBreadcrumbLevels();
    return <p data-testid='trail'>{levels?.map((l) => l.label).join(' / ')}</p>;
  }
  await renderSupport(
    <PageBreadcrumbProvider>
      <Trail />
      <ConnectionsPage />
    </PageBreadcrumbProvider>,
    {
      route: '/settings/connections',
      grants: both,
      api: () => ({ data: [] }),
    },
  );
  await waitFor(() =>
    expect(screen.getByTestId('trail').textContent).toBe(
      `${enUS.settings.title} / ${enUS.navigation.connections}`,
    ),
  );
});

it('refuses someone who may read no channel', async () => {
  const api = await setup({});
  expect(
    await screen.findByRole('heading', { name: 'Access denied' }),
  ).toBeInTheDocument();
  expect(
    api.mock.calls.some(([call]) => call.path === 'supportApiClients'),
  ).toBe(false);
});
