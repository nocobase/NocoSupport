import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import FeishuPage from '../../client/pages/support/feishu/index.js';
import { ImSentMark } from '../../client/pages/support/im-channel/reply-mark.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

afterEach(cleanup);

const manager: Grants = { 'settings:support.feishu': ['read', 'update'] };
const reader: Grants = { 'settings:support.feishu': ['read'] };
const unset = {
  configured: false,
  appId: null,
  domain: 'feishu',
  enabled: false,
  botName: null,
  connection: { state: 'off', error: null },
};
const connected = {
  configured: true,
  appId: 'cli_1',
  domain: 'feishu',
  enabled: true,
  botName: 'Support Bot',
  connection: { state: 'connected', error: null },
};
const waitingGroup = {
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

function Pages() {
  return (
    <Routes>
      <Route path='/settings/feishu' element={<FeishuPage />} />
    </Routes>
  );
}

async function setup(
  grants: Grants,
  app: unknown,
  groups: unknown[],
  respond?: (call: ApiCall) => unknown,
  route = '/settings/feishu',
) {
  const api = vi.fn((call: ApiCall) => {
    const answer = respond?.(call);
    if (answer !== undefined) return answer;
    if (call.method === 'GET' && call.path === 'supportFeishu')
      return { data: app };
    if (call.method === 'GET' && call.path === 'supportFeishu/groups')
      return { data: groups, meta: { total: groups.length } };
    if (call.path === 'supportFeishu/companyOptions')
      return { data: [{ id: 'company-1', name: 'Acme' }], meta: { total: 1 } };
    if (call.path === 'supportFeishu/contactOptions')
      return { data: [{ id: 'contact-1', name: 'Fay' }], meta: { total: 1 } };
    return new Response(null, { status: 404 });
  });
  await renderSupport(<Pages />, { api, grants, route });
  return api;
}

it('asks for credentials before connecting, and sends them once', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, unset, [], (call) =>
    call.method === 'PUT' && call.path === 'supportFeishu'
      ? { data: connected }
      : undefined,
  );
  // The form is read-only until the permissions have loaded.
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(await screen.findByText('Enter the App ID')).toBeTruthy();
  expect(screen.getByText('Enter the App Secret')).toBeTruthy();
  expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(false);

  await user.type(screen.getByLabelText(/App ID/), 'cli_1');
  await user.type(screen.getByLabelText(/App Secret/), 'the-secret');
  await user.click(screen.getByRole('button', { name: 'Save and connect' }));
  await waitFor(() =>
    expect(api.mock.calls.some(([call]) => call.method === 'PUT')).toBe(true),
  );
  expect(
    api.mock.calls.find(([call]) => call.method === 'PUT')![0].json,
  ).toEqual({
    appId: 'cli_1',
    appSecret: 'the-secret',
    domain: 'feishu',
    enabled: true,
  });
});

it('keeps a saved secret unless a new one is typed, and says when Feishu refuses', async () => {
  const user = userEvent.setup();
  const api = await setup(manager, connected, [], (call) =>
    call.method === 'PUT'
      ? apiError(400, 'FEISHU_CREDENTIALS_REFUSED', {
          metadata: { code: '10014' },
        })
      : undefined,
  );
  expect(await screen.findByText('Connected')).toBeTruthy();
  expect(screen.getByText('Bot: Support Bot')).toBeTruthy();
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(
    await screen.findByText(/Feishu refused these credentials \(code 10014\)/),
  ).toBeTruthy();
  const put = api.mock.calls.find(([call]) => call.method === 'PUT')![0];
  expect(put.json).not.toHaveProperty('appSecret');
});

it('only a manager may change the connection; the groups are on the group chats page', async () => {
  await setup(reader, connected, [waitingGroup]);
  expect(
    await screen.findByRole('button', { name: 'Open Feishu groups' }),
  ).toBeTruthy();
  expect(screen.queryByText('客户群')).toBeNull();
  expect(screen.getByLabelText(/App ID/)).toHaveProperty('disabled', true);
  expect(screen.queryByRole('button', { name: 'Save and connect' })).toBeNull();
});

it('sets what the bot says by itself, each text in the language picked, and turns the acknowledgement off', async () => {
  const user = userEvent.setup();
  const langs = [
    'zh-CN',
    'en-US',
    'zh-TW',
    'ja-JP',
    'es-ES',
    'pt-BR',
    'fr-FR',
    'de-DE',
    'vi-VN',
    'id-ID',
    'ko-KR',
    'ru-RU',
  ];
  const all = (text: string) =>
    Object.fromEntries(
      langs.map((language) => [language, `${text} ${language}`]),
    );
  const replies = {
    ackEnabled: true,
    texts: {
      ack: all('ack'),
      unbound: all('unbound'),
      filesNotSent: all('files'),
    },
  };
  const api = await setup(manager, connected, [], (call) =>
    call.path === 'supportFeishu/autoReplies'
      ? {
          data:
            call.method === 'PUT'
              ? { ...replies, ...(call.json as object) }
              : replies,
        }
      : undefined,
  );
  expect(await screen.findByText('Automatic replies')).toBeTruthy();
  // A group's bot never tells anyone they are not yet recognised.
  expect(screen.queryByText('Not yet recognised')).toBeNull();
  expect(screen.getByText('Attachments not sent')).toBeTruthy();
  await user.click(
    screen.getByRole('switch', { name: 'Confirm a new ticket in its thread' }),
  );
  await user.click(screen.getAllByRole('button', { name: 'Save' }).at(-1)!);
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'PUT' && call.path === 'supportFeishu/autoReplies',
      ),
    ).toBe(true),
  );
  const put = api.mock.calls.find(
    ([call]) =>
      call.method === 'PUT' && call.path === 'supportFeishu/autoReplies',
  )![0];
  expect(put.json).toMatchObject({ ackEnabled: false });
  expect((put.json as any).texts.ack['ja-JP']).toBe('ack ja-JP');
});

it('says beside a reply that did not get through why, and sends it again only for who may and where it can help', async () => {
  const user = userEvent.setup();
  const failed = {
    id: 'delivery-1',
    kind: 'reply',
    state: 'failed',
    error: '230002',
  } as const;
  const onRetry = vi.fn();
  await renderSupport(
    <ImSentMark
      source='feishu'
      delivery={failed}
      bot='Support Bot'
      onRetry={onRetry}
    />,
    { grants: {}, route: '/' },
  );
  expect(screen.getByText('Bot Support Bot · not sent')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  expect(onRetry).toHaveBeenCalledOnce();
  cleanup();
  // Who may not handle the ticket is not offered it.
  await renderSupport(<ImSentMark source='feishu' delivery={failed} />, {
    grants: {},
    route: '/',
  });
  expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  cleanup();
  // A topic closed in Feishu is said as such, and no retry helps.
  await renderSupport(
    <ImSentMark
      source='feishu'
      delivery={{ ...failed, error: 'TOPIC_CLOSED' }}
      onRetry={onRetry}
    />,
    { grants: {}, route: '/' },
  );
  expect(screen.getByText('not sent: the topic is closed')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
});
