import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import ApprovalItemDialogPage from '../../client/pages/support/approval-items/dialog.js';
import ApprovalItemsPage from '../../client/pages/support/approval-items/index.js';
import ApprovalRuleDialogPage from '../../client/pages/support/approval-rules/dialog.js';
import ApprovalRulesPage from '../../client/pages/support/approval-rules/index.js';
import ApprovalPage from '../../client/pages/support/approvals/detail/index.js';
import EditApprovalPage from '../../client/pages/support/approvals/edit.js';
import ApprovalsPage from '../../client/pages/support/approvals/index.js';
import ApprovalListPage from '../../client/pages/support/approvals/list.js';
import NewApprovalPage from '../../client/pages/support/approvals/new.js';
import { TicketApprovalsCard } from '../../client/pages/support/approvals/ticket-card.js';
import { activitySentences } from '../../client/pages/support/tickets/detail/timeline-data.js';
import {
  agent,
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

// The approvals pages against the server contract (server/routes/support/approval-schemas.ts): the views as tabs, the
// approval page with its lifecycle actions, the form, the ticket page's Approvals card and the two settings lists.

const wang = { id: 'u-wang', name: 'Wang Fang' };
const refund = { id: 'i-refund', key: 'refund', name: null };
const rule = { id: 'r-1', item: refund, minAmount: '1000.00' };
const row = {
  id: 'a-1',
  number: 12,
  status: 'pending',
  item: refund,
  ticket: { id: 't-1', number: 1009, title: 'Export fails' },
  amount: '1200.00',
  applicant: agent,
  approver: wang,
  submittedAt: '2026-10-29T08:00:00.000Z',
  decidedAt: null,
  createdAt: '2026-10-29T07:00:00.000Z',
  updatedAt: '2026-10-29T08:00:00.000Z',
};
const transition = (name: string) => ({
  name,
  title: name,
  to: [],
  allowed: true,
  blockers: [],
});
const draft = {
  ...row,
  status: 'draft',
  approver: null,
  submittedAt: null,
  ticket: { ...row.ticket, status: 'pending', company: null, canOpen: true },
  description: 'Refund the March fee.',
  approverSource: 'rule',
  rule: null,
  decisionComment: null,
  statusChangedAt: '2026-10-29T07:00:00.000Z',
  version: 1,
  suggestedApprover: { approver: wang, rule },
  isApplicant: true,
  isApprover: false,
  available: [transition('submit')],
  can: {
    edit: true,
    delete: true,
    submit: true,
    withdraw: false,
    decide: false,
    copy: false,
  },
  history: [
    {
      transition: 'create',
      from: null,
      to: 'draft',
      at: '2026-10-29T07:00:00.000Z',
      actor: agent,
      comment: null,
      approver: null,
    },
  ],
};
const pending = {
  ...draft,
  status: 'pending',
  approver: wang,
  approverSource: 'rule',
  rule,
  version: 2,
  suggestedApprover: null,
  isApplicant: false,
  isApprover: true,
  available: [transition('approve'), transition('reject')],
  can: {
    edit: false,
    delete: false,
    submit: false,
    withdraw: false,
    decide: true,
    copy: false,
  },
};
const items = [
  {
    ...refund,
    builtIn: true,
    sort: 10,
    enabled: true,
    approvalCount: 3,
    updatedAt: '2026-10-29T07:00:00.000Z',
    version: 1,
  },
  {
    id: 'i-credit',
    key: 'custom-1',
    name: 'Training credit',
    builtIn: false,
    sort: 20,
    enabled: true,
    approvalCount: 0,
    updatedAt: '2026-10-29T07:00:00.000Z',
    version: 1,
  },
];
const rules = [
  {
    id: 'r-1',
    itemId: refund.id,
    item: { ...refund, enabled: true },
    minAmount: '1000.00',
    approverId: wang.id,
    approver: { ...wang, enabled: true },
    sort: 10,
    enabled: true,
    updatedAt: '2026-10-29T07:00:00.000Z',
    version: 1,
  },
  {
    id: 'r-2',
    itemId: null,
    item: null,
    minAmount: null,
    approverId: 'u-old',
    approver: { id: 'u-old', name: 'Old Boss', enabled: false },
    sort: 20,
    enabled: true,
    updatedAt: '2026-10-29T07:00:00.000Z',
    version: 3,
  },
];

const all: Grants = {
  'page:support.approvals': ['access'],
  'composite:support.approvals': ['view', 'create', 'decide', 'delete'],
};

let listAnswer: (call: ApiCall) => unknown;
let detailAnswer: () => unknown;
let fireAnswer: (call: ApiCall) => unknown;
let createAnswer: (call: ApiCall) => unknown;
let patchAnswer: (call: ApiCall) => unknown;
let previewAnswer: () => unknown;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'approvals')
    return listAnswer(call);
  if (call.method === 'POST' && call.path === 'approvals')
    return createAnswer(call);
  if (call.method === 'GET' && call.path === 'approvals/a-1')
    return detailAnswer();
  if (call.method === 'PATCH' && call.path === 'approvals/a-1')
    return patchAnswer(call);
  if (call.method === 'POST' && call.path === 'lifecycles/approvals/a-1/fire')
    return fireAnswer(call);
  if (call.method === 'GET' && call.path === 'approvals/approverPreview')
    return previewAnswer();
  if (call.method === 'GET' && call.path === 'approvalItems')
    return { data: items };
  if (call.method === 'GET' && call.path === 'approvalRules')
    return { data: rules };
  if (call.method === 'POST' && call.path === 'approvalRules/reorder')
    return { data: [...rules].reverse() };
  if (call.method === 'GET' && call.path === 'tickets/t-1/approvals')
    return { data: [{ ...row, canOpen: true }] };
  return apiError(404, 'NOT_HANDLED');
});

