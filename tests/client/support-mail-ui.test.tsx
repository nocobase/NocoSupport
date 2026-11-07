import type { ApiCall } from '@nocobase/app-testing/client';
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import {
  renderSupport,
  apiError,
  type Grants,
} from '../helpers/support-client.js';
import MailboxesPage from '../../client/pages/support/mail/mailboxes.js';
import MailboxEditor from '../../client/pages/support/mail/mailbox-editor.js';
import MailServerDialog from '../../client/pages/support/mail/mail-server-dialog.js';
import MailServersPage from '../../client/pages/support/mail/mail-servers.js';
import PendingMailPage from '../../client/pages/support/mail/pending.js';
import PendingMailDetail from '../../client/pages/support/mail/pending-detail.js';
import { TicketMailPanel } from '../../client/pages/support/mail/ticket-panel.js';
import enUS from '../../client/locales/en-US.js';
import zhCN from '../../client/locales/zh-CN.js';

afterEach(cleanup);
const OutletWith = ({ reload }: { reload(): void }) => (
  <Outlet context={{ reload }} />
);
const mailbox = {
  id: 'box-1',
  serviceUserId: 'service-1',
  accountId: 'account-1',
  identityId: 'identity-1',
  address: 'support@example.test',
  displayName: 'Atlas Support',
  enabled: true,
  serviceId: null,
  priority: 'normal',
  tagIds: [],
  acknowledge: true,
  ackEn: 'Received #{{number}}',
  ackZh: '已收到 #{{number}}',
  locale: 'en-US',
  syncError: null,
};
const grants: Grants = {
  'settings:support.mailboxes': ['read', 'update', 'connect'],
  'settings:support.pendingMail': ['read', 'claim', 'ignore'],
  'settings:support.mailOperations': ['retry', 'merge'],
};
const pending = {
  id: 'pending-1',
  state: 'pending',
  reason: 'MAIL_SENDER_UNKNOWN',
  subject: 'Help with an export',
  from: { address: 'alex@example.test' },
  preview: 'Please help',
  createdAt: '2026-11-05T10:00:00Z',
  hasAttachments: false,
  mailboxId: mailbox.id,
};
function Pages() {
  return (
    <Routes>
      <Route path='/mailboxes' element={<MailboxesPage />}>
        <Route path='new' element={<MailboxEditor />}>
          <Route path='server' element={<MailServerDialog />} />
        </Route>
        <Route path=':mailboxId/edit' element={<MailboxEditor />} />
      </Route>
      <Route path='/pending-mail' element={<PendingMailPage />}>
        <Route path=':id' element={<PendingMailDetail />} />
      </Route>
    </Routes>
  );
}
function answers(call: ApiCall): unknown {
  if (call.path === 'supportMailboxes') return { data: [mailbox] };
  if (call.path === 'supportMailboxes/defaults')
    return {
      data: { services: [{ id: 'svc', name: 'Standard support' }], tags: [] },
    };
  if (call.path === 'supportMailboxes/accounts')
    return {
      data: {
        accounts: [{ id: mailbox.accountId, address: mailbox.address }],
        identities: [],
        providers: [],
      },
    };
  if (call.path === 'pendingMail')
    return { data: [pending], meta: { total: 1 } };
  if (call.path === 'pendingMail/pending-1')
    return {
      data: {
        ...pending,
        snapshot: {
          ready: true,
          message: {
            ...pending,
            from: pending.from,
            text: 'Customer body',
            attachments: [],
          },
        },
      },
    };
  if (call.path === 'companyOptions')
    return { data: [{ id: 'company-1', name: 'Atlas Robotics' }] };
  return apiError(404, 'NOT_HANDLED');
}
it('lists mailbox status and hides configuration actions without update permission', async () => {
  await renderSupport(<Pages />, {
    route: '/mailboxes',
    grants: { 'settings:support.mailboxes': ['read'] },
    api: answers,
  });
  expect(await screen.findByText(mailbox.address)).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: enUS.mail.addMailbox }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('link', { name: mailbox.displayName }),
  ).not.toBeInTheDocument();
});
it.each(['en-US', 'zh-CN'] as const)(
  'saves sender and both acknowledgement templates with one operation key in %s',
  async (locale) => {
    const copy = locale === 'en-US' ? enUS : zhCN;
    const save = vi.fn((call: ApiCall) => ({
      data: { ...mailbox, ...(call.json as object) },
    }));
    const keys: (string | null)[] = [];
    await renderSupport(<Pages />, {
      route: '/mailboxes/box-1/edit',
      locale,
      grants,
      api: (call) =>
        call.path === 'supportMailboxes/box-1' ? save(call) : answers(call),
      onRequest: (request) => {
        if (request.method === 'PUT')
          keys.push(request.headers.get('Idempotency-Key'));
      },
    });
    const name = await screen.findByRole('textbox', {
      name: copy.mail.displayName,
    });
    const user = userEvent.setup();
    await user.clear(name);
    await user.type(name, 'Shared Service Desk');
    expect(screen.getByRole('textbox', { name: copy.mail.ackZh })).toHaveValue(
      mailbox.ackZh,
    );
    await user.click(screen.getByRole('button', { name: copy.actions.save }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0]![0].json).toMatchObject({
      displayName: 'Shared Service Desk',
      ackEn: mailbox.ackEn,
      ackZh: mailbox.ackZh,
    });
    expect(keys[0]).toMatch(/^\d+\.[0-9a-f-]+$/);
    await waitFor(() =>
      expect(
        screen.queryByRole('textbox', { name: copy.mail.displayName }),
      ).not.toBeInTheDocument(),
    );
  },
);
it('claims unknown mail while creating a matching contact, then refreshes the pending list', async () => {
  const claim = vi.fn(() => ({ data: { id: pending.id } }));
  let converted = false;
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      if (call.path.endsWith('/claim')) {
        converted = true;
        return claim();
      }
      if (call.path === 'pendingMail' && converted)
        return { data: [], meta: { total: 0 } };
      return answers(call);
    },
  });
  const user = userEvent.setup();
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  await user.click(
    await within(dialog).findByRole('checkbox', {
      name: enUS.mail.createContact,
    }),
  );
  await user.click(
    within(dialog).getByRole('combobox', { name: enUS.mail.company }),
  );
  await user.click(
    await screen.findByRole('option', { name: 'Atlas Robotics' }),
  );
  await user.type(
    within(dialog).getByRole('textbox', { name: enUS.mail.contactName }),
    'Alex Rivera',
  );
  await user.click(
    within(dialog).getByRole('button', { name: enUS.mail.claim }),
  );
  await waitFor(() => expect(claim).toHaveBeenCalledOnce());
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: pending.subject }),
    ).not.toBeInTheDocument(),
  );
});
it('keeps sender content visible and hides actions for read-only pending mail', async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants: { 'settings:support.pendingMail': ['read'] },
    api: answers,
  });
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  expect(await within(dialog).findByText('Customer body')).toBeInTheDocument();
  expect(
    within(dialog).queryByRole('button', { name: enUS.mail.claim }),
  ).not.toBeInTheDocument();
  expect(
    within(dialog).queryByRole('button', { name: enUS.mail.ignore }),
  ).not.toBeInTheDocument();
});
it('shows a mailbox load failure instead of an empty-success state and recovers on refresh', async () => {
  let fail = true;
  await renderSupport(<Pages />, {
    route: '/mailboxes',
    grants,
    api: (call) =>
      call.path === 'supportMailboxes' && fail ? apiError(500) : answers(call),
  });
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(screen.queryByText(enUS.mail.noMailboxes)).not.toBeInTheDocument();
  fail = false;
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText(mailbox.address)).toBeInTheDocument();
});
it('retries only eligible failed deliveries, refreshes their state and exposes merge only with handling permission', async () => {
  let accepted = false;
  const retry = vi.fn(() => {
    accepted = true;
    return { data: {} };
  });
  await renderSupport(
    <TicketMailPanel ticketId='ticket-1' canHandle revision={0} />,
    {
      route: '/tickets/all/ticket-1',
      grants,
      api: (call) =>
        call.method === 'POST'
          ? retry()
          : {
              data: {
                deliveries: [
                  {
                    id: 'delivery-1',
                    entryId: 'entry-1',
                    status: accepted ? 'accepted' : 'failed',
                    error: null,
                    canRetry: !accepted,
                  },
                ],
                followers: [],
                mergedIntoId: null,
              },
            },
    },
  );
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: enUS.mail.retryDelivery }),
  );
  expect(
    await screen.findByText(enUS.mail.delivery.accepted),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: enUS.mail.retryDelivery }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: enUS.mail.merge }),
  ).toBeInTheDocument();
});

