import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import ApprovalPage from '../../client/pages/support/approvals/detail/index.js';
import EditApprovalPage from '../../client/pages/support/approvals/edit.js';
import ApprovalsPage from '../../client/pages/support/approvals/index.js';
import ApprovalListPage from '../../client/pages/support/approvals/list.js';
import NewApprovalPage from '../../client/pages/support/approvals/new.js';
import { TicketApprovalsCard } from '../../client/pages/support/approvals/ticket-card.js';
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

// The approvals pages: they read the application's own endpoints (server/routes/support/approval-schemas.ts) and write
// through the approvals plugin's routes (`approvalFlows/…`), which run the approval.

const wang = { id: 'u-wang', name: 'Wang Fang' };
const li = { id: 'u-li', name: 'Li Lei' };
const row = {
  id: '12',
  number: 12,
  status: 'running',
  item: 'refund',
  ticket: { id: 't-1', number: 1009, title: 'Export fails', owner: agent },
  amount: '1200.00',
  applicant: agent,
  approvers: [wang, li],
  submittedAt: '2026-10-29T08:00:00.000Z',
  decidedAt: null,
  withdrawnToRevise: false,
  statusChangedAt: '2026-10-29T08:00:00.000Z',
  createdAt: '2026-10-29T07:00:00.000Z',
  updatedAt: '2026-10-29T08:00:00.000Z',
};
const none = {
  edit: false,
  delete: false,
  submit: false,
  resubmit: false,
  withdraw: false,
  cancel: false,
  comment: false,
};
const entry = (id: string, action: string, comment: string | null = null) => ({
  id,
  action,
  at: '2026-10-29T07:00:00.000Z',
  actor: agent,
  comment,
  changes: [],
});
const draft = {
  ...row,
  status: 'draft',
  approvers: [],
  submittedAt: null,
  ticket: { ...row.ticket, status: 'open', company: null, canOpen: true },
  description: 'Refund the March fee.',
  decisionComment: null,
  files: [],
  isApplicant: true,
  task: null,
  returnedRun: null,
  can: { ...none, edit: true, delete: true, submit: true },
  history: [entry('create', 'create')],
};
const running = {
  ...draft,
  status: 'running',
  approvers: [wang, li],
  submittedAt: row.submittedAt,
  isApplicant: false,
  task: {
    id: 'task-3',
    revision: 4,
    approve: true,
    reject: true,
    return: true,
    needsComment: { approve: false, reject: true, return: true },
  },
  can: { ...none, comment: true },
  history: [entry('create', 'create'), entry('1', 'submit')],
};
const returned = {
  ...draft,
  status: 'returned',
  approvers: [wang],
  submittedAt: row.submittedAt,
  decisionComment: 'Add the order number.',
  returnedRun: { runId: 'run-2', revision: 6 },
  can: { ...none, edit: true, resubmit: true, cancel: true },
  history: [
    ...running.history,
    { ...entry('2', 'return', 'Add the order number.'), actor: wang },
  ],
};
const viewAll: Grants = { 'resource:approvalFlows.documents': ['view'] };

let listAnswer: (call: ApiCall) => unknown;
let detail: unknown;
let write: (call: ApiCall) => unknown;
let startable: { key: string }[];
let cardRows: unknown[];
const api = vi.fn((call: ApiCall) => {
  const { method, path } = call;
  if (method !== 'GET') return write(call);
  if (path === 'approvals') return listAnswer(call);
  if (path === 'approvals/12') return detail;
  if (path === 'approvalFlows') return { data: startable };
  if (path === 'approvalFlows/support-request/startForm')
    return { data: { key: 'support-request', versionId: 'v-7', revision: 3 } };
  if (path === 'approvalTicketOptions')
    return { data: [{ ...row.ticket, status: 'open' }] };
  if (path === 'tickets/t-1/approvals') return { data: cardRows };
  return apiError(404, 'NOT_HANDLED');
});
/** The writes sent, as `METHOD path` with their body. */
const writes = () =>
  api.mock.calls
    .filter(([call]) => call.method !== 'GET')
    .map(([call]) => [`${call.method} ${call.path}`, call.json]);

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
              nested: true,
              fromTicket: row.ticket,
              focusApproval: () => undefined,
            }}
          />
        }
      >
        <Route path='new-approval' element={<NewApprovalPage />} />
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

