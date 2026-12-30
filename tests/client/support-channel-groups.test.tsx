import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import ChannelGroupBindingPage from '../../client/pages/support/channel-groups/binding.js';
import FeishuGroupsPage from '../../client/pages/support/channel-groups/feishu.js';
import SlackGroupsPage from '../../client/pages/support/channel-groups/slack.js';
import DiscordGroupsPage from '../../client/pages/support/channel-groups/discord.js';
import WechatGroupsPage from '../../client/pages/support/channel-groups/wechat.js';
import WhatsappGroupsPage from '../../client/pages/support/channel-groups/whatsapp.js';
import FeishuPage from '../../client/pages/support/feishu/index.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';
import { expectFailureAbove } from '../helpers/form-failure.js';

afterEach(cleanup);

const manager: Grants = { 'resource:support.imGroups': ['read', 'update'] };
const reader: Grants = { 'resource:support.imGroups': ['read'] };
const feishuGroup = {
  id: 'group-1',
  chatId: 'oc_1',
  name: '客户群',
  external: true,
  company: null,
  contact: null,
  waiting: 2,
  failed: 0,
  createdAt: '2026-11-06T10:00:00.000Z',
};
const slackChannel = {
  id: 'group-2',
  chatId: 'C1',
  name: 'acme-support',
  external: true,
  company: { id: 'company-1', name: 'Acme', logo: null },
  contact: null,
  waiting: 0,
  failed: 1,
  createdAt: '2026-11-07T10:00:00.000Z',
};
const discordChannel = {
  id: 'group-3',
  chatId: 'D1',
  name: 'Acme #support',
  external: false,
  company: null,
  contact: null,
  waiting: 0,
  failed: 0,
  createdAt: '2026-11-05T10:00:00.000Z',
};

function Pages() {
  const binding = (
    <Route
      path='groups/:groupId/binding'
      element={<ChannelGroupBindingPage />}
    />
  );
  return (
    <Routes>
      <Route path='/channel-groups/feishu' element={<FeishuGroupsPage />}>
        {binding}
      </Route>
      <Route path='/channel-groups/slack' element={<SlackGroupsPage />}>
        {binding}
      </Route>
      <Route path='/channel-groups/discord' element={<DiscordGroupsPage />}>
        {binding}
      </Route>
      <Route path='/channel-groups/whatsapp' element={<WhatsappGroupsPage />}>
        {binding}
      </Route>
      <Route path='/channel-groups/wechat' element={<WechatGroupsPage />}>
        {binding}
      </Route>
    </Routes>
  );
}

async function setup(
  grants: Grants,
  groups: Partial<Record<string, unknown[]>>,
  route: string,
  respond?: (call: ApiCall) => unknown,
) {
  const api = vi.fn((call: ApiCall) => {
    const answer = respond?.(call);
    if (answer !== undefined) return answer;
    const list =
      /^support(Feishu|Slack|Discord|Teams|Whatsapp|Wechat)\/groups$/.exec(
        call.path,
      );
    if (call.method === 'GET' && list) {
      const rows = groups[list[1]!.toLowerCase()] ?? [];
      return { data: rows, meta: { total: rows.length } };
    }
    if (call.path.endsWith('/companyOptions'))
      return { data: [{ id: 'company-1', name: 'Acme' }], meta: { total: 1 } };
    if (call.path.endsWith('/contactOptions'))
      return { data: [{ id: 'contact-1', name: 'Fay' }], meta: { total: 1 } };
    // The channels the sidebar counts, which the page watches to read its list again.
    if (call.path === 'supportImGroups/channels')
      return {
        data: Object.entries(groups).map(([provider, rows]) => ({
          provider,
          connected: true,
          groups: rows?.length ?? 0,
          pending: 0,
        })),
      };
    return new Response(null, { status: 404 });
  });
  await renderSupport(<Pages />, { api, grants, route });
  return api;
}

