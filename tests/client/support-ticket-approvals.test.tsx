import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TooltipProvider } from '../../client/components/ui/tooltip';
import enUS from '../../client/locales/en-US.js';
import { TicketApprovalsCard } from '../../client/pages/support/tickets/detail/approvals-card.js';
import { apiError, renderSupport } from '../helpers/support-client.js';

// The ticket page's Approvals card over the approvals plugin (`approvals/support-request/`): the documents linked to
// the ticket by `refKey` `ticket:<number>`, each opening its page in the approval center (`/approvals/<id>`), and Start
// approval, which saves a draft on the ticket and opens it there.

const copy = enUS.approvals.card;

const documents = [
  {
    id: '41',
    refKey: 'ticket:1009',
    approvalKey: 'support-request',
    name: 'Support request',
    icon: 'badge-check',
    title: '#1009 Export fails',
    summary: {},
    summaryTitles: {},
    status: 'running',
    initiator: { id: 'agent-1', nickname: 'Agent One' },
    versionNo: 1,
    currentNodeKey: 'supervisor',
    currentNodeName: 'Supervisor',
    startedAt: '2026-12-20T08:00:00.000Z',
    endedAt: null,
  },
  {
    id: '40',
    refKey: 'ticket:1009',
    approvalKey: 'support-request',
    name: 'Support request',
    icon: 'badge-check',
    title: '',
    summary: {},
    summaryTitles: {},
    status: 'draft',
    initiator: { id: 'agent-1', nickname: 'Agent One' },
    versionNo: 1,
    currentNodeKey: null,
    currentNodeName: null,
    startedAt: null,
    endedAt: null,
  },
];

let documentsAnswer: () => unknown;
let startable: { key: string }[];

const api = vi.fn((call: ApiCall): unknown => {
  const { method, path } = call;
  if (method === 'GET' && path === 'approvalFlows/documents')
    return documentsAnswer();
  if (method === 'GET' && path === 'approvalFlows') return { data: startable };
  if (method === 'GET' && path === 'approvalFlows/support-request/startForm')
    return {
      data: {
        viewerId: 'agent-1',
        key: 'support-request',
        versionId: 'v-7',
        revision: 3,
        versionNo: 1,
        name: 'Support request',
        icon: 'badge-check',
        fields: [],
        draftAllowed: true,
        ui: null,
      },
    };
  if (method === 'POST' && path === 'approvalFlows/support-request/documents')
    return { data: { ...documents[1], id: '42' } };
  return apiError(404, 'NOT_HANDLED');
});

function render(canHandle = true) {
  return renderSupport(
    <TooltipProvider>
      <Routes>
        <Route
          path='/card'
          element={
            <TicketApprovalsCard
              ticketNumber={1009}
              canHandle={canHandle}
              revision={0}
            />
          }
        />
        <Route path='*' element={<p>Elsewhere</p>} />
      </Routes>
    </TooltipProvider>,
    { route: '/card', grants: {}, api },
  );
}

const location = () => screen.getByTestId('location').textContent ?? '';

beforeEach(() => {
  api.mockClear();
  documentsAnswer = () => ({
    data: documents,
    meta: { total: 2, page: 1, pageSize: 50 },
  });
  startable = [{ key: 'support-request' }];
});

describe('ticket approvals card', () => {
  it('lists the documents linked to the ticket, each opening its page in the approval center', async () => {
    await render();
    const card = await screen.findByRole('region', { name: copy.title });
    const running = await within(card).findByRole('link', {
      name: '#1009 Export fails',
    });
    expect(running).toHaveAttribute('href', '/approvals/41');
    expect(within(card).getByText(enUS.approvals.status.running)).toBeVisible();
    // A draft has no title yet: it reads as the approval's name.
    expect(
      within(card).getByRole('link', { name: 'Support request' }),
    ).toHaveAttribute('href', '/approvals/40');
    expect(within(card).getByText(enUS.approvals.status.draft)).toBeVisible();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'approvalFlows/documents',
        query: expect.objectContaining({ refKey: 'ticket:1009' }),
      }),
    );
  });

  it('starts a draft on the ticket and opens it in the approval center', async () => {
    const user = userEvent.setup();
    await render();
    await user.click(await screen.findByRole('button', { name: copy.start }));
    await waitFor(() => expect(location()).toBe('/approvals/42'));
    const post = api.mock.calls
      .map(([call]) => call)
      .find((call) => call.method === 'POST');
    expect(post?.json).toMatchObject({
      versionId: 'v-7',
      revision: 3,
      values: {},
      submit: false,
      refKey: 'ticket:1009',
      requestId: expect.any(String),
    });
  });

  it('offers no start to who may not handle the ticket or start the approval', async () => {
    await render(false);
    expect(
      await screen.findByRole('link', { name: '#1009 Export fails' }),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: copy.start })).toBeNull();
    // Who may start no approval is not asked which ones they may.
    expect(api.mock.calls.some(([call]) => call.path === 'approvalFlows')).toBe(
      false,
    );
  });

  it('shows nothing when no approval is visible and none may be started', async () => {
    documentsAnswer = () => ({
      data: [],
      meta: { total: 0, page: 1, pageSize: 50 },
    });
    startable = [];
    await render();
    await waitFor(() =>
      expect(
        api.mock.calls.some(([call]) => call.path === 'approvalFlows'),
      ).toBe(true),
    );
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: copy.title })).toBeNull(),
    );
  });

  it('says so, with a way to try again, when the documents cannot be read', async () => {
    documentsAnswer = () => apiError(500);
    await render();
    expect(await screen.findByText(copy.failed)).toBeVisible();
    documentsAnswer = () => ({
      data: documents,
      meta: { total: 2, page: 1, pageSize: 50 },
    });
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /retry/iu }));
    expect(
      await screen.findByRole('link', { name: '#1009 Export fails' }),
    ).toBeVisible();
  });
});