const render = (route: string, grants: Grants = viewAll) =>
  renderSupport(<Pages />, { route, grants, api });
const location = () => screen.getByTestId('location');
const press = async (name: string | RegExp, scope?: HTMLElement) =>
  userEvent.click(
    await (scope ? within(scope) : screen).findByRole('button', { name }),
  );

beforeEach(() => {
  api.mockClear();
  listAnswer = () => page([row]);
  detail = { data: draft };
  write = () => ({ data: { id: '12' } });
  startable = [{ key: 'support-request' }];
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
  it('opens Assigned to me on what is pending, the longest waiting first, and offers the decided ones', async () => {
    listAnswer = (call) =>
      call.query?.status === 'running' ? page([]) : page([row]);
    await render('/approvals/approver');
    expect(
      await screen.findByText(enUS.approvals.empty.pendingTitle),
    ).toBeVisible();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'approvals',
        query: expect.objectContaining({
          view: 'approver',
          status: 'running',
          sort: 'updatedAt',
          order: 'asc',
        }),
      }),
    );
    await press(enUS.approvals.empty.showAll);
    await waitFor(() => expect(location()).toHaveTextContent('status=all'));
    expect(await screen.findByRole('link', { name: 'Refund' })).toBeVisible();
  });

  it('shows All only to who holds the plugin’s view of every document', async () => {
    const { unmount } = await render('/approvals/mine', {});
    await screen.findByRole('link', { name: 'Refund' });
    expect(screen.queryByRole('link', { name: /^All/u })).toBeNull();
    unmount();
    await render('/approvals/mine');
    expect(await screen.findByRole('link', { name: /^All/u })).toBeVisible();
  });

  it('lists a row with its status, number, item and ticket, the item opening the approval', async () => {
    await render('/approvals/all');
    const link = await screen.findByRole('link', { name: 'Refund' });
    expect(link).toHaveAttribute('href', '/approvals/all/12');
    const cells = within(link.closest('li')!);
    expect(cells.getByText('A-12')).toBeVisible();
    expect(cells.getByRole('link', { name: /Export fails/u })).toBeVisible();
    expect(
      cells.getByRole('img', { name: enUS.approvals.status.running }),
    ).toBeVisible();
  });

  it('opens the approval a notification links to by its number alone', async () => {
    await render('/approvals/12');
    await waitFor(() =>
      expect(location()).toHaveTextContent(/^\/approvals\/\w+\/12$/u),
    );
    expect(await screen.findByText('Refund the March fee.')).toBeVisible();
  });

  it('opens an approval shared from a view the reader does not have over the one they do', async () => {
    await render('/approvals/all/12?from=chat', {});
    await waitFor(() =>
      expect(location()).toHaveTextContent(
        /^\/approvals\/(approver|mine)\/12/u,
      ),
    );
    expect(await screen.findByText('Refund the March fee.')).toBeVisible();
  });

  it('offers no New approval while the plugin lets the viewer start none', async () => {
    startable = [];
    await render('/approvals/mine');
    await screen.findByRole('link', { name: 'Refund' });
    expect(
      screen.queryByRole('button', { name: enUS.approvals.new }),
    ).toBeNull();
  });

  it('saves a draft from the head of the list, on the ticket picked', async () => {
    await render('/approvals/mine');
    await press(enUS.approvals.new);
    const form = within(
      screen.getByRole('group', { name: enUS.approvals.new }),
    );
    await userEvent.type(
      form.getByRole('combobox', { name: /Ticket/u }),
      'Export',
    );
    await userEvent.click(
      await screen.findByRole('option', { name: /Export fails/u }),
    );
    await userEvent.click(form.getByRole('combobox', { name: /Item/u }));
    await userEvent.click(
      await screen.findByRole('option', { name: 'Refund' }),
    );
    await userEvent.type(
      await form.findByLabelText(/Description/u),
      'Refund the March fee.',
    );
    await userEvent.click(
      form.getByRole('button', { name: enUS.approvals.actions.saveDraft }),
    );
    await waitFor(() =>
      expect(writes()).toEqual([
        [
          'POST approvalFlows/support-request/documents',
          {
            versionId: 'v-7',
            revision: 3,
            refKey: 'ticket:1009',
            values: { item: 'refund', description: 'Refund the March fee.' },
            submit: false,
            requestId: expect.any(String),
          },
        ],
      ]),
    );
    // Saved, it folds back into its row.
    await waitFor(() =>
      expect(
        screen.queryByRole('group', { name: enUS.approvals.new }),
      ).toBeNull(),
    );
  });
});

