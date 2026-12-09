import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import {
  ApiCard,
  FormCard,
  MailCard,
  PortalCard,
} from '../../client/pages/support/connections/cards.js';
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

// Support's cards in the Connections page's ticket channels group (`client/service-provider.ts`); the page itself, its
// groups and the chat platforms' cards are the Connections plugin's, tested there.
function ChannelCards() {
  return (
    <ul>
      <PortalCard />
      <MailCard />
      <FormCard />
      <ApiCard />
    </ul>
  );
}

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
      <Route path='/settings/connections' element={<ChannelCards />} />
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
  // And to open, in a tab of its own.
  const open = within(row).getByRole('link', { name: copy.portal.open });
  expect(open).toHaveAttribute('href', `${window.location.origin}/portal`);
  expect(open).toHaveAttribute('target', '_blank');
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

it('shows someone who may read no channel only the portal address, and asks nothing of the rest', async () => {
  const api = await setup({});
  expect(
    await screen.findByText(enUS.tickets.source.portal),
  ).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')).toHaveLength(1);
  expect(
    api.mock.calls.some(([call]) =>
      [
        'supportApiClients',
        'supportMailboxes',
        'supportSettings/webForm',
      ].includes(call.path),
    ),
  ).toBe(false);
});