it('lists one channel’s groups under its own name, with what waits; reading is not binding', async () => {
  const api = await setup(
    reader,
    { feishu: [feishuGroup], slack: [slackChannel] },
    '/channel-groups/feishu',
  );
  // The sidebar names the platform; the page says what it lists.
  expect(
    await screen.findByRole('heading', { name: 'Feishu / Lark groups' }),
  ).toBeTruthy();
  expect(await screen.findByText('客户群')).toBeTruthy();
  expect(screen.queryByText('acme-support')).toBeNull();
  expect(screen.getByText('External')).toBeTruthy();
  expect(screen.getByText('Not bound')).toBeTruthy();
  expect(screen.getByText('2 waiting for a binding')).toBeTruthy();
  expect(screen.queryByRole('button', { name: '客户群' })).toBeNull();
  expect(
    api.mock.calls.some(([call]) => call.path === 'supportSlack/groups'),
  ).toBe(false);
});

it('links to the settings, in a drawer over the page, for who may read them, with no setup guide of its own', async () => {
  await setup(
    { ...reader, 'resource:support.feishu': ['read'] },
    { feishu: [] },
    '/channel-groups/feishu',
  );
  expect(
    (await screen.findByRole('button', { name: 'Settings' }))
      .closest('a')
      ?.getAttribute('href'),
  ).toContain('/channel-groups/feishu/settings');
  // How a customer's group is set up is told in the channel's settings, not over its groups.
  expect(
    screen.queryByRole('button', { name: /Connect a customer’s group/ }),
  ).toBeNull();
});

it('offers no settings link to someone who may not read them', async () => {
  await setup(reader, { feishu: [feishuGroup] }, '/channel-groups/feishu');
  expect(await screen.findByText('客户群')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
});

it('leaves internal and external out where the channel has neither', async () => {
  await setup(reader, { discord: [discordChannel] }, '/channel-groups/discord');
  expect(await screen.findByText('Acme #support')).toBeTruthy();
  expect(screen.queryByText(/ternal/)).toBeNull();
});

it('binds a Feishu group through Feishu’s own endpoint, and closes once saved', async () => {
  const user = userEvent.setup();
  const bound = {
    ...feishuGroup,
    company: { id: 'company-1', name: 'Acme', logo: null },
    waiting: 0,
  };
  const api = await setup(
    manager,
    { feishu: [bound] },
    '/channel-groups/feishu/groups/group-1/binding',
    (call) =>
      call.method === 'PUT' &&
      call.path === 'supportFeishu/groups/group-1/binding'
        ? { data: { ...bound, contact: { id: 'contact-1', name: 'Fay' } } }
        : undefined,
  );
  const dialog = await screen.findByRole('dialog');
  await user.click(
    within(dialog).getByRole('combobox', { name: 'Default contact' }),
  );
  await user.click(await screen.findByRole('option', { name: 'Fay' }));
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const put = api.mock.calls.find(([call]) => call.method === 'PUT')![0];
  expect(put.path).toBe('supportFeishu/groups/group-1/binding');
  expect(put.json).toEqual({ companyId: 'company-1', contactId: 'contact-1' });
});

it('lists WhatsApp’s customers on its own page, each one a customer rather than a group', async () => {
  await setup(
    reader,
    {
      whatsapp: [
        {
          ...discordChannel,
          id: 'group-4',
          chatId: '447911123456',
          name: 'Sam +447911123456',
          waiting: 2,
        },
      ],
    },
    '/channel-groups/whatsapp',
  );
  expect(
    await screen.findByRole('heading', { name: 'WhatsApp customers' }),
  ).toBeTruthy();
  expect(await screen.findByText('Sam +447911123456')).toBeTruthy();
  expect(screen.getByText('2 waiting for a binding')).toBeTruthy();
  expect(screen.getByRole('columnheader', { name: 'Customer' })).toBeTruthy();
  // Internal and external mean nothing for one person's number.
  expect(screen.queryByText('Internal')).toBeNull();
});

it('binds a WeChat customer to a company and a contact, asking for both', async () => {
  const user = userEvent.setup();
  const customer = { ...discordChannel, id: 'group-5', name: 'Lin' };
  const api = await setup(
    manager,
    { wechat: [customer] },
    '/channel-groups/wechat/groups/group-5/binding',
    (call) =>
      call.method === 'PUT' &&
      call.path === 'supportWechat/groups/group-5/binding'
        ? {
            data: {
              ...customer,
              company: { id: 'company-1', name: 'Acme', logo: null },
              contact: { id: 'contact-1', name: 'Fay' },
            },
          }
        : undefined,
  );
  const dialog = await screen.findByRole('dialog');
  await user.click(within(dialog).getByRole('combobox', { name: /Company/ }));
  await user.click(await screen.findByRole('option', { name: 'Acme' }));
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(
    await screen.findByText('Choose a contact of this company'),
  ).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(false);
  await user.click(
    within(dialog).getByRole('combobox', { name: /Default contact/ }),
  );
  await user.click(await screen.findByRole('option', { name: 'Fay' }));
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const put = api.mock.calls.find(([call]) => call.method === 'PUT')![0];
  expect(put.path).toBe('supportWechat/groups/group-5/binding');
  expect(put.json).toEqual({ companyId: 'company-1', contactId: 'contact-1' });
});

it('asks for a company before binding a Slack channel through Slack’s endpoints', async () => {
  const user = userEvent.setup();
  const api = await setup(
    manager,
    { slack: [{ ...slackChannel, company: null }] },
    '/channel-groups/slack/groups/group-2/binding',
  );
  const dialog = await screen.findByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Choose an active company')).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(false);
  await user.click(within(dialog).getByRole('combobox', { name: /Company/ }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) => call.path === 'supportSlack/companyOptions',
      ),
    ).toBe(true),
  );
});