describe('approval page', () => {
  it('submits a draft to the definition in force, after a confirmation', async () => {
    await render('/approvals/mine/12');
    await press(enUS.approvals.actions.submit);
    const dialog = await screen.findByRole('alertdialog');
    await waitFor(() =>
      expect(
        within(dialog).getByRole('button', {
          name: enUS.approvals.submitConfirm.confirm,
        }),
      ).toBeEnabled(),
    );
    detail = { data: { ...running, isApplicant: true, task: null } };
    await press(enUS.approvals.submitConfirm.confirm, dialog);
    await waitFor(() =>
      expect(writes()).toEqual([
        [
          'POST approvalFlows/documents/12/submit',
          { versionId: 'v-7', revision: 3, requestId: expect.any(String) },
        ],
      ]),
    );
    // Whom it waits on, any of whom may decide.
    expect(
      await screen.findByText('Submitted "A-12" to Wang Fang or Li Lei'),
    ).toBeVisible();
  });

  it('says why the application itself refused a submission, in its own words', async () => {
    const words = 'The ticket was merged into #1010: submit it there.';
    write = () =>
      apiError(400, 'HOOK_REJECTED', {
        fieldViolations: [{ field: 'ticket', description: words }],
      });
    await render('/approvals/mine/12');
    await press(enUS.approvals.actions.submit);
    const dialog = await screen.findByRole('alertdialog');
    const confirm = within(dialog).getByRole('button', {
      name: enUS.approvals.submitConfirm.confirm,
    });
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);
    expect(await within(dialog).findByText(words)).toBeVisible();
  });

  it('edits a draft’s description in place', async () => {
    await render('/approvals/mine/12');
    await press(enUS.approvals.detail.editDescription);
    // The rich text editor loads on first use.
    const editor = await screen.findByRole('textbox', {
      name: enUS.approvals.detail.editDescription,
    });
    await userEvent.clear(editor);
    await userEvent.type(editor, 'Refund the April fee.');
    detail = { data: { ...draft, description: 'Refund the April fee.' } };
    await press(enUS.actions.save);
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]![0]).toMatch(/ approvalFlows\/documents\/12$/u);
    expect(writes()[0]![1]).toMatchObject({
      values: { description: 'Refund the April fee.' },
    });
    expect(await screen.findByText('Refund the April fee.')).toBeVisible();
  });

  it('keeps a submitted approval as it was sent, and offers only what the plugin allows', async () => {
    detail = { data: { ...running, task: null } };
    await render('/approvals/all/12');
    expect(await screen.findByText('Refund the March fee.')).toBeVisible();
    for (const name of [
      enUS.approvals.detail.editDescription,
      enUS.approvals.actions.approve,
      enUS.approvals.actions.reject,
      enUS.approvals.actions.return,
      enUS.approvals.actions.withdraw,
      enUS.approvals.actions.submit,
    ])
      expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it.each([
    ['reject', enUS.approvals.rejectDialog, {}],
    ['return', enUS.approvals.returnDialog, { target: 'applicant' }],
  ] as const)(
    '%ss only with a comment, sent with the task as it was read',
    async (action, copy, extra) => {
      detail = { data: running };
      await render('/approvals/approver/12');
      await press(enUS.approvals.actions[action]);
      const dialog = await screen.findByRole('dialog');
      await press(enUS.approvals.actions[action], dialog);
      expect(
        await within(dialog).findByText(copy.reasonRequired),
      ).toBeVisible();
      expect(writes()).toEqual([]);
      await userEvent.type(
        within(dialog).getByRole('textbox'),
        'Outside the contract.',
      );
      await press(enUS.approvals.actions[action], dialog);
      await waitFor(() =>
        expect(writes()).toEqual([
          [
            `POST approvalFlows/tasks/task-3/${action}`,
            {
              requestId: expect.any(String),
              revision: 4,
              comment: 'Outside the contract.',
              ...extra,
            },
          ],
        ]),
      );
    },
  );

  it('says an approval changed when its decision comes too late (409)', async () => {
    detail = { data: running };
    write = () => apiError(409, 'REVISION_CONFLICT');
    await render('/approvals/approver/12');
    await press(enUS.approvals.actions.approve);
    await press(
      enUS.approvals.actions.approve,
      await screen.findByRole('dialog'),
    );
    expect(await screen.findByText(enUS.approvals.toast.changed)).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('sends a comment from the box at its foot', async () => {
    detail = { data: running };
    await render('/approvals/approver/12');
    const box = await screen.findByRole('textbox', {
      name: enUS.approvals.composer.label,
    });
    await userEvent.type(box, 'It does, clause 4.');
    detail = {
      data: {
        ...running,
        history: [
          ...running.history,
          entry('2', 'comment', 'It does, clause 4.'),
        ],
      },
    };
    await press(new RegExp(`^${enUS.approvals.composer.send}`, 'u'));
    await waitFor(() =>
      expect(writes()).toEqual([
        [
          'POST approvalFlows/documents/12/comment',
          expect.objectContaining({ comment: 'It does, clause 4.' }),
        ],
      ]),
    );
    expect(await screen.findByText('It does, clause 4.')).toBeVisible();
    expect(
      screen.getByRole('textbox', { name: enUS.approvals.composer.label }),
    ).toHaveValue('');
  });

  it('shows why one came back, and submits it again with what changed', async () => {
    detail = { data: returned };
    await render('/approvals/mine/12');
    expect(await screen.findByText('Add the order number.')).toBeVisible();
    await press(enUS.support.actions.moreActions);
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.support.actions.edit }),
    );
    const dialog = await screen.findByRole('dialog');
    // It is no draft any more.
    expect(
      await within(dialog).findByRole('button', { name: enUS.actions.save }),
    ).toBeVisible();
    const amount = within(dialog).getByRole('textbox', { name: /Amount/u });
    await userEvent.clear(amount);
    await userEvent.type(amount, '980.555');
    await press(enUS.approvals.actions.submit, dialog);
    expect(
      await within(dialog).findByText(enUS.approvals.form.amountInvalid),
    ).toBeVisible();
    await userEvent.type(amount, '{Backspace}');
    await press(enUS.approvals.actions.submit, dialog);
    await waitFor(() => expect(writes()).toHaveLength(1));
    const [target, body] = writes()[0]!;
    expect(target).toBe('POST approvalFlows/documents/12/resubmit');
    // The round that came back, without which one returned a second time is refused.
    expect(body).toMatchObject({ runId: 'run-2', revision: 6 });
    expect(Object.keys((body as { values: object }).values)).toEqual([
      'amount',
    ]);
  });

  it('withdraws after a confirmation', async () => {
    detail = {
      data: { ...running, task: null, can: { ...none, withdraw: true } },
    };
    await render('/approvals/mine/12');
    await press(enUS.approvals.actions.withdraw);
    await press(
      enUS.approvals.actions.withdraw,
      await screen.findByRole('alertdialog'),
    );
    await waitFor(() =>
      expect(writes()).toEqual([
        [
          'POST approvalFlows/documents/12/withdraw',
          { requestId: expect.any(String) },
        ],
      ]),
    );
  });

  it('says an approval its applicant withdrew is withdrawn, and cancels it after a confirmation', async () => {
    detail = {
      data: {
        ...running,
        status: 'returned',
        withdrawnToRevise: true,
        task: null,
        can: { ...none, edit: true, resubmit: true, cancel: true },
      },
    };
    await render('/approvals/mine/12');
    expect(
      (await screen.findAllByText(enUS.approvals.status.withdrawnToRevise))
        .length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(enUS.approvals.status.returned)).toBeNull();
    await press(enUS.approvals.actions.cancel);
    await press(
      enUS.approvals.actions.cancel,
      await screen.findByRole('alertdialog'),
    );
    await waitFor(() =>
      expect(writes()).toEqual([
        [
          'POST approvalFlows/documents/12/cancel',
          { requestId: expect.any(String) },
        ],
      ]),
    );
  });

  it('keeps Withdraw in the menu beside the decisions of an applicant who is an approver too', async () => {
    detail = { data: { ...running, can: { ...none, withdraw: true } } };
    await render('/approvals/approver/12');
    await screen.findByRole('button', {
      name: enUS.approvals.actions.approve,
    });
    expect(
      screen.queryByRole('button', { name: enUS.approvals.actions.withdraw }),
    ).toBeNull();
    await press(enUS.support.actions.moreActions);
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.approvals.actions.withdraw,
      }),
    );
    expect(await screen.findByRole('alertdialog')).toBeVisible();
  });

  it.each([404, 500])(
    'checks a draft’s deletion of unknown result, and leaves only once it is gone (read status %s)',
    async (status) => {
      write = () => {
        detail = apiError(status);
        return apiError(500);
      };
      await render('/approvals/mine/12');
      await press(enUS.support.actions.moreActions);
      await userEvent.click(
        await screen.findByRole('menuitem', {
          name: enUS.support.actions.delete,
        }),
      );
      const dialog = await screen.findByRole('alertdialog');
      await press(enUS.support.actions.delete, dialog);
      if (status === 404)
        await waitFor(() =>
          expect(location()).toHaveTextContent(/^\/approvals\/mine$/u),
        );
      else
        expect(
          await within(dialog).findByText(enUS.approvals.delete.failed),
        ).toBeVisible();
    },
  );
});