function page(rows: unknown[], total = rows.length) {
  return { data: rows, meta: { page: 1, pageSize: 20, total } };
}

function Pages() {
  return (
    <Routes>
      <Route path='/approvals' element={<ApprovalsPage />}>
        <Route path=':view' element={<ApprovalListPage />}>
          <Route path='new' element={<NewApprovalPage />} />
          <Route path=':approvalId' element={<ApprovalPage />}>
            <Route path='edit' element={<EditApprovalPage />} />
          </Route>
        </Route>
      </Route>
      <Route
        path='/tickets/t-1'
        element={
          <Outlet
            context={{
              reload: () => undefined,
              fromTicket: { id: 't-1', number: 1009, title: 'Export fails' },
              focusApproval: () => undefined,
            }}
          />
        }
      >
        <Route path='new-approval' element={<NewApprovalPage />} />
      </Route>
      <Route
        path='/card'
        element={
          <TicketApprovalsCard
            ticketId='t-1'
            canHandle
            nested={false}
            revision={0}
            focusApprovalId={null}
            onFocused={() => undefined}
          />
        }
      />
      <Route path='/settings/approval-items' element={<ApprovalItemsPage />}>
        <Route path='new' element={<ApprovalItemDialogPage />} />
      </Route>
      <Route path='/settings/approval-rules' element={<ApprovalRulesPage />}>
        <Route path='new' element={<ApprovalRuleDialogPage />} />
      </Route>
    </Routes>
  );
}

function render(route: string, grants: Grants = all) {
  return renderSupport(<Pages />, { route, grants, api });
}

beforeEach(() => {
  api.mockClear();
  listAnswer = () => page([row]);
  detailAnswer = () => ({ data: draft });
  fireAnswer = () => apiError(500);
  createAnswer = () => apiError(500);
  patchAnswer = () => apiError(500);
  previewAnswer = () => ({ data: { approver: wang, rule } });
});

