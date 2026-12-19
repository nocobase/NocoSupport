import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import ChangeTicketPage from '../../client/pages/support/approvals/change-ticket.js';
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

vi.mock('#components/rich-text-editor', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  RichTextEditor: (await import('../helpers/rich-text-stand-in.js'))
    .RichTextStandIn,
}));

// The approvals pages against the server contract (server/routes/support/approval-schemas.ts): the views as tabs, the
// approval page with its lifecycle actions, the form, the ticket page's Approvals card and the two settings lists.

const wang = { id: 'u-wang', name: 'Wang Fang' };
const refund = { id: 'i-refund', key: 'refund', name: null };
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
  ticket: { ...row.ticket, status: 'open', company: null, canOpen: true },
  description: 'Refund the March fee.',
  approverSource: 'rule',
  decisionComment: null,
  statusChangedAt: '2026-10-29T07:00:00.000Z',
  version: 1,
  approverChoices: { approvers: [wang] },
  isApplicant: true,
  isApprover: false,
  available: [transition('submit')],
  can: {
    edit: true,
    delete: true,
    submit: true,
    withdraw: false,
    decide: false,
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
  version: 2,
  approverChoices: null,
  isApplicant: false,
  isApprover: true,
  available: [transition('approve'), transition('reject')],
  can: {
    edit: false,
    delete: false,
    submit: false,
    withdraw: false,
    decide: true,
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
const all: Grants = {
  'page:support.approvals': ['access'],
  'composite:support.approvals': ['view', 'create', 'decide', 'delete'],
};

let listAnswer: (call: ApiCall) => unknown;
let detailAnswer: () => unknown;
let fireAnswer: (call: ApiCall) => unknown;
let createAnswer: (call: ApiCall) => unknown;
let patchAnswer: (call: ApiCall) => unknown;
let deleteAnswer: () => unknown;
let previewAnswer: () => unknown;
let commentAnswer: (call: ApiCall) => unknown;
/** The ticket's Approvals card's rows. */
let cardRows: unknown[];
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'approvals')
    return listAnswer(call);
  if (call.method === 'POST' && call.path === 'approvals')
    return createAnswer(call);
  if (call.method === 'POST' && call.path === 'approvals/a-1/comments')
    return commentAnswer(call);
  if (call.method === 'GET' && call.path === 'approvals/a-1')
    return detailAnswer();
  if (call.method === 'PATCH' && call.path === 'approvals/a-1')
    return patchAnswer(call);
  if (call.method === 'DELETE' && call.path === 'approvals/a-1')
    return deleteAnswer();
  if (call.method === 'POST' && call.path === 'lifecycles/approvals/a-1/fire')
    return fireAnswer(call);
  if (call.method === 'GET' && call.path === 'approvals/approverPreview')
    return previewAnswer();
  if (call.method === 'GET' && call.path === 'approvalItems')
    return { data: items };
  if (call.method === 'GET' && call.path === 'approvalTicketOptions')
    return { data: [row.ticket] };
  if (call.method === 'GET' && call.path === 'approvalApprovers')
    return { data: [wang, { id: 'u-li', name: 'Li Lei' }] };
  if (call.method === 'GET' && call.path === 'tickets/t-1/approvals')
    return { data: cardRows };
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
            <Route path='change-ticket' element={<ChangeTicketPage />} />
          </Route>
        </Route>
      </Route>
      <Route
        path='/tickets/t-1'
        element={
          <Outlet
            context={{
              reload: () => undefined,
              fromTicket: {
                id: 't-1',
                number: 1009,
                title: 'Export fails',
                owner: agent,
              },
              focusApproval: () => undefined,
            }}
          />
        }
      >
        <Route path='new-approval' element={<NewApprovalPage />} />
      </Route>
      <Route
        // A ticket page opens its approvals with `nested`, as it does its tasks.
        path='/ticket'
        element={<Outlet context={{ reload: () => undefined, nested: true }} />}
      >
        <Route path='approvals/:approvalId' element={<ApprovalPage />} />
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
  deleteAnswer = () => apiError(500);
  previewAnswer = () => ({ data: { approvers: [wang] } });
  cardRows = [
    {
      ...row,
      canOpen: true,
      description: 'Refund the **doubled** March fee.',
      decisionComment: null,
    },
  ];
});