it('retries a failed incoming message independently and removes it after success', async () => {
  let recovered = false;
  const retry = vi.fn(() => {
    recovered = true;
    return { data: {} };
  });
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      if (call.path.endsWith('/retry')) return retry();
      if (call.path === 'pendingMail' && recovered)
        return { data: [], meta: { total: 0 } };
      const response = answers(call);
      if (call.path === 'pendingMail/pending-1')
        return {
          data: {
            ...(response as { data: object }).data,
            state: 'retry',
            reason: 'MAIL_PROCESSING_FAILED',
          },
        };
      return response;
    },
  });
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: enUS.mail.retryProcessing }),
  );
  await waitFor(() => expect(retry).toHaveBeenCalledOnce());
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: pending.subject }),
    ).not.toBeInTheDocument(),
  );
});
it('retains the claim form after a rejected mutation', async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) =>
      call.path.endsWith('/claim')
        ? apiError(409, 'MAIL_CONTACT_MISMATCH')
        : answers(call),
  });
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('checkbox', { name: enUS.mail.createContact }),
  );
  await user.click(screen.getByRole('combobox', { name: enUS.mail.company }));
  await user.click(
    await screen.findByRole('option', { name: 'Atlas Robotics' }),
  );
  await user.type(
    screen.getByRole('textbox', { name: enUS.mail.contactName }),
    'Alex Rivera',
  );
  await user.click(screen.getByRole('button', { name: enUS.mail.claim }));
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(
    screen.getByRole('textbox', { name: enUS.mail.contactName }),
  ).toHaveValue('Alex Rivera');
  expect(
    screen.getByRole('dialog', { name: pending.subject }),
  ).toBeInTheDocument();
});