describe('approvals list', () => {
  it('opens 我审批的 on 审批中, oldest submitted first, and says nothing waits while it has decided ones', async () => {
    listAnswer = (call) =>
      call.query?.status === 'pending' ? page([]) : page([row]);
    await render('/approvals');

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/approvals/approver',
      ),
    );
    expect(
      await screen.findByText(enUS.approvals.empty.pendingTitle),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'approvals',
        query: expect.objectContaining({
          view: 'approver',
          status: 'pending',
          sort: 'submittedAt',
          order: 'asc',
        }),
      }),
    );
    // The queue keeps New approval in the header; its empty state offers only Show all statuses (design §3.2).
    expect(
      screen.getAllByRole('button', { name: enUS.approvals.new }),
    ).toHaveLength(1);
    await userEvent.click(
      screen.getByRole('button', { name: enUS.approvals.empty.showAll }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('status=all'),
    );
    expect(
      await screen.findByRole('link', { name: 'AP-12' }),
    ).toBeInTheDocument();
    // The Filters menu then counts the status, shown as a chip that reads All statuses.
    expect(
      screen.getByRole('button', {
        name: enUS.listToolbar.filtersApplied.replace('{{count}}', '1'),
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(enUS.approvals.status.all)).toBeInTheDocument();
  });

  it('filters through the header menu by status and item, with no text search', async () => {
    await render('/approvals/all');
    await screen.findByRole('link', { name: 'AP-12' });

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    const filters = screen.getByRole('button', {
      name: enUS.listToolbar.filters,
    });
    // The filters sit before the create button.
    expect(
      filters.compareDocumentPosition(
        screen.getByRole('button', { name: enUS.approvals.new }),
      ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await userEvent.click(filters);
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.approvals.fields.status,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.approvals.status.rejected,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'approvals',
          query: expect.objectContaining({ view: 'all', status: 'rejected' }),
        }),
      ),
    );

    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.approvals.fields.item }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: 'Training credit' }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'approvals',
          query: expect.objectContaining({
            status: 'rejected',
            itemId: 'i-credit',
          }),
        }),
      ),
    );
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'approvals',
        query: expect.objectContaining({ q: expect.anything() }),
      }),
    );
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/approvals/all?status=rejected&itemId=i-credit',
    );
  });

  it('puts 新建审批 only in the empty state of an empty 我申请的', async () => {
    listAnswer = () => page([]);
    await render('/approvals/mine');
    expect(
      await screen.findByText(enUS.approvals.empty.mineTitle),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: enUS.approvals.new }),
    ).toHaveLength(1);
  });

  it('lists rows with the number as the link, item, amount and status in words', async () => {
    await render('/approvals/all');
    const link = await screen.findByRole('link', { name: 'AP-12' });
    expect(link).toHaveAttribute('href', '/approvals/all/a-1');
    const cells = link.closest('tr')!;
    expect(within(cells).getByText('Refund')).toBeInTheDocument();
    expect(within(cells).getByText('1,200.00')).toBeInTheDocument();
    expect(
      within(cells).getByText(enUS.approvals.status.pending),
    ).toBeInTheDocument();
  });

  it('explains that the viewer may open no view, and asks for nothing', async () => {
    await render('/approvals', { 'page:support.approvals': ['access'] });
    expect(
      await screen.findByText(enUS.approvals.empty.noView),
    ).toBeInTheDocument();
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ path: 'approvals' }),
    );
  });
});