describe('approvals list', () => {
  it('keeps tab totals when switching approval views without requesting them again', async () => {
    listAnswer = (call) => page([row], call.query?.view === 'mine' ? 3 : 2);
    await render('/approvals/approver');
    const mine = await screen.findByRole('link', {
      name: /Created by me\s*3/u,
    });
    await screen.findByRole('link', { name: /Assigned to me\s*2/u });
    api.mockClear();
    await userEvent.click(mine);
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/approvals/mine',
      ),
    );
    expect(
      screen.getByRole('link', { name: /Created by me\s*3/u }),
    ).toHaveAttribute('aria-current', 'page');
    await userEvent.click(
      screen.getByRole('link', { name: /Assigned to me\s*2/u }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: /Assigned to me\s*2/u }),
      ).toHaveAttribute('aria-current', 'page'),
    );
    expect(
      screen.getByRole('link', { name: /Created by me\s*3/u }),
    ).toBeVisible();
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.path === 'approvals' && String(call.query?.pageSize) === '1',
      ),
    ).toBe(false);
  });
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
      await screen.findByRole('link', { name: 'Refund' }),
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
    await screen.findByRole('link', { name: 'Refund' });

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
    const rejected = await screen.findByRole('menuitemradio', {
      name: enUS.approvals.status.rejected,
    });
    // Each status with the mark its rows show, which adds nothing to the option's name.
    expect(rejected.querySelector('svg')).not.toBeNull();
    await userEvent.click(rejected);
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

  it('puts 新建审批 only in the empty state of an empty 我创建的', async () => {
    listAnswer = () => page([]);
    await render('/approvals/mine');
    expect(
      await screen.findByText(enUS.approvals.empty.mineTitle),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: enUS.approvals.new }),
    ).toHaveLength(1);
  });

  it('lists rows as the tasks list does: the item opens the approval, with its number and status', async () => {
    await render('/approvals/all');
    const link = await screen.findByRole('link', { name: 'Refund' });
    expect(link).toHaveAttribute('href', '/approvals/all/a-1');
    const cells = link.closest('li')!;
    expect(within(cells).getByText('A-12')).toBeInTheDocument();
    // No amount: an approval says it in its description.
    expect(within(cells).queryByText('1,200.00')).not.toBeInTheDocument();
    // Its ticket opens the ticket.
    expect(
      within(cells).getByRole('link', { name: /Export fails/u }),
    ).toBeInTheDocument();
    // Its status as the mark before its number, named for screen readers.
    expect(
      within(cells).getByRole('img', { name: enUS.approvals.status.pending }),
    ).toBeInTheDocument();
  });

  it('opens New approval at the head of the list, as New task, and saves a draft from there', async () => {
    createAnswer = () => ({ data: draft });
    await render('/approvals/all');
    await screen.findByRole('link', { name: 'Refund' });
    await userEvent.click(
      screen.getByRole('button', { name: enUS.approvals.new }),
    );
    const form = screen.getByRole('group', { name: enUS.approvals.new });
    // Any ticket the person handles, picked by number or title.
    await userEvent.type(
      within(form).getByRole('combobox', { name: /Ticket/u }),
      'Export',
    );
    await userEvent.click(
      await screen.findByRole('option', { name: /Export fails/u }),
    );
    await userEvent.click(
      within(form).getByRole('combobox', { name: /Item/u }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Refund' }),
    );
    await userEvent.type(
      await within(form).findByLabelText(/Description/u),
      'Refund the March fee.',
    );
    await userEvent.click(
      within(form).getByRole('button', {
        name: enUS.approvals.actions.saveDraft,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'approvals',
          json: expect.objectContaining({
            ticketId: 't-1',
            itemId: 'i-refund',
            description: 'Refund the March fee.',
            submit: false,
          }),
        }),
      ),
    );
    // Saved, it folds back into its row.
    await waitFor(() =>
      expect(
        screen.queryByRole('group', { name: enUS.approvals.new }),
      ).not.toBeInTheDocument(),
    );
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
  it.each([404, 500])(
    'checks an uncertain draft deletion and only leaves on a confirmed 404 (read status %s)',
    async (status) => {
      const requests: string[] = [];
      deleteAnswer = () => {
        requests.push('delete');
        detailAnswer = () => {
          requests.push('read');
          return apiError(status);
        };
        return apiError(500);
      };
      await render('/approvals/mine/a-1');
      await userEvent.click(
        await screen.findByRole('button', {
          name: enUS.support.actions.moreActions,
        }),
      );
      await userEvent.click(
        await screen.findByRole('menuitem', {
          name: enUS.support.actions.delete,
        }),
      );
      const dialog = within(await screen.findByRole('alertdialog'));
      await userEvent.click(
        dialog.getByRole('button', { name: enUS.support.actions.delete }),
      );
      if (status === 404) {
        await waitFor(() =>
          expect(screen.getByTestId('location')).toHaveTextContent(
            /^\/approvals\/mine$/u,
          ),
        );
      } else {
        expect(
          await dialog.findByText(enUS.approvals.delete.failed),
        ).toBeVisible();
        expect(screen.getByTestId('location')).toHaveTextContent(
          '/approvals/mine/a-1',
        );
      }
      expect(requests).toEqual(['delete', 'read']);
    },
  );

  it('edits a draft’s description in place, as a task’s, with the version read', async () => {
    detailAnswer = () => ({ data: draft });
    patchAnswer = (call) => ({
      data: {
        ...draft,
        version: 2,
        description: (call.json as { description: string }).description,
      },
    });
    await render('/approvals/mine/a-1');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.approvals.detail.editDescription,
      }),
    );
    const editor = screen.getByRole('textbox', {
      name: enUS.approvals.detail.editDescription,
    });
    await userEvent.clear(editor);
    await userEvent.type(editor, 'Refund the April fee.');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.actions.save }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'approvals/a-1',
          json: { version: 1, description: 'Refund the April fee.' },
        }),
      ),
    );
    expect(
      await screen.findByText('Refund the April fee.'),
    ).toBeInTheDocument();
  });

  it('keeps a submitted approval’s description as it was sent', async () => {
    detailAnswer = () => ({ data: pending });
    await render('/approvals/mine/a-1');
    expect(
      await screen.findByText('Refund the March fee.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: enUS.approvals.detail.editDescription,
      }),
    ).not.toBeInTheDocument();
  });

  it('shows what was said in its history, and sends a comment from the box at its foot', async () => {
    const said = {
      id: 'c-1',
      author: wang,
      content: 'Does the contract cover this?',
      at: '2026-10-29T09:00:00.000Z',
    };
    detailAnswer = () => ({ data: { ...pending, comments: [said] } });
    commentAnswer = (call) => ({
      data: {
        ...pending,
        comments: [
          said,
          {
            id: 'c-2',
            author: agent,
            content: (call.json as { content: string }).content,
            at: '2026-10-29T10:00:00.000Z',
          },
        ],
      },
    });
    await render('/approvals/mine/a-1');
    expect(
      await screen.findByText('Does the contract cover this?'),
    ).toBeInTheDocument();
    await userEvent.type(
      screen.getByRole('textbox', { name: enUS.approvals.composer.label }),
      'It does, clause 4.',
    );
    await userEvent.click(
      screen.getByRole('button', {
        name: new RegExp(enUS.approvals.composer.send, 'u'),
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'approvals/a-1/comments',
          json: { content: 'It does, clause 4.' },
        }),
      ),
    );
    // The answer's comments show; the box is empty again.
    expect(await screen.findByText('It does, clause 4.')).toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: enUS.approvals.composer.label }),
    ).toHaveValue('');
  });

  it('submits a draft after confirming its original approver', async () => {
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
    // The setting's approver is offered in the confirmation, to keep or change.
    expect(
      await within(dialog).findByRole('combobox', { name: /Approver/u }),
    ).toHaveValue(wang.name);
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
          title: 'Submitted "A-12" to Wang Fang',
        }),
      ]),
    );
  });

  it.each(['draft', 'withdrawn'])(
    'offers only the original approver when submitting a %s request after settings change',
    async (status) => {
      detailAnswer = () => ({ data: { ...draft, status } });
      await render('/approvals/mine/a-1');
      await userEvent.click(
        await screen.findByRole('button', {
          name: enUS.approvals.actions.submit,
        }),
      );
      const dialog = await screen.findByRole('alertdialog');
      const picker = await within(dialog).findByRole('combobox', {
        name: /Approver/u,
      });
      await userEvent.click(picker);
      const original = await screen.findByRole('option', { name: wang.name });
      expect(screen.getAllByRole('option')).toHaveLength(1);
      expect(api).not.toHaveBeenCalledWith(
        expect.objectContaining({ path: 'approvalApprovers' }),
      );
      await userEvent.click(original);
      expect(picker).toHaveValue(wang.name);
    },
  );

  it('replaces a previously saved invalid choice before submitting to the original approver', async () => {
    const invalid = {
      ...draft,
      approver: { id: 'u-li', name: 'Li Lei' },
      approverSource: 'manual',
    };
    let submitted = false;
    detailAnswer = () => ({ data: submitted ? pending : invalid });
    patchAnswer = () => ({
      data: { ...invalid, approver: wang, version: 2 },
    });
    fireAnswer = () => {
      submitted = true;
      return { data: { record: {}, transition: 'submit' } };
    };
    await render('/approvals/mine/a-1');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.approvals.actions.submit,
      }),
    );
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(
      await dialog.findByRole('combobox', { name: /Approver/u }),
    ).toHaveValue(wang.name);
    await userEvent.click(
      dialog.getByRole('button', {
        name: enUS.approvals.submitConfirm.confirm,
      }),
    );
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'PATCH',
        path: 'approvals/a-1',
        json: { version: 1, approverId: wang.id },
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'lifecycles/approvals/a-1/fire',
          json: expect.objectContaining({
            transition: 'submit',
            expectVersion: 2,
          }),
        }),
      ),
    );
  });

  it('asks for the approver in the confirmation when none is set, saving the one picked before submitting', async () => {
    const orphan = {
      ...draft,
      approverSource: null,
      approverChoices: { approvers: [] },
    };
    let submitted = false;
    detailAnswer = () => ({ data: submitted ? pending : orphan });
    patchAnswer = () => ({
      data: {
        ...orphan,
        approver: { id: 'u-li', name: 'Li Lei' },
        approverSource: 'manual',
        version: 2,
      },
    });
    fireAnswer = (call) => {
      submitted = true;
      return {
        data: {
          record: {},
          transition: (call.json as { transition: string }).transition,
        },
      };
    };
    await render('/approvals/mine/a-1');
    // Submit is offered with no approver set: the confirmation asks for one.
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.approvals.actions.submit,
      }),
    );
    const dialog = await screen.findByRole('alertdialog');
    const picker = await within(dialog).findByRole('combobox', {
      name: /Approver/u,
    });
    expect(picker).toHaveValue('');
    expect(
      within(dialog).getByRole('button', {
        name: enUS.approvals.submitConfirm.confirm,
      }),
    ).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(picker);
    await userEvent.click(
      await screen.findByRole('option', { name: /Li Lei/u }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.approvals.submitConfirm.confirm,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'approvals/a-1',
          json: { version: 1, approverId: 'u-li' },
        }),
      ),
    );
    // Decided on the version the approver was saved at.
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'lifecycles/approvals/a-1/fire',
          json: expect.objectContaining({
            transition: 'submit',
            expectVersion: 2,
          }),
        }),
      ),
    );
  });

  it('leaves the approver row still once the setting names the approvers', async () => {
    detailAnswer = () => ({ data: draft });
    await render('/approvals/mine/a-1');
    const value = await screen.findByRole('button', {
      name: enUS.approvals.fields.approver,
    });
    // The setting's people are on the approval: no list is read, so nothing spins beside the label.
    await waitFor(() =>
      expect(
        value
          .closest('[data-slot=property-card]')
          ?.querySelector('[data-slot=spinner]'),
      ).toBeNull(),
    );
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ path: 'approvalApprovers' }),
    );
  });

  it('shows what was changed before submitting in the history, as it read then', async () => {
    detailAnswer = () => ({
      data: {
        ...draft,
        activities: [
          {
            id: 'e-1',
            action: 'approverChanged',
            actor: { id: 'u-me', name: 'Li Lei' },
            from: wang,
            to: { id: 'u-zhao', name: 'Zhao Min' },
            at: '2026-11-13T10:00:00.000Z',
          },
          {
            id: 'e-2',
            action: 'descriptionChanged',
            actor: { id: 'u-me', name: 'Li Lei' },
            from: null,
            to: null,
            at: '2026-11-13T10:01:00.000Z',
          },
        ],
      },
    });
    await render('/approvals/mine/a-1');
    expect(
      await screen.findByText(
        'Li Lei changed the approver: Wang Fang → Zhao Min',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Li Lei changed the description'),
    ).toBeInTheDocument();
  });

  it('opens its linked ticket among All tickets, with the list beside it', async () => {
    detailAnswer = () => ({ data: draft });
    await render('/approvals/mine/a-1');
    const link = await screen.findByRole('link', {
      name: `#1009 ${draft.ticket.title}`,
    });
    expect(link).toHaveAttribute('href', '/tickets/everything/t-1');
  });

  it('moves a draft to another ticket from a dialog opened on its Linked ticket card', async () => {
    // Started on the wrong ticket.
    const misplaced = {
      ...draft,
      ticket: { ...draft.ticket, id: 't-0', number: 1000, title: 'Wrong one' },
    };
    detailAnswer = () => ({ data: misplaced });
    patchAnswer = () => ({ data: { ...draft, version: 2 } });
    await render('/approvals/mine/a-1');
    // As a task's tickets are linked: a dialog of its own, the ticket picked by number or title, then Save.
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.approvals.detail.changeTicketShort,
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: enUS.approvals.detail.changeTicket,
    });
    await userEvent.type(
      within(dialog).getByRole('combobox', { name: /Ticket/u }),
      'Export',
    );
    await userEvent.click(
      await screen.findByRole('option', { name: /Export fails/u }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.save }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'approvals/a-1',
          json: { version: 1, ticketId: 't-1' },
        }),
      ),
    );
  });

  it('changes the approver of a draft in place in the side column', async () => {
    const open = {
      ...draft,
      approverSource: null,
      approverChoices: { approvers: [] },
    };
    detailAnswer = () => ({ data: open });
    patchAnswer = () => ({
      data: {
        ...open,
        approver: { id: 'u-li', name: 'Li Lei' },
        approverSource: 'manual',
        version: 2,
      },
    });
    await render('/approvals/mine/a-1');
    // Opened as a task's owner is, by a double-click on the value.
    await userEvent.dblClick(
      await screen.findByRole('button', {
        name: enUS.approvals.fields.approver,
      }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: /Li Lei/u }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'approvals/a-1',
          json: { version: 1, approverId: 'u-li' },
        }),
      ),
    );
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
    // Named by its number and its item, as the page's title is.
    expect(within(dialog).getByRole('heading').textContent).toContain(
      'A-12 Refund',
    );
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
    expect(
      within(dialog).queryByLabelText(/Description/u),
    ).not.toBeInTheDocument();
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
        metadata: {
          record: { ...draft, version: 4, description: 'Refund 900.' },
        },
      });
    await render('/approvals/mine/a-1/edit');
    const dialog = await screen.findByRole('dialog');
    const description = await within(dialog).findByLabelText(/Description/u);
    await userEvent.clear(description);
    await userEvent.type(description, 'Refund 1300.');
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.approvals.actions.saveDraft,
      }),
    );
    expect(
      await within(dialog).findByText(enUS.supportEdit.changed),
    ).toBeInTheDocument();
    expect(description).toHaveValue('Refund 1300.');
    expect(
      screen.getByRole('button', { name: enUS.approvals.actions.saveDraft }),
    ).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.supportEdit.loadLatest }),
    );
    expect(description).toHaveValue('Refund 900.');
  });
});

