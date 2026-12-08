import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { ImReplyWindow } from '../../client/pages/support/im-channel/reply-window.js';
import WechatBindingPage from '../../client/pages/support/wechat/binding.js';
import WechatPage from '../../client/pages/support/wechat/index.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

afterEach(cleanup);

const manager: Grants = { 'settings:support.wechat': ['read', 'update'] };
const reader: Grants = { 'settings:support.wechat': ['read'] };
const unset = {
  configured: false,
  enabled: false,
  corpId: null,
  locale: 'zh-CN',
  lastCallbackAt: null,
  connection: { state: 'off', error: null },
};
const connected = {
  ...unset,
  configured: true,
  enabled: true,
  corpId: 'wwcorp',
  connection: { state: 'connected', error: null },
};
const setup = {
  path: '/main/webhooks/wechat',
  token: 'token-1',
  encodingAesKey: 'k'.repeat(43),
};

function Pages() {
  return (
    <Routes>
      <Route path='/settings/wechat' element={<WechatPage />}>
        <Route path='groups/:groupId/binding' element={<WechatBindingPage />} />
      </Route>
    </Routes>
  );
}

async function page(
  grants: Grants,
  app: unknown,
  respond?: (call: ApiCall) => unknown,
) {
  const api = vi.fn((call: ApiCall) => {
    const answer = respond?.(call);
    if (answer !== undefined) return answer;
    if (call.method === 'GET' && call.path === 'supportWechat')
      return { data: app };
    if (call.method === 'GET' && call.path === 'supportWechat/groups')
      return { data: [], meta: { total: 0 } };
    if (call.method === 'GET' && call.path === 'supportWechat/callbackSetup')
      return { data: setup };
    if (call.method === 'GET' && call.path === 'supportWechat/accounts')
      return { data: [{ openKfId: 'wk1', name: 'Acme Help' }] };
    return new Response(null, { status: 404 });
  });
  await renderSupport(<Pages />, { api, grants, route: '/settings/wechat' });
  return api;
}

const putOf = (api: Awaited<ReturnType<typeof page>>) =>
  api.mock.calls.find(([call]) => call.method === 'PUT')?.[0].json;

it('asks for the ID and secret, and shows nothing of WeCom’s side until connected', async () => {
  const user = userEvent.setup();
  const api = await page(manager, unset, (call) =>
    call.method === 'PUT' ? { data: connected } : undefined,
  );
  await user.click(
    await screen.findByRole('button', { name: 'Save and connect' }),
  );
  expect(await screen.findByText('Enter the Corp ID')).toBeTruthy();
  expect(screen.getByText('Enter the app secret')).toBeTruthy();
  expect(putOf(api)).toBeUndefined();
  expect(screen.queryByText('Callback')).toBeNull();
  // The language reads as a language, not as its code.
  expect(screen.queryByText('zh-CN')).toBeNull();

  await user.type(screen.getByLabelText(/Corp ID/), 'wwcorp');
  await user.type(screen.getByLabelText(/App secret/), 'secret-1');
  await user.click(screen.getByRole('button', { name: 'Save and connect' }));
  await waitFor(() => expect(putOf(api)).toBeDefined());
  expect(putOf(api)).toEqual({
    corpId: 'wwcorp',
    appSecret: 'secret-1',
    enabled: true,
  });
});

it('hands over what to paste, gets an account’s link, and says what to do about an untrusted IP', async () => {
  const user = userEvent.setup();
  const api = await page(manager, connected, (call) => {
    if (call.method === 'PUT')
      return apiError(400, 'WECHAT_REFUSED', { metadata: { code: '60020' } });
    if (call.method === 'POST')
      return { data: { url: 'https://work.weixin.qq.com/kf/abc' } };
    return undefined;
  });
  expect(await screen.findByText('Callback')).toBeTruthy();
  expect(screen.getByText('EncodingAESKey')).toBeTruthy();
  expect(screen.getByText('Nothing received from WeCom yet')).toBeTruthy();

  await user.click(await screen.findByRole('button', { name: 'Get link' }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(
        ([call]) => call.path === 'supportWechat/accounts/wk1/link',
      ),
    ).toBe(true),
  );
  expect(
    await screen.findByDisplayValue('https://work.weixin.qq.com/kf/abc'),
  ).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Save and connect' }));
  expect(await screen.findByText(/Add its public IP address/)).toBeTruthy();
  // The saved secret stays when none is typed.
  expect(putOf(api)).toEqual({
    corpId: 'wwcorp',
    enabled: true,
  });
});

it('shows someone who may only read neither the callback’s secrets nor a way to change anything', async () => {
  const api = await page(reader, connected);
  expect(await screen.findByText('Acme Help')).toBeTruthy();
  expect(screen.queryByText('Callback')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save and connect' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Get link' })).toBeNull();
  expect(
    api.mock.calls.some(
      ([call]) => call.path === 'supportWechat/callbackSetup',
    ),
  ).toBe(false);
});

const thread = {
  group: { name: 'Nick' },
  replyWindowUntil: '2026-11-07T10:00:00.000Z',
  replyWindowOpen: true,
  replyWindowHours: 48,
  replyMessagesLeft: 3,
  deliveries: [],
};

async function panel(data: unknown) {
  const api = vi.fn((call: ApiCall) =>
    call.method === 'GET' && call.path === 'tickets/t1/imThread'
      ? { data }
      : new Response(null, { status: 404 }),
  );
  await renderSupport(
    <ImReplyWindow ticketId='t1' source='wechat' revision={1} />,
    { api, grants: {}, route: '/tickets/all/t1' },
  );
}

it('says on a ticket how many messages are left', async () => {
  await panel(thread);
  expect(
    await screen.findByText(/3 more messages can reach them/),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Send a template' })).toBeNull();
});

it('hands the reply box WeChat’s rule when the five are used or the 48 hours are past, saying nothing here', async () => {
  const onShut = vi.fn();
  const shown = async (data: unknown) => {
    const api = vi.fn((call: ApiCall) =>
      call.method === 'GET' && call.path === 'tickets/t1/imThread'
        ? { data }
        : new Response(null, { status: 404 }),
    );
    await renderSupport(
      <ImReplyWindow
        ticketId='t1'
        source='wechat'
        revision={1}
        onShut={onShut}
      />,
      { api, grants: {}, route: '/tickets/all/t1' },
    );
  };
  await shown({ ...thread, replyMessagesLeft: 0 });
  await waitFor(() =>
    expect(onShut).toHaveBeenLastCalledWith(
      expect.stringContaining('at most five messages'),
    ),
  );
  expect(screen.queryByText(/reach them/)).toBeNull();
  cleanup();
  await shown({ ...thread, replyWindowOpen: false });
  // Past the window, what is left does not matter.
  await waitFor(() =>
    expect(onShut).toHaveBeenLastCalledWith(
      expect.stringContaining('within 48 hours'),
    ),
  );
});