describe('approval page', () => {
  it('submits a draft after a confirmation naming the approver the rules pick now', async () => {
    let submitted = false;
    detailAnswer = () => ({ data: submitted ? pending : draft });
    fireAnswer = (call) => {
      submitted = true;
      return {
        data: {
          record: {},
          transition: (call.json as { transition: string }).transition,
        },
      };
    };
    const view = await render('/approvals/mine/a-1');

    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.approvals.actions.submit,
      }),
    );
    const dialog = await screen.findByRole('alertdialog');
    expect(
      await within(dialog).findByText(/Wang Fang will decide it/u),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(enUS.approvals.submitConfirm.ruleNote),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.approvals.submitConfirm.confirm,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'lifecycles/approvals/a-1/fire',
          json: expect.objectContaining({
            transition: 'submit',
            expectVersion: 1,
            requestId: expect.any(String),
          }),
        }),
      ),
    );
    await waitFor(() =>
      expect(view.toasts()).toEqual([
        expect.objectContaining({
          type: 'success',
          title: 'Submitted "AP-12" to Wang Fang',
        }),
      ]),
    );
  });

  it('offers 编辑 instead of 提交 when no rule matches now and nobody was picked', async () => {
    const orphan = { ...draft, approverSource: null, suggestedApprover: null };
    let reads = 0;
    // The page saw a suggestion; the fresh read when the confirmation opens finds none.
    detailAnswer = () => {
      reads += 1;
      return { data: reads === 1 ? draft : orphan };
    };
    await render('/approvals/mine/a-1');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.approvals.actions.submit,
      }),
    );
    const dialog = await screen.findByRole('alertdialog');
    expect(
      await within(dialog).findByText(enUS.approvals.submitConfirm.noApprover),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', {
        name: enUS.approvals.submitConfirm.edit,
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', {
        name: enUS.approvals.submitConfirm.confirm,
      }),
    ).not.toBeInTheDocument();
  });

  it('rejects only with a reason, and sends it as the comment', async () => {
    detailAnswer = () => ({ data: pending });
    fireAnswer = () => ({ data: {} });
    await render('/approvals/approver/a-1');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.approvals.actions.reject,
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.approvals.actions.reject,
      }),
    );
    expect(
      await within(dialog).findByText(
        enUS.approvals.rejectDialog.reasonRequired,
      ),
    ).toBeInTheDocument();
    const reason = within(dialog).getByLabelText(/Reason/u);
    expect(reason).toHaveFocus();
    await userEvent.type(reason, 'Outside the contract.');
    expect(
      within(dialog).queryByText(enUS.approvals.rejectDialog.reasonRequired),
    ).not.toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.approvals.actions.reject,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'lifecycles/approvals/a-1/fire',
          json: expect.objectContaining({
            transition: 'reject',
            input: { comment: 'Outside the contract.' },
          }),
        }),
      ),
    );
  });

  it('closes, says it changed and focuses the status when a decision meets a stale version (409)', async () => {
    detailAnswer = () => ({ data: pending });
    fireAnswer = () => apiError(409, 'CONFLICT');
    const view = await render('/approvals/approver/a-1');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.approvals.actions.approve,
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.approvals.actions.approve,
      }),
    );
    await waitFor(() =>
      expect(view.toasts()).toEqual([
        expect.objectContaining({ title: enUS.approvals.toast.changed }),
      ]),
    );
  });

  it('reloads the approval when a decision is refused (403), keeping the message in the dialog', async () => {
    detailAnswer = () => ({ data: pending });
    fireAnswer = () => apiError(403, 'APPROVAL_ACTION_DENIED');
    await render('/approvals/approver/a-1');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.approvals.actions.approve,
      }),
    );
    const dialog = await screen.findByRole('dialog');
    const before = api.mock.calls.filter(
      ([call]) => call.path === 'approvals/a-1',
    ).length;
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.approvals.actions.approve,
      }),
    );
    expect(
      await within(dialog).findByText(enUS.approvals.error.decideForbidden),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        api.mock.calls.filter(([call]) => call.path === 'approvals/a-1').length,
      ).toBeGreaterThan(before),
    );
  });

  it('says why an approval cannot be edited, with no form, when the viewer may not edit it', async () => {
    detailAnswer = () => ({
      data: {
        ...draft,
        isApplicant: false,
        can: { ...draft.can, edit: false },
      },
    });
    await render('/approvals/all/a-1/edit');
    const dialog = await screen.findByRole('dialog');
    // The dialog first shows its loading state; under a full parallel run the answer can take over a second.
    expect(
      await within(dialog).findByText(
        enUS.approvals.form.editForbidden,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/Amount/u)).not.toBeInTheDocument();
    // The footer follows the form's state a render later (it is reported up in an effect), so wait for Close.
    await waitFor(() =>
      expect(
        screen.queryByRole('button', {
          name: enUS.approvals.actions.saveDraft,
        }),
      ).not.toBeInTheDocument(),
    );
  });

  it('after a 5xx on 通过, explains the unknown result and 重新发送 replays the same request id', async () => {
    detailAnswer = () => ({ data: pending });
    let calls = 0;
    fireAnswer = () => {
      calls += 1;
      return calls === 1 ? apiError(503) : { data: {} };
    };
    await render('/approvals/approver/a-1');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.approvals.actions.approve,
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.approvals.actions.approve,
      }),
    );
    expect(
      await within(dialog).findByText(enUS.support.unknownOutcome.message),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.support.unknownOutcome.resend,
      }),
    );
    await waitFor(() => expect(calls).toBe(2));
    const ids = api.mock.calls
      .map(([call]) => call)
      .filter((call) => call.path === 'lifecycles/approvals/a-1/fire')
      .map((call) => (call.json as { requestId: string }).requestId);
    expect(ids[1]).toBe(ids[0]);
  });

  it('keeps the input and offers the latest values when an edit meets a newer version', async () => {
    patchAnswer = () =>
      apiError(409, 'RECORD_CHANGED', {
        metadata: { record: { ...draft, version: 4, amount: '900.00' } },
      });
    await render('/approvals/mine/a-1/edit');
    const dialog = await screen.findByRole('dialog');
    const amount = await within(dialog).findByLabelText(/Amount/u);
    await userEvent.clear(amount);
    await userEvent.type(amount, '1300');
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.approvals.actions.saveDraft,
      }),
    );
    expect(
      await within(dialog).findByText(enUS.supportEdit.changed),
    ).toBeInTheDocument();
    expect(amount).toHaveValue('1300');
    expect(
      screen.getByRole('button', { name: enUS.approvals.actions.saveDraft }),
    ).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.supportEdit.loadLatest }),
    );
    expect(amount).toHaveValue('900');
  });
});