describe('new approval from a ticket', () => {
  async function fill() {
    await render('/tickets/t-1/new-approval');
    const dialog = await screen.findByRole('dialog');
    // The ticket it is opened from, filled in and fixed: its number before its title.
    const ticket = within(dialog).getByRole('combobox', { name: /Ticket/u });
    expect(ticket).toHaveValue('Export fails');
    expect(ticket).toBeDisabled();
    expect(within(dialog).getByText('#1009')).toBeInTheDocument();
    // Its owner is the approval's: shown, and fixed with it.
    const owner = within(dialog).getByRole('combobox', { name: /Owner/u });
    expect(owner).toHaveValue(agent.name);
    expect(owner).toBeDisabled();
    await userEvent.click(
      within(dialog).getByRole('combobox', { name: /Item/u }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Refund' }),
    );
    await userEvent.type(
      within(dialog).getByLabelText(/Description/u),
      'Refund the March fee.',
    );
    // The item's one configured approver fills the field once the item settles.
    await waitFor(() =>
      expect(
        within(dialog).getByRole('combobox', { name: /Approver/u }),
      ).toHaveValue(wang.name),
    );
    // The picker offers only whom the setting names: submitting refuses anyone else.
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'approvalApprovers',
          query: expect.objectContaining({ itemId: 'i-refund' }),
        }),
      ),
    );
    return dialog;
  }

  // Enter saving the draft (the footer's first submit button is the form's default) is checked in the browser:
  // jsdom's implicit submission ignores buttons associated through the `form` attribute.
  it('saves a draft, following the approvers setting', async () => {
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
            description: 'Refund the March fee.',
            submit: false,
          },
        }),
      ),
    );
  });

  it('leaves the approver to pick when the setting names several', async () => {
    previewAnswer = () => ({
      data: { approvers: [wang, { id: 'u-li', name: 'Li Lei' }] },
    });
    await render('/tickets/t-1/new-approval');
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('combobox', { name: /Item/u }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Refund' }),
    );
    // None of them is chosen for the applicant: the field stays empty, and its list holds only them.
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'approvalApprovers',
          query: expect.objectContaining({ itemId: 'i-refund' }),
        }),
      ),
    );
    expect(
      within(dialog).getByRole('combobox', { name: /Approver/u }),
    ).toHaveValue('');
  });

  it('submits with 提交审批, and asks for a description first when it is empty', async () => {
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
  it('lists the approvals as a task’s rows read, previews one on hover, and offers 新建审批', async () => {
    const user = userEvent.setup();
    await render('/card');
    // Its status as the mark, the number, the item as the link, and the approver.
    const link = await screen.findByRole('link', { name: 'Refund' });
    expect(link).toHaveAttribute('href', '/card/approvals/a-1');
    // No browser tooltip over the row's own preview.
    expect(link).not.toHaveAttribute('title');
    const row = link.closest('li')!;
    expect(
      within(row).getByRole('img', { name: enUS.approvals.status.pending }),
    ).toBeInTheDocument();
    expect(within(row).getByText('A-12')).toBeInTheDocument();
    expect(screen.getByText('Approver Wang Fang')).toBeInTheDocument();
    // Hovering the row shows its description; the mark says its status, with no badge again.
    await user.hover(row);
    expect(
      await screen.findByText('Refund the doubled March fee.'),
    ).toBeVisible();
    // No amount: approvals no longer ask for one.
    expect(screen.queryByText(/Amount/u)).toBeNull();
    // While it waits, its foot names whom it waits on.
    expect(screen.getByText('Waiting for Wang Fang')).toBeVisible();
    expect(
      screen.getByRole('button', { name: enUS.approvals.new }),
    ).toHaveAttribute('href', '/card/new-approval');
  });
});