const server = {
  id: 'server-1',
  key: 'imap-example-test',
  name: 'Example Mail',
  imapHost: 'imap.example.test',
  imapPort: 993,
  imapSecure: true,
  smtpHost: 'smtp.example.test',
  smtpPort: 465,
  smtpSecure: true,
  sentCopyMode: 'server',
};

it('fills a new mail server from a common service and saves it', async () => {
  const user = userEvent.setup();
  const posted: unknown[] = [];
  const reload = vi.fn();
  await renderSupport(
    <Routes>
      <Route path='/' element={<OutletWith reload={reload} />}>
        <Route index element={<p>closed</p>} />
        <Route path='server' element={<MailServerDialog />} />
      </Route>
    </Routes>,
    {
      route: '/server',
      grants,
      api: (call) => {
        if (call.method === 'POST') {
          posted.push(call.json);
          return { data: server };
        }
        return apiError(404, 'NOT_HANDLED');
      },
    },
  );
  await user.click(
    await screen.findByRole('combobox', { name: enUS.mail.serverPreset }),
  );
  await user.click(await screen.findByRole('option', { name: 'Gmail' }));
  expect(screen.getByLabelText(/^IMAP server/)).toHaveValue('imap.gmail.com');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(posted).toEqual([
      {
        name: 'Gmail',
        imapHost: 'imap.gmail.com',
        imapPort: 993,
        imapSecure: true,
        smtpHost: 'smtp.gmail.com',
        smtpPort: 465,
        smtpSecure: true,
        sentCopyMode: 'server',
      },
    ]),
  );
  await waitFor(() => expect(reload).toHaveBeenCalled());
});

it('offers no common services when editing, and explains a server still in use', async () => {
  const user = userEvent.setup();
  await renderSupport(
    <Routes>
      <Route path='/servers' element={<MailServersPage />}>
        <Route path=':serverId/edit' element={<MailServerDialog />} />
      </Route>
    </Routes>,
    {
      route: '/servers/server-1/edit',
      grants,
      api: (call) => {
        if (call.method === 'GET' && call.path === 'supportMailServers')
          return { data: [server] };
        if (call.method === 'DELETE')
          return apiError(400, 'MAIL_SERVER_IN_USE');
        return apiError(404, 'NOT_HANDLED');
      },
    },
  );
  expect(
    await screen.findByDisplayValue('imap.example.test'),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('combobox', { name: enUS.mail.serverPreset }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await user.click(await screen.findByRole('button', { name: 'Delete' }));
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: /Delete/,
    }),
  );
  expect(
    await screen.findByText(enUS.mail.reasons.MAIL_SERVER_IN_USE),
  ).toBeInTheDocument();
});

it('adds a mail server over the unsaved mailbox form, without asking to discard it', async () => {
  const user = userEvent.setup();
  const reloads: string[] = [];
  await renderSupport(<Pages />, {
    route: '/mailboxes/new',
    grants,
    api: (call) => {
      if (
        call.path === 'supportMailboxes/serviceUsers' &&
        call.method === 'POST'
      )
        return { data: { id: 'service-1', name: 'Atlas' } };
      if (call.path === 'supportMailServers' && call.method === 'POST')
        return { data: server };
      if (call.path === 'supportMailboxes/accounts') {
        reloads.push(call.path);
        return { data: { accounts: [], identities: [], providers: [] } };
      }
      return answers(call);
    },
  });
  const name = await screen.findByLabelText(enUS.mail.displayName);
  await user.type(name, 'Draft');
  await user.click(
    screen.getByRole('button', { name: enUS.mail.createServiceUser }),
  );
  await user.click(
    await screen.findByRole('button', { name: enUS.mail.addServer }),
  );
  await screen.findByRole('combobox', { name: enUS.mail.serverPreset });
  expect(
    screen.queryByText(enUS.settings.discardTitle),
  ).not.toBeInTheDocument();
  const before = reloads.length;
  await user.click(screen.getByRole('button', { name: enUS.actions.cancel }));
  await waitFor(() =>
    expect(
      screen.queryByRole('combobox', { name: enUS.mail.serverPreset }),
    ).not.toBeInTheDocument(),
  );
  expect(
    screen.queryByText(enUS.settings.discardTitle),
  ).not.toBeInTheDocument();
  expect(screen.getByLabelText(enUS.mail.displayName)).toHaveValue('Draft');
  expect(reloads.length).toBe(before);
});