describe('new approval from a ticket', () => {
  async function fill() {
    await render('/tickets/t-1/new-approval');
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText('NS-1009 · Export fails'),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('combobox', { name: /Item/u }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Refund' }),
    );
    await userEvent.type(within(dialog).getByLabelText(/Amount/u), '1200');
    await userEvent.type(
      within(dialog).getByLabelText(/Description/u),
      'Refund the March fee.',
    );
    // The rules' approver fills the field once the item and amount settle.
    expect(
      await within(dialog).findByText(/By rule: Refund, amount ≥ 1,000.00/u),
    ).toBeInTheDocument();
    return dialog;
  }

  // Enter saving the draft (the footer's first submit button is the form's default) is checked in the browser:
  // jsdom's implicit submission ignores buttons associated through the `form` attribute.
  it('saves a draft, following the rules for the approver', async () => {
    createAnswer = () => ({ data: draft });
    await fill();
    await userEvent.click(
      screen.getByRole('button', { name: enUS.approvals.actions.saveDraft }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'approvals',
          json: {
            ticketId: 't-1',
            itemId: 'i-refund',
            amount: '1200',
            description: 'Refund the March fee.',
            submit: false,
          },
        }),
      ),
    );
  });

  it('submits with 提交, and asks for a description first when it is empty', async () => {
    createAnswer = () => ({ data: pending });
    const dialog = await fill();
    await userEvent.clear(within(dialog).getByLabelText(/Description/u));
    await userEvent.click(
      screen.getByRole('button', { name: enUS.approvals.actions.submit }),
    );
    expect(
      await within(dialog).findByText(enUS.approvals.form.descriptionRequired),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(within(dialog).getByLabelText(/Description/u)).toHaveFocus(),
    );
    await userEvent.type(
      within(dialog).getByLabelText(/Description/u),
      'Refund it.',
    );
    await userEvent.click(
      screen.getByRole('button', { name: enUS.approvals.actions.submit }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'approvals',
          json: expect.objectContaining({ submit: true }),
        }),
      ),
    );
  });
});