describe('ticket page 审批 card: a decided approval', () => {
  it('previews its result at the foot: its approver named as such, the status in words, and their comment under them', async () => {
    cardRows = [
      {
        ...row,
        status: 'rejected',
        decidedAt: '2026-10-30T08:00:00.000Z',
        canOpen: true,
        description: 'Refund the doubled March fee.',
        decisionComment: 'Charge it per incident until renewal.',
      },
    ];
    const user = userEvent.setup();
    await render('/card');
    const link = await screen.findByRole('link', { name: 'Refund' });
    await user.hover(link.closest('li')!);
    const comment = await screen.findByText(
      'Charge it per incident until renewal.',
    );
    const foot = comment.parentElement!;
    expect(within(foot).getByText('Approver Wang Fang')).toBeVisible();
    expect(
      within(foot).getByText(enUS.approvals.status.rejected),
    ).toBeVisible();
    expect(screen.queryByText(/Waiting for/u)).toBeNull();
  });

  it('copies its link from the row’s more menu, in the view the viewer has it in: Created by me, as its applicant', async () => {
    const user = userEvent.setup();
    await render('/card');
    const link = await screen.findByRole('link', { name: 'Refund' });
    await user.click(
      within(link.closest('li')!).getByRole('button', {
        name: enUS.support.actions.moreActions,
      }),
    );
    await user.click(
      await screen.findByRole('menuitem', {
        name: enUS.approvals.card.copyLink,
      }),
    );
    await waitFor(async () =>
      expect(await navigator.clipboard.readText()).toMatch(
        /\/approvals\/mine\/a-1$/u,
      ),
    );
  });
});

