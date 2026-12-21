import type { ApiCall } from '@nocobase/app-testing/client';
import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { AckEditor } from '../../client/pages/support/ack-editor.js';
import { ConnectionAutoRepliesTab } from '../../client/components/connection-auto-replies-tab.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.imChannel.autoReplies;

const connection = (platform: string): ConnectionView => ({
  id: 'connection-1',
  platform,
  name: 'Bot',
  enabled: true,
  settings: {},
  identity: null,
  capabilities: ['messaging'],
  capabilityChecks: null,
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  secretsSet: [],
  platformRegistered: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

const texts = { ack: {}, unbound: {}, filesNotSent: {} };

async function setup(grants: Grants, platform = 'slack') {
  const api = vi.fn((call: ApiCall) =>
    call.method === 'GET' && call.path === 'supportSlack/autoReplies'
      ? { data: { ackEnabled: true, texts } }
      : new Response(null, { status: 404 }),
  );
  await renderSupport(
    <ConnectionAutoRepliesTab connection={connection(platform)} editable />,
    { route: '/settings/connections/connection-1', grants, api },
  );
  return api;
}

it('edits the platform’s auto-replies for one who may update its Support settings', async () => {
  const api = await setup({ 'resource:support.slack': ['read', 'update'] });
  // The switch turns only the new ticket confirmation on and off, so it sits in that text's label.
  expect(
    await screen.findByRole('switch', { name: copy.ackEnabled }),
  ).toBeChecked();
  expect(screen.getByLabelText(copy.ack)).toBeInTheDocument();
  // The tab names it: the form alone, with no heading or line above it.
  expect(screen.queryByText(copy.hint)).toBeNull();
  expect(screen.queryByRole('heading', { name: copy.title })).toBeNull();
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({ path: 'supportSlack/autoReplies' }),
  );
});

it('shows nothing to one who may not read the platform’s Support settings, or on a platform Support does not answer on', async () => {
  const api = await setup({});
  expect(screen.queryByRole('switch', { name: copy.ackEnabled })).toBeNull();
  cleanup();
  await setup({ 'resource:support.github': ['read', 'update'] }, 'github');
  expect(screen.queryByRole('switch', { name: copy.ackEnabled })).toBeNull();
  expect(api).not.toHaveBeenCalled();
});

it('opens standalone and shared replies in Japanese without replacing other languages', async () => {
  const onChange = vi.fn();
  const { container } = await renderSupport(
    <>
      <AckEditor
        kind='webForm'
        label='Confirmation'
        texts={{ 'en-US': 'Hello', 'ja-JP': '受付' }}
        disabled={false}
        onChange={onChange}
      />
      <ConnectionAutoRepliesTab connection={connection('slack')} editable />
    </>,
    {
      route: '/settings/connections/connection-1',
      locale: 'ja-JP',
      grants: { 'resource:support.slack': ['read', 'update'] },
      api: () => ({ data: { ackEnabled: true, texts } }),
    },
  );
  const field = await screen.findByDisplayValue('受付');
  fireEvent.change(field, { target: { value: '新規' } });
  expect(onChange).toHaveBeenCalledWith({ 'en-US': 'Hello', 'ja-JP': '新規' });
  await screen.findByRole('switch');
  const editors = container.querySelectorAll('textarea[lang]');
  expect(editors.length).toBeGreaterThan(1);
  for (const editor of editors) expect(editor).toHaveAttribute('lang', 'ja-JP');
});