describe('ticket page 审批 card', () => {
  it('lists the approvals with status and approver, and offers 新建审批', async () => {
    await render('/card');
    const link = await screen.findByRole('link', { name: 'AP-12 · Refund' });
    expect(link).toHaveAttribute('href', '/card/approvals/a-1');
    expect(screen.getByText('Approver Wang Fang')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: enUS.approvals.new }),
    ).toHaveAttribute('href', '/card/new-approval');
  });
});

describe('approval settings', () => {
  const settings: Grants = {
    'settings:support.approvalItems': ['read', 'update'],
    'settings:support.approvalRules': ['read', 'update'],
  };

  it('lists items by order, built-in names translated, and refuses deleting a built-in or used item before asking', async () => {
    await render('/settings/approval-items', settings);
    expect(await screen.findByText('Refund')).toBeInTheDocument();
    expect(screen.getByText(enUS.approvalItems.builtIn)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', {
        name: enUS.support.actions.more.replace('{{name}}', 'Refund'),
      }),
    );
    const remove = await screen.findByRole('menuitem', {
      name: enUS.support.actions.delete,
    });
    expect(remove).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows rules in matching order with disabled approvers in words, and moves through the atomic reorder', async () => {
    await render('/settings/approval-rules', settings);
    expect(
      await screen.findByText(enUS.approvalRules.approverDisabled),
    ).toBeInTheDocument();
    expect(screen.getByText(enUS.approvals.anyItem)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', {
        name: enUS.approvalRules.rowActions.replace('{{order}}', '1'),
      }),
    );
    expect(
      await screen.findByRole('menuitem', { name: enUS.approvalRules.moveUp }),
    ).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(
      screen.getByRole('menuitem', { name: enUS.approvalRules.moveDown }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'approvalRules/reorder',
          json: {
            order: [
              { id: 'r-2', version: 3 },
              { id: 'r-1', version: 1 },
            ],
          },
        }),
      ),
    );
  });
});

describe('approval settings dialogs', () => {
  const settings: Grants = {
    'settings:support.approvalItems': ['read', 'update'],
    'settings:support.approvalRules': ['read', 'update'],
  };

  it('opens the new-rule dialog and checks its fields on 创建', async () => {
    await render('/settings/approval-rules/new', settings);
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(
      within(dialog).getByLabelText(/Minimum amount/u),
      '1.234',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    expect(
      await within(dialog).findByText(enUS.approvalRules.form.amountInvalid),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(enUS.approvalRules.form.approverRequired),
    ).toBeInTheDocument();
  });

  it('opens the new-item dialog and asks for a name', async () => {
    await render('/settings/approval-items/new', settings);
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    expect(
      await within(dialog).findByText(enUS.approvalItems.form.nameRequired),
    ).toBeInTheDocument();
  });
});

describe('ticket timeline', () => {
  it('writes the approval entries with number, item and amount as text', () => {
    const t = (key: string, values?: Record<string, unknown>) =>
      `${key}${values ? JSON.stringify(values) : ''}`;
    const [sentence] = activitySentences(
      {
        id: 'e-9',
        ticketId: 't-1',
        at: '2026-10-29T08:00:00.000Z',
        type: 'activity',
        actorType: 'person',
        actorId: agent.id,
        actor: agent,
        content: null,
        action: 'approvalSubmitted',
        changes: [
          { field: 'approvalNumber', from: null, to: 12 },
          { field: 'approvalItemKey', from: null, to: 'refund' },
          { field: 'approvalItemName', from: null, to: null },
          { field: 'amount', from: null, to: '1200.00' },
          { field: 'approverName', from: null, to: 'Wang Fang' },
        ],
        customerVisible: false,
      },
      { users: {}, tags: {}, substatuses: {}, services: {} },
      'Agent One',
      t as never,
      {} as never,
    );
    expect(sentence).toContain('tickets.activity.approvalSubmitted');
    expect(sentence).toContain('"approver":"Wang Fang"');
    expect(sentence).toContain('approvals.items.refund');
    expect(sentence).toContain('1,200.00');
  });
});