describe('approvals on a ticket', () => {
  it('starts one on the ticket, fixed, and asks for a description before anything is sent', async () => {
    await render('/tickets/t-1/new-approval');
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    const ticket = form.getByRole('combobox', { name: /Ticket/u });
    expect(ticket).toHaveValue('Export fails');
    expect(ticket).toBeDisabled();
    await userEvent.click(form.getByRole('combobox', { name: /Item/u }));
    await userEvent.click(
      await screen.findByRole('option', { name: 'Refund' }),
    );
    await press(enUS.approvals.actions.submit, dialog);
    expect(
      await form.findByText(enUS.approvals.form.descriptionRequired),
    ).toBeVisible();
    expect(writes()).toEqual([]);
    await userEvent.type(form.getByLabelText(/Description/u), 'Refund it.');
    await press(enUS.approvals.actions.submit, dialog);
    await waitFor(() =>
      expect(writes()).toEqual([
        [
          'POST approvalFlows/support-request/documents',
          expect.objectContaining({ refKey: 'ticket:1009', submit: true }),
        ],
      ]),
    );
  });

  it('lists them in the side column, previews one on hover, and offers a new one', async () => {
    const user = userEvent.setup();
    await render('/card');
    const link = await screen.findByRole('link', { name: 'Refund' });
    expect(link).toHaveAttribute('href', '/card/approvals/12');
    const item = link.closest('li')!;
    expect(within(item).getByText('A-12')).toBeVisible();
    await user.hover(item);
    expect(
      await screen.findByText('Refund the doubled March fee.'),
    ).toBeVisible();
    expect(screen.getByText('Waiting for Wang Fang or Li Lei')).toBeVisible();
    expect(
      await screen.findByRole('button', { name: enUS.approvals.new }),
    ).toHaveAttribute('href', '/card/new-approval');
  });

  it('names one the viewer may not open as text, with no link', async () => {
    cardRows = [{ ...row, canOpen: false, description: null }];
    await render('/card');
    expect(await screen.findByText('Refund')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Refund' })).toBeNull();
  });

  it('opens over the ticket as its page, with its own page a link away', async () => {
    await render('/tickets/t-1/approvals/12');
    const drawer = within(
      await screen.findByRole('dialog', { name: 'A-12 · Refund' }),
    );
    expect(await drawer.findByText('Refund the March fee.')).toBeVisible();
    expect(
      drawer.getByRole('button', { name: 'Open full page' }),
    ).toHaveAttribute('href', '/approvals/mine/12');
  });
});