it('unbinds a Slack channel through Slack’s endpoint after confirming', async () => {
  const user = userEvent.setup();
  const api = await setup(
    manager,
    { slack: [slackChannel] },
    '/channel-groups/slack',
    (call) =>
      call.method === 'DELETE'
        ? new Response(null, { status: 204 })
        : undefined,
  );
  await user.click(await screen.findByRole('button', { name: 'acme-support' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Unbind' }));
  const confirm = await screen.findByRole('alertdialog');
  await user.click(within(confirm).getByRole('button', { name: 'Unbind' }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'DELETE' &&
          call.path === 'supportSlack/groups/group-2/binding',
      ),
    ).toBe(true),
  );
});

it('leaves a channel’s settings with its connection, and says where its groups are', async () => {
  const api = vi.fn((call: ApiCall) =>
    call.method === 'GET' && call.path === 'supportFeishu'
      ? {
          data: {
            configured: true,
            appId: 'cli_1',
            domain: 'feishu',
            enabled: true,
            botName: 'Support Bot',
            connection: { state: 'connected', error: null },
          },
        }
      : new Response(null, { status: 404 }),
  );
  await renderSupport(
    <Routes>
      <Route path='/settings/feishu' element={<FeishuPage />} />
    </Routes>,
    {
      api,
      grants: { 'resource:support.feishu': ['read', 'update'] },
      route: '/settings/feishu',
    },
  );
  const link = await screen.findByRole('button', {
    name: 'Manage',
  });
  expect(link.closest('a')?.getAttribute('href')).toContain(
    '/channel-groups/feishu',
  );
  expect(api.mock.calls.some(([call]) => call.path.endsWith('/groups'))).toBe(
    false,
  );
});

it('filters a channel’s groups by words, company and messages, and says when none matches', async () => {
  const bound = {
    ...feishuGroup,
    id: 'group-4',
    chatId: 'oc_4',
    name: 'Acme 客户群',
    company: { id: 'company-1', name: 'Acme', logo: null },
    waiting: 0,
    failed: 1,
  };
  await setup(
    reader,
    { feishu: [feishuGroup, bound] },
    '/channel-groups/feishu?company=unbound',
  );
  // From the address: only the group with no company yet, the chip saying so.
  expect(await screen.findByText('客户群')).toBeTruthy();
  expect(screen.queryByText('Acme 客户群')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Remove the Company filter' }),
  ).toBeTruthy();

  await userEvent.click(screen.getByRole('button', { name: /^Filters/u }));
  // The menu starts with its search box.
  expect(
    await screen.findByRole('textbox', { name: 'Search groups' }),
  ).toBeTruthy();
  await userEvent.click(
    await screen.findByRole('menuitem', { name: 'Messages to deal with' }),
  );
  await userEvent.click(
    await screen.findByRole('menuitemradio', { name: 'Has failed messages' }),
  );
  await userEvent.keyboard('{Escape}');
  // Unbound and failed together: nothing, with Clear beside the list.
  expect(await screen.findByText('No matching results')).toBeTruthy();
});

it('counts each group’s tickets, the ones not yet done first', async () => {
  await setup(
    reader,
    {
      feishu: [
        { ...feishuGroup, tickets: 5, openTickets: 2 },
        {
          ...feishuGroup,
          id: 'group-5',
          chatId: 'oc_5',
          name: '空群',
          tickets: 0,
          openTickets: 0,
        },
      ],
    },
    '/channel-groups/feishu',
  );
  const busy = (await screen.findByText('客户群')).closest('tr')!;
  // The counts are one link, to All tickets narrowed to the group.
  const counts = within(busy).getByRole('link', { name: /Open 2/u });
  expect(counts.textContent).toContain('Open 2 / Total 5');
  expect(counts.getAttribute('href')).toMatch(
    /\/tickets\/everything\?imGroup=group-1$/u,
  );
  const quiet = screen.getByText('空群').closest('tr')!;
  expect(within(quiet).queryByText(/Total/u)).toBeNull();
});

it('shows a group’s default contact with its avatar, opening the contact over the page', async () => {
  await setup(
    reader,
    { feishu: [{ ...feishuGroup, contact: { id: 'contact-1', name: 'Fay' } }] },
    '/channel-groups/feishu',
  );
  const contact = await screen.findByRole('link', { name: /Fay/u });
  expect(contact.getAttribute('href')).toMatch(
    /\/channel-groups\/feishu\/contacts\/contact-1$/u,
  );
  expect(contact.querySelector('[data-slot="avatar"]')).not.toBeNull();
});

it('lists a channel’s groups a page at a time', async () => {
  const many = Array.from({ length: 25 }, (_, index) => ({
    ...feishuGroup,
    id: `group-${index + 1}`,
    chatId: `oc_${index + 1}`,
    name: `群 ${String(index + 1).padStart(2, '0')}`,
  }));
  await setup(reader, { feishu: many }, '/channel-groups/feishu');
  expect(await screen.findByText('群 01')).toBeInTheDocument();
  // Twenty on the first page; the rest on the next.
  expect(screen.getByText('群 20')).toBeInTheDocument();
  expect(screen.queryByText('群 21')).not.toBeInTheDocument();
});

it('says a binding that was not saved above its fields', async () => {
  const user = userEvent.setup();
  await setup(
    manager,
    {
      slack: [{ ...slackChannel, company: { id: 'company-1', name: 'Acme' } }],
    },
    '/channel-groups/slack/groups/group-2/binding',
    (call) => (call.method === 'PUT' ? apiError(400) : undefined),
  );
  const dialog = await screen.findByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  expectFailureAbove(
    await screen.findByText(enUS.supportEdit.saveFailed),
    within(dialog).getByRole('combobox', { name: /Company/ }),
  );
});