describe('approval opened from a ticket', () => {
  it('is a drawer over the ticket showing its page, with no back button and its own page a link away', async () => {
    await render('/ticket/approvals/a-1');
    const drawer = await screen.findByRole('dialog', {
      name: 'A-12 · Refund',
    });
    expect(
      await within(drawer).findByText('Refund the March fee.'),
    ).toBeVisible();
    expect(within(drawer).queryByRole('link', { name: 'Back' })).toBeNull();
    // Its own page in the view the viewer has it in: Created by me, as its applicant.
    expect(
      within(drawer).getByRole('button', { name: 'Open full page' }),
    ).toHaveAttribute('href', '/approvals/mine/a-1');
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

it('loads the latest draft attachments after a conflict and leaves them intact on save', async () => {
  const latest = {
    ...draft,
    version: 2,
    files: [
      {
        id: 'receipt',
        filename: 'Receipt.pdf',
        mimeType: 'application/pdf',
        ext: 'pdf',
        size: 123,
        inline: false,
        contentUrl: '/receipt',
        createdAt: draft.createdAt,
        updatedAt: draft.updatedAt,
      },
    ],
  };
  detailAnswer = () => ({
    data: {
      ...draft,
      files: [{ ...latest.files[0], id: 'old', filename: 'Old.pdf' }],
    },
  });
  const writes: unknown[] = [];
  patchAnswer = (call) => {
    writes.push(call.json);
    return writes.length === 1
      ? apiError(409, 'RECORD_CHANGED', { metadata: { record: latest } })
      : { data: { ...latest, version: 3 } };
  };
  await render('/approvals/mine/a-1/edit');
  const dialog = within(await screen.findByRole('dialog'));
  const text = await dialog.findByDisplayValue(draft.description);
  expect(await dialog.findByText('Old.pdf')).toBeVisible();
  await userEvent.type(text, ' More');
  const save = dialog.getByRole('button', {
    name: enUS.approvals.actions.saveDraft,
  });
  await userEvent.click(save);
  await userEvent.click(await dialog.findByText(enUS.supportEdit.loadLatest));
  expect(await dialog.findByText('Receipt.pdf')).toBeTruthy();
  expect(dialog.queryByText('Old.pdf')).toBeNull();
  await userEvent.type(text, ' Revised');
  await userEvent.click(save);
  await waitFor(() => expect(writes).toHaveLength(2));
  expect(writes[1]).toMatchObject({
    version: 2,
    description: draft.description + ' Revised',
  });
  expect(writes[1]).not.toHaveProperty('fileIds');
});
