import type { ApiCall } from '@nocobase/app-testing/client';
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import {
  agent,
  renderSupport,
  apiError,
  type Grants,
} from '../helpers/support-client.js';
import MailboxesPage from '../../client/pages/support/mail/mailboxes.js';
import MailboxEditor from '../../client/pages/support/mail/mailbox-editor.js';
import MailServerDialog from '../../client/pages/support/mail/mail-server-dialog.js';
import MailboxLog from '../../client/pages/support/mail/mailbox-log.js';
import PendingMailPage from '../../client/pages/support/mail/pending.js';
import PendingMailDetail from '../../client/pages/support/mail/pending-detail.js';
import {
  AcknowledgementLines,
  DeliveryProblem,
  DeliveryStatus,
} from '../../client/pages/support/mail/delivery-line.js';
import { TicketChannel } from '../../client/pages/support/tickets/channel.js';
import { SentTextHover } from '../../client/pages/support/tickets/detail/sent-text-hover.js';
import { MailEnvelopeLine } from '../../client/pages/support/mail/envelope-line.js';
import {
  MailRecipientsContext,
  useMailRecipientsState,
} from '../../client/pages/support/mail/recipients.js';
import { ReplyRecipients } from '../../client/pages/support/mail/recipients-view.js';
import {
  TicketMailContext,
  useTicketMailState,
} from '../../client/pages/support/mail/ticket-mail.js';
import { RouteLeaveBoundary } from '../../client/routing/route-leave-boundary.js';
import enUS from '../../client/locales/en-US.js';
import zhCN from '../../client/locales/zh-CN.js';

afterEach(cleanup);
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
  // As the server answers it: every language, these two changed, a third as shipped.
  acks: {
    'en-US': 'Received #{{number}}',
    'zh-CN': '已收到 #{{number}}',
    'ja-JP': '受け付けました #{{number}}',
  },
  syncError: null,
};
const grants: Grants = {
  'resource:support.mailboxes': ['read', 'update', 'connect'],
  'resource:support.pendingMail': ['read', 'claim', 'ignore'],
  'resource:support.mailOperations': ['retry', 'merge'],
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
  mailbox: {
    id: mailbox.id,
    address: mailbox.address,
    displayName: mailbox.displayName,
  },
};
function Pages() {
  return (
    <Routes>
      <Route path='/mailboxes' element={<MailboxesPage />}>
        <Route path='new' element={<MailboxEditor />} />
        <Route path=':mailboxId/log' element={<MailboxLog />} />
        <Route path=':mailboxId/edit' element={<MailboxEditor />}>
          <Route path='server/:serverId' element={<MailServerDialog />} />
        </Route>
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
        // As the API answers: the sender is in the snapshot, not beside it as in the list.
        from: undefined,
        snapshot: {
          ready: true,
          message: {
            ...pending,
            from: pending.from,
            text: '\n\nCustomer body\n\n\n\nSecond paragraph  \n\n',
            attachments: [],
          },
        },
        files: [
          {
            id: 'att-1',
            filename: 'invoice.pdf',
            ext: 'pdf',
            mimeType: 'application/pdf',
            size: 2048,
            createdAt: '2026-11-05T10:00:00Z',
            updatedAt: '2026-11-05T10:00:00Z',
            contentUrl: '/api/pendingMail/pending-1/attachments/att-1',
            inline: true,
          },
        ],
      },
    };
  if (call.path === 'companyOptions')
    return { data: [{ id: 'company-1', name: 'Atlas Robotics' }] };
  return apiError(404, 'NOT_HANDLED');
}
it('lists mailbox status and hides configuration actions without update permission', async () => {
  await renderSupport(<Pages />, {
    route: '/mailboxes',
    grants: { 'resource:support.mailboxes': ['read'] },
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
it('shows a mailbox’s incoming and outgoing mail from its row, to whoever may see the mailboxes, retrying only for who may change them', async () => {
  const log = (call: ApiCall): unknown =>
    call.path === 'supportMailboxes/box-1/syncRuns'
      ? {
          data: [
            {
              id: 'run-1',
              mode: 'incremental',
              phase: 'incremental',
              status: 'failed',
              processedMessages: 0,
              error: {
                code: 'MAIL_SYNC_FAILED',
                category: 'transient',
                retryable: true,
              },
              createdAt: '2026-11-30T09:00:00.000Z',
              completedAt: null,
              canManage: false,
            },
          ],
        }
      : call.path === 'supportMailboxes/box-1/submissions'
        ? {
            data: [
              {
                id: 'sub-1',
                status: 'accepted',
                recipientCount: 2,
                scheduledAt: null,
                error: null,
                createdAt: '2026-11-30T09:00:00.000Z',
                updatedAt: '2026-11-30T09:00:00.000Z',
                canRetry: false,
              },
            ],
          }
        : answers(call);
  await renderSupport(<Pages />, {
    route: '/mailboxes',
    grants: { 'resource:support.mailboxes': ['read'] },
    api: log,
  });
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', {
      name: enUS.support.actions.more.replace('{{name}}', mailbox.displayName),
    }),
  );
  // A reader has the log and nothing else in the menu.
  expect(
    screen.queryByRole('menuitem', { name: enUS.mail.deleteMailbox }),
  ).toBeNull();
  await user.click(
    await screen.findByRole('menuitem', { name: enUS.mail.log.title }),
  );
  const drawer = await screen.findByRole('dialog');
  expect(within(drawer).getByText(mailbox.address)).toBeInTheDocument();
  expect(
    await within(drawer).findByText(enUS.mail.log.runStatus.failed),
  ).toBeInTheDocument();
  expect(
    within(drawer).getByText(enUS.mail.reasons.MAIL_SYNC_FAILED),
  ).toBeInTheDocument();
  expect(
    within(drawer).queryByRole('button', { name: enUS.mail.log.retry }),
  ).toBeNull();
  await user.click(
    within(drawer).getByRole('tab', { name: enUS.mail.log.submissions }),
  );
  expect(
    await within(drawer).findByText(enUS.mail.log.sendStatus.accepted),
  ).toBeInTheDocument();
});

it('opens a mailbox from anywhere on its row to change its settings', async () => {
  await renderSupport(<Pages />, {
    route: '/mailboxes',
    grants,
    api: answers,
  });
  // A real link stretched over the row: the whole row opens it, a new tab included.
  const link = await screen.findByRole('link', { name: mailbox.displayName });
  expect(link).toHaveAttribute('href', '/mailboxes/box-1/edit');
  expect(link).toHaveClass('after:absolute', 'after:inset-0');
  expect(link.closest('tr')).toHaveClass('relative');
  fireEvent.click(link);
  expect(
    await screen.findByRole('heading', { name: enUS.mail.editMailbox }),
  ).toBeInTheDocument();
});
it.each(['en-US', 'zh-CN'] as const)(
  'saves sender and the acknowledgement with one operation key in %s',
  async (locale) => {
    const copy = locale === 'en-US' ? enUS : zhCN;
    const save = vi.fn((call: ApiCall) => ({
      data: { ...mailbox, ...(call.json as object) },
    }));
    const translate = vi.fn((call: ApiCall) => ({
      data: {
        texts: {
          'ja-JP': `翻訳 ${String((call.json as { text: string }).text)}`,
        },
        failed: ['ko-KR'],
      },
    }));
    const keys: (string | null)[] = [];
    await renderSupport(<Pages />, {
      route: '/mailboxes/box-1/edit',
      locale,
      grants,
      api: (call) =>
        call.path === 'supportMailboxes/box-1'
          ? save(call)
          : call.path === 'supportAcknowledgements/translate'
            ? translate(call)
            : answers(call),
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
    // Kept per language, opened on the reader's.
    const own = locale === 'en-US' ? 'en-US' : 'zh-CN';
    const ack = screen.getByRole('textbox', { name: copy.mail.ackContent });
    expect(ack).toHaveValue(mailbox.acks[own]);
    expect(
      screen.getByRole('combobox', { name: copy.acknowledgements.language }),
    ).toBeInTheDocument();
    // The others are translated from it only once it is changed here.
    const translateOthers = () =>
      screen.getByRole('button', {
        name: new RegExp(copy.acknowledgements.translateOthers.split('{{')[0]!),
      });
    expect(translateOthers()).toBeDisabled();
    await user.type(ack, ' ok');
    await user.click(translateOthers());
    await waitFor(() => expect(translate).toHaveBeenCalledOnce());
    expect(translate.mock.calls[0]![0].json).toEqual({
      kind: 'mail',
      language: own,
      text: `${mailbox.acks[own]} ok`,
    });
    await user.click(screen.getByRole('button', { name: copy.actions.save }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    // Saved with the change and what was translated; a language that failed keeps what it said.
    expect(save.mock.calls[0]![0].json).toMatchObject({
      displayName: 'Shared Service Desk',
      acks: {
        [own]: `${mailbox.acks[own]} ok`,
        'ja-JP': `翻訳 ${mailbox.acks[own]} ok`,
      },
    });
    expect(keys[0]).toMatch(/^\d+\.[0-9a-f-]+$/);
    await waitFor(() =>
      expect(
        screen.queryByRole('textbox', { name: copy.mail.displayName }),
      ).not.toBeInTheDocument(),
    );
  },
);
it('keeps the senders a mailbox ignores, one a line, refusing what is no address or domain', async () => {
  const save = vi.fn((call: ApiCall) => ({
    data: { ...mailbox, ...(call.json as object) },
  }));
  await renderSupport(<Pages />, {
    route: '/mailboxes/box-1/edit',
    grants,
    api: (call) =>
      call.path === 'supportMailboxes/box-1' ? save(call) : answers(call),
  });
  const list = await screen.findByRole('textbox', {
    name: enUS.mail.ignoredSendersField,
  });
  // A mailbox from before the list ignores nobody.
  expect(list).toHaveValue('');
  const user = userEvent.setup();
  await user.type(list, 'Alerts@Vendor.test{Enter}newsletter');
  expect(
    await screen.findByText(
      enUS.mail.ignoredSendersInvalid.replace('{{lines}}', 'newsletter'),
    ),
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: enUS.actions.save }));
  expect(save).not.toHaveBeenCalled();
  await user.clear(list);
  await user.type(list, 'Alerts@Vendor.test{Enter}@promo.test');
  await user.click(screen.getByRole('button', { name: enUS.actions.save }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0]![0].json).toMatchObject({
    ignoredSenders: ['alerts@vendor.test', '@promo.test'],
  });
});
it('ignores a mail and, if asked, its sender from now on, saying what else went with it', async () => {
  const ignore = vi.fn((_json: unknown) => ({
    data: { id: pending.id, sender: { rule: '@promo.test', ignored: 2 } },
  }));
  const from = { address: 'deals@promo.test' };
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      if (call.path === 'pendingMail/pending-1/ignore')
        return ignore(call.json);
      const response = answers(call);
      return call.path === 'pendingMail/pending-1'
        ? {
            data: {
              ...(response as { data: { snapshot: { message: object } } }).data,
              snapshot: {
                ready: true,
                message: {
                  ...(response as { data: { snapshot: { message: object } } })
                    .data.snapshot.message,
                  from,
                },
              },
              senderContact: null,
            },
          }
        : response;
    },
  });
  const user = userEvent.setup();
  const drawer = await screen.findByRole('dialog', { name: pending.subject });
  await user.click(
    await within(drawer).findByRole('button', { name: enUS.mail.ignore }),
  );
  const confirm = await screen.findByRole('alertdialog');
  // Only this mail unless chosen otherwise.
  expect(
    within(confirm).getByRole('radio', { name: enUS.mail.ignoreOnlyThis }),
  ).toBeChecked();
  expect(
    within(confirm).getByRole('radio', {
      name: enUS.mail.ignoreAddress.replace('{{address}}', from.address),
    }),
  ).toBeInTheDocument();
  await user.click(
    within(confirm).getByRole('radio', {
      name: enUS.mail.ignoreDomain.replace('{{domain}}', '@promo.test'),
    }),
  );
  await user.click(
    within(confirm).getByRole('button', { name: enUS.mail.ignore }),
  );
  await waitFor(() =>
    expect(ignore).toHaveBeenCalledWith({ ignoreSender: 'domain' }),
  );
  expect(
    await screen.findByText(
      enUS.mail.ignoredWithSender.replace('{{rule}}', '@promo.test'),
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText(enUS.mail.ignoredOthers_other.replace('{{count}}', '2')),
  ).toBeInTheDocument();
});
it('opens pending mail from anywhere on its row', async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail',
    grants,
    api: answers,
  });
  // A real link stretched over the row: the whole row opens it, a new tab included.
  const link = await screen.findByRole('link', { name: pending.subject });
  expect(link).toHaveAttribute('href', '/pending-mail/pending-1');
  // Which support mailbox it came to: its name over its address.
  const row = link.closest('li')!;
  expect(within(row).getByText(mailbox.displayName)).toBeInTheDocument();
  expect(within(row).getByText(mailbox.address)).toBeInTheDocument();
  expect(link).toHaveClass('after:absolute', 'after:inset-0');
  expect(link.closest('li')).toHaveClass('relative');
  fireEvent.click(link);
  expect(
    await screen.findByRole('dialog', { name: pending.subject }),
  ).toBeInTheDocument();
});
it("shows a pending mail's body under its heading, tidied, and its attachments to open", async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: answers,
  });
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  expect(
    within(dialog).getByRole('heading', { name: enUS.mail.messageBody }),
  ).toBeInTheDocument();
  // Rendered as the ticket's timeline renders it: no blank paragraphs around it, one per paragraph.
  expect(
    [...dialog.querySelectorAll('.max-h-96 p')].map((p) => p.textContent),
  ).toEqual(['Customer body', 'Second paragraph']);
  expect(
    within(dialog).getByRole('heading', { name: enUS.mail.attachments }),
  ).toBeInTheDocument();
  expect(within(dialog).getByText('invoice.pdf')).toBeInTheDocument();
  // Shown whole: nothing says it was cut.
  expect(
    within(dialog).queryByRole('link', { name: enUS.mail.fullBody }),
  ).not.toBeInTheDocument();
});
it('says before a mail is claimed which of its attachments the upload policy will leave out, and why', async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: async (call) => {
      const answer = await answers(call);
      if (call.path !== 'pendingMail/pending-1') return answer;
      const detail = (answer as { data: { files: object[] } }).data;
      return {
        data: {
          ...detail,
          files: [
            ...detail.files,
            {
              ...detail.files[0],
              id: 'att-2',
              filename: 'page.html',
              ext: 'html',
              refusal: 'FILE_TYPE_BLOCKED',
            },
          ],
        },
      };
    },
  });
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  expect(
    await within(dialog).findByText(
      'These attachments will not go into the ticket: page.html (file type not allowed)',
    ),
  ).toBeInTheDocument();
});

it('shows a reply without the earlier mail it quotes, and the quote on asking', async () => {
  const user = userEvent.setup();
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      const answer = answers(call);
      if (call.path !== 'pendingMail/pending-1') return answer;
      const detail = (answer as { data: Record<string, unknown> }).data;
      return { data: { ...detail, replyText: 'Customer body' } };
    },
  });
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  expect(
    [...dialog.querySelectorAll('.max-h-96 p')].map((p) => p.textContent),
  ).toEqual(['Customer body']);
  expect(
    within(dialog).getByText(enUS.mail.quoteHidden, { exact: false }),
  ).toBeInTheDocument();
  await user.click(
    within(dialog).getByRole('button', { name: enUS.mail.showQuote }),
  );
  expect(
    [...dialog.querySelectorAll('.max-h-96 p')].map((p) => p.textContent),
  ).toEqual(['Customer body', 'Second paragraph']);
  expect(
    within(dialog).getByRole('button', { name: enUS.mail.hideQuote }),
  ).toBeInTheDocument();
});

it('says a long mail is shown cut short and opens its whole text in a tab of its own', async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      const answer = answers(call);
      return call.path === 'pendingMail/pending-1'
        ? {
            data: {
              ...(answer as { data: object }).data,
              fullBody: {
                length: 1_600_000,
                url: '/main/api/pendingMail/pending-1/body',
              },
            },
          }
        : answer;
    },
  });
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  expect(within(dialog).getByText(/1,600,000 characters/)).toBeInTheDocument();
  const link = within(dialog).getByRole('link', { name: enUS.mail.fullBody });
  expect(link).toHaveAttribute('href', '/main/api/pendingMail/pending-1/body');
  expect(link).toHaveAttribute('target', '_blank');
});
it("warns under a chosen contact's other address and does not claim for it", async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) =>
      call.path === 'ticketOptions/contacts'
        ? {
            data: [
              {
                id: 'contact-1',
                name: 'Lin Xiao',
                email: 'lin@example.test',
                phone: null,
                jobTitle: null,
              },
            ],
          }
        : answers(call),
  });
  const user = userEvent.setup();
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  // An unknown sender starts on a new contact; this one picks an existing one.
  expect(
    await within(dialog).findByRole('textbox', { name: enUS.mail.contactName }),
  ).toBeInTheDocument();
  await user.click(
    within(dialog).getByRole('button', { name: enUS.mail.existingContact }),
  );
  await user.click(
    await within(dialog).findByRole('combobox', { name: enUS.mail.company }),
  );
  await user.click(
    await screen.findByRole('option', { name: 'Atlas Robotics' }),
  );
  await user.click(
    within(dialog).getByRole('combobox', { name: enUS.mail.contact }),
  );
  await user.click(await screen.findByRole('option', { name: /Lin Xiao/ }));
  const address = within(dialog).getByRole('textbox', {
    name: enUS.mail.email,
  });
  expect(address).toHaveValue('lin@example.test');
  // In the address's own cell, right under it, so the label stays beside the address.
  const warning = within(address.parentElement!).getByText(
    /already uses another address/,
  );
  expect(warning).toHaveClass('text-destructive');
  expect(
    within(dialog).getByRole('button', { name: enUS.mail.claim }),
  ).toBeDisabled();
});
it('names the sender and whom the mail was copied to, and shows why it waits as the list does', async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      const response = answers(call) as {
        data: { snapshot: { message: object } };
      };
      return call.path === 'pendingMail/pending-1'
        ? {
            data: {
              ...response.data,
              snapshot: {
                ...response.data.snapshot,
                message: {
                  ...response.data.snapshot.message,
                  from: { name: 'Alex Chen', address: 'alex@example.test' },
                  cc: [
                    { name: 'Lin Xiao', address: 'lin@example.test' },
                    { address: 'ops@example.test' },
                  ],
                },
              },
            },
          }
        : response;
    },
  });
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  expect(within(dialog).getByText('Alex Chen')).toBeInTheDocument();
  expect(within(dialog).getByText('alex@example.test')).toBeInTheDocument();
  expect(within(dialog).getByText(enUS.mail.cc)).toBeInTheDocument();
  expect(within(dialog).getByText('Lin Xiao')).toBeInTheDocument();
  expect(within(dialog).getByText('ops@example.test')).toBeInTheDocument();
  // One line, comma separated.
  expect(
    within(dialog).getByText(enUS.mail.cc).nextElementSibling,
  ).toHaveTextContent('Lin Xiao lin@example.test, ops@example.test');
  // Why it waits, as the list's tag; the state before it as words, not a second tag.
  expect(
    within(dialog)
      .getByText(enUS.mail.reasons.MAIL_SENDER_UNKNOWN)
      .closest('[data-slot=badge]'),
  ).not.toBeNull();
  expect(
    within(dialog).getByText(enUS.mail.pendingTab).closest('[data-slot=badge]'),
  ).toBeNull();
});
it('starts the claim form on the contact who sent the mail and their company', async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      if (call.path === 'ticketOptions/contacts')
        return {
          data: [
            {
              id: 'contact-1',
              name: 'Alex Chen',
              email: 'alex@example.test',
              phone: null,
              jobTitle: null,
            },
          ],
        };
      const response = answers(call);
      return call.path === 'pendingMail/pending-1'
        ? {
            data: {
              ...(response as { data: object }).data,
              senderContact: {
                id: 'contact-1',
                name: 'Alex Chen',
                email: 'alex@example.test',
                phone: null,
                jobTitle: null,
                company: {
                  id: 'company-1',
                  name: 'Atlas Robotics',
                  logo: null,
                },
              },
            },
          }
        : response;
    },
  });
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  expect(
    await within(dialog).findByRole('combobox', { name: enUS.mail.company }),
  ).toHaveValue('Atlas Robotics');
  expect(
    await within(dialog).findByRole('combobox', { name: enUS.mail.contact }),
  ).toHaveValue('Alex Chen');
  expect(
    within(dialog).getByRole('button', { name: enUS.mail.claim }),
  ).toBeEnabled();
});
it('offers to add a reply from someone not on its ticket to that ticket, or to make a ticket of its own', async () => {
  const claims: unknown[] = [];
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      if (call.path === 'pendingMail/pending-1/claim') {
        claims.push(call.json);
        return { data: { id: 'pending-1' } };
      }
      if (call.path === 'ticketOptions/contacts')
        return {
          data: [
            {
              id: 'contact-1',
              name: 'Alex',
              email: 'alex@example.test',
              phone: null,
              jobTitle: null,
            },
          ],
        };
      const response = answers(call);
      return call.path === 'pendingMail/pending-1'
        ? {
            data: {
              ...(response as { data: object }).data,
              reason: 'MAIL_THREAD_FORBIDDEN',
              ticket: { id: 'ticket-7', number: 7, title: 'MES sync' },
            },
          }
        : response;
    },
  });
  const user = userEvent.setup();
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  // It says which ticket it replies to, opening it.
  expect(
    within(dialog).getByRole('link', { name: '#7 MES sync' }),
  ).toHaveAttribute('href', '/tickets/everything/ticket-7');
  await user.click(
    await within(dialog).findByRole('combobox', { name: enUS.mail.company }),
  );
  await user.click(
    await screen.findByRole('option', { name: 'Atlas Robotics' }),
  );
  await user.click(
    within(dialog).getByRole('combobox', { name: enUS.mail.contact }),
  );
  await user.click(await screen.findByRole('option', { name: /Alex/ }));
  // Joining is the choice it starts on, and the ticket joined keeps its title and owner: neither is asked for.
  const choice = within(dialog).getByRole('group', {
    name: enUS.mail.claimAs,
  });
  const titleField = () =>
    within(dialog).queryByRole('textbox', { name: enUS.mail.ticketTitle });
  expect(titleField()).toBeNull();
  // A ticket of its own is named and owned like any new one.
  await user.click(
    within(choice).getByRole('button', { name: enUS.mail.newTicket }),
  );
  expect(titleField()).toHaveValue(pending.subject);
  expect(
    within(dialog).getByRole('button', { name: enUS.mail.claim }),
  ).toBeEnabled();
  await user.click(
    within(choice).getByRole('button', { name: 'Add to ticket #7' }),
  );
  expect(titleField()).toBeNull();
  const submit = within(dialog)
    .getAllByRole('button', { name: 'Add to ticket #7' })
    .find((button) => !choice.contains(button))!;
  await user.click(submit);
  await waitFor(() =>
    expect(claims).toEqual([
      expect.objectContaining({ contactId: 'contact-1', thread: 'join' }),
    ]),
  );
  expect(claims[0]).not.toHaveProperty('title');
  expect(await screen.findByText('Added to ticket #7')).toBeInTheDocument();
  // What was chosen became the ticket: the drawer closes without asking to discard it.
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: pending.subject }),
    ).not.toBeInTheDocument(),
  );
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});
it("offers to add a reply past its ticket's reopening period to that ticket, reopening it, starting on a ticket of its own", async () => {
  const claims: unknown[] = [];
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      if (call.path === 'pendingMail/pending-1/claim') {
        claims.push(call.json);
        return { data: { id: 'pending-1' } };
      }
      if (call.path === 'ticketOptions/contacts')
        return {
          data: [
            {
              id: 'contact-1',
              name: 'Alex',
              email: 'alex@example.test',
              phone: null,
              jobTitle: null,
            },
          ],
        };
      const response = answers(call);
      return call.path === 'pendingMail/pending-1'
        ? {
            data: {
              ...(response as { data: object }).data,
              reason: 'MAIL_TICKET_CLOSED',
              ticket: { id: 'ticket-15', number: 15, title: 'Bulk import' },
            },
          }
        : response;
    },
  });
  const user = userEvent.setup();
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  await user.click(
    await within(dialog).findByRole('combobox', { name: enUS.mail.company }),
  );
  await user.click(
    await screen.findByRole('option', { name: 'Atlas Robotics' }),
  );
  await user.click(
    within(dialog).getByRole('combobox', { name: enUS.mail.contact }),
  );
  await user.click(await screen.findByRole('option', { name: /Alex/ }));
  const choice = within(dialog).getByRole('group', {
    name: enUS.mail.claimAs,
  });
  // A ticket of its own to start, as the period means.
  expect(
    within(choice).getByRole('button', { name: enUS.mail.newTicket }),
  ).toHaveAttribute('aria-pressed', 'true');
  await user.click(
    within(choice).getByRole('button', { name: 'Add to ticket #15' }),
  );
  // Joining says it reopens the ticket.
  expect(
    within(dialog).getByText(enUS.mail.joinReopens.replace('{{number}}', '15')),
  ).toBeInTheDocument();
  const submit = within(dialog)
    .getAllByRole('button', { name: 'Add to ticket #15' })
    .find((button) => !choice.contains(button))!;
  await user.click(submit);
  await waitFor(() =>
    expect(claims).toEqual([
      expect.objectContaining({
        contactId: 'contact-1',
        thread: 'join',
        ticketId: 'ticket-15',
      }),
    ]),
  );
});
it('lists the tickets a conflicting mail names, and adds it to the one chosen', async () => {
  const claims: unknown[] = [];
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      if (call.path === 'pendingMail/pending-1/claim') {
        claims.push(call.json);
        return { data: { id: 'pending-1' } };
      }
      if (call.path === 'ticketOptions/contacts')
        return {
          data: [
            {
              id: 'contact-1',
              name: 'Alex',
              email: 'alex@example.test',
              phone: null,
              jobTitle: null,
            },
          ],
        };
      const response = answers(call);
      return call.path === 'pendingMail/pending-1'
        ? {
            data: {
              ...(response as { data: object }).data,
              reason: 'MAIL_THREAD_CONFLICT',
              ticket: null,
              tickets: [
                {
                  id: 'ticket-1',
                  number: 1,
                  title: 'MES sync',
                  via: ['subject'],
                },
                {
                  id: 'ticket-7',
                  number: 7,
                  title: 'Garbled export',
                  via: ['reply'],
                },
              ],
            },
          }
        : response;
    },
  });
  const user = userEvent.setup();
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  // Both tickets it names, each opening.
  expect(
    within(dialog).getByRole('link', { name: '#1 MES sync' }),
  ).toHaveAttribute('href', '/tickets/everything/ticket-1');
  expect(
    within(dialog).getByRole('link', { name: '#7 Garbled export' }),
  ).toHaveAttribute('href', '/tickets/everything/ticket-7');
  // Each says how it is named.
  expect(
    within(dialog).getByRole('link', { name: '#7 Garbled export' })
      .parentElement,
  ).toHaveTextContent(enUS.mail.namedVia.reply);
  expect(
    within(dialog).getByRole('link', { name: '#1 MES sync' }).parentElement,
  ).toHaveTextContent(enUS.mail.namedVia.subject);
  await user.click(
    await within(dialog).findByRole('combobox', { name: enUS.mail.company }),
  );
  await user.click(
    await screen.findByRole('option', { name: 'Atlas Robotics' }),
  );
  await user.click(
    within(dialog).getByRole('combobox', { name: enUS.mail.contact }),
  );
  await user.click(await screen.findByRole('option', { name: /Alex/ }));
  // Each is offered, the first chosen to start, with a ticket of its own besides.
  const choice = within(dialog).getByRole('group', {
    name: enUS.mail.claimAs,
  });
  expect(
    within(choice).getByRole('button', { name: 'Add to ticket #1' }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(
    within(choice).getByRole('button', { name: enUS.mail.newTicket }),
  ).toBeInTheDocument();
  await user.click(
    within(choice).getByRole('button', { name: 'Add to ticket #7' }),
  );
  const submit = within(dialog)
    .getAllByRole('button', { name: 'Add to ticket #7' })
    .find((button) => !choice.contains(button))!;
  await user.click(submit);
  await waitFor(() =>
    expect(claims).toEqual([
      expect.objectContaining({
        contactId: 'contact-1',
        thread: 'join',
        ticketId: 'ticket-7',
      }),
    ]),
  );
  expect(await screen.findByText('Added to ticket #7')).toBeInTheDocument();
});
it('shows each view of mail beside the title with how many it holds', async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail',
    grants,
    api: (call) => {
      if (call.path === 'pendingMail' && call.query?.view === 'processed')
        return { data: [], meta: { total: 5 } };
      if (call.path === 'pendingMail' && call.query?.view === 'ignored')
        return { data: [], meta: { total: 2 } };
      return answers(call);
    },
  });
  const views = await screen.findByRole('navigation', {
    name: enUS.mail.pendingView,
  });
  await waitFor(() =>
    expect(
      within(views)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      `${enUS.mail.pendingTab}1`,
      `${enUS.mail.processedTab}5`,
      `${enUS.mail.ignoredTab}2`,
    ]),
  );
  expect(
    within(views).getByRole('link', { name: new RegExp(enUS.mail.pendingTab) }),
  ).toHaveAttribute('aria-current', 'page');
});
it('lists processed mail with the ticket it went into: the row opens the mail, the ticket opens from its own link', async () => {
  const processed = {
    ...pending,
    state: 'processed',
    reason: null,
    ticket: { id: 'ticket-1', number: 1679, title: 'Login help' },
    outcome: 'created',
    processedBy: { id: 'u1', name: 'Zhang San' },
    processedAt: '2026-11-05T10:05:00Z',
  };
  await renderSupport(<Pages />, {
    route: '/pending-mail',
    grants,
    api: (call) => {
      if (call.path === 'pendingMail' && call.query?.view === 'processed')
        return { data: [processed], meta: { total: 1 } };
      if (call.path === 'pendingMail/pending-1') {
        const response = answers(call) as { data: object };
        return { data: { ...response.data, ...processed } };
      }
      return answers(call);
    },
  });
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('link', { name: enUS.mail.processedTab }),
  );
  const ticket = await screen.findByRole('link', { name: '#1679 Login help' });
  expect(ticket).toHaveAttribute('href', '/tickets/everything/ticket-1');
  const mailLink = screen.getByRole('link', { name: pending.subject });
  expect(mailLink).toHaveAttribute(
    'href',
    '/pending-mail/pending-1?view=processed',
  );
  await user.click(mailLink);
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  // Read only: where it stands, the ticket it went into, how; nothing to claim, retry or ignore.
  expect(within(dialog).getAllByRole('definition')[0]).toHaveTextContent(
    enUS.mail.processedTab,
  );
  expect(
    within(dialog).getByRole('link', { name: '#1679 Login help' }),
  ).toHaveAttribute('href', '/tickets/everything/ticket-1');
  expect(within(dialog).getByText(enUS.mail.wentInto)).toBeInTheDocument();
  expect(within(dialog).getByText(/Zhang San/)).toBeInTheDocument();
  expect(
    within(dialog).queryByRole('button', { name: enUS.mail.claim }),
  ).not.toBeInTheDocument();
  expect(
    within(dialog).queryByRole('button', { name: enUS.mail.ignore }),
  ).not.toBeInTheDocument();
});
it('says how processed mail went in: on its own or by whose hand', async () => {
  const processed = (id: string, extra: object) => ({
    ...pending,
    id,
    state: 'processed',
    reason: null,
    ticket: { id: `ticket-${id}`, number: 1, title: `Ticket ${id}` },
    ...extra,
  });
  await renderSupport(<Pages />, {
    route: '/pending-mail',
    grants,
    api: (call) =>
      call.path === 'pendingMail' && call.query?.view === 'processed'
        ? {
            data: [
              processed('a', { outcome: 'created', processedBy: null }),
              processed('b', { outcome: 'added', processedBy: null }),
              processed('c', {
                outcome: 'created',
                processedBy: { id: 'u1', name: 'Zhang San' },
              }),
              processed('d', { outcome: null, processedBy: null }),
            ],
            meta: { total: 4 },
          }
        : answers(call),
  });
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('link', { name: enUS.mail.processedTab }),
  );
  expect(await screen.findByText(enUS.mail.autoCreated)).toBeInTheDocument();
  expect(screen.getByText(enUS.mail.autoAdded)).toBeInTheDocument();
  expect(
    screen.getByText(enUS.mail.claimedBy.replace('{{name}}', 'Zhang San')),
  ).toBeInTheDocument();
  // Mail processed before this was recorded says nothing rather than guess.
  expect(screen.getAllByText(/automatically|Made a ticket/)).toHaveLength(3);
});
it('filters the list by support mailbox and reason, in the address', async () => {
  const lists: Record<string, string | undefined>[] = [];
  await renderSupport(<Pages />, {
    route: '/pending-mail',
    grants,
    api: (call) => {
      if (call.path === 'pendingMail') {
        lists.push({ ...(call.query as Record<string, string>) });
        return { data: [pending], meta: { total: 1 } };
      }
      if (call.path === 'pendingMail/mailboxes')
        return {
          data: [
            {
              id: mailbox.id,
              address: mailbox.address,
              displayName: mailbox.displayName,
            },
          ],
        };
      return answers(call);
    },
  });
  await screen.findByRole('link', { name: pending.subject });
  // In the Filters menu, as on the other lists: each filter opens its values beside it.
  const choose = async (filter: string, value: string) => {
    // Picking a value leaves the menu open, so it is opened only when closed.
    if (!screen.queryAllByRole('menu').length)
      await userEvent.click(screen.getByRole('button', { name: /^Filters/u }));
    await userEvent.click(
      await screen.findByRole('menuitem', { name: filter }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: value }),
    );
  };
  // A mailbox by its name, its address on a muted line under it.
  await choose(
    enUS.mail.filterMailbox,
    `${mailbox.displayName}${mailbox.address}`,
  );
  await choose(enUS.mail.filterReason, enUS.mail.reasons.MAIL_SENDER_UNKNOWN);
  await waitFor(() =>
    expect(lists.at(-1)).toMatchObject({
      view: 'pending',
      mailboxId: mailbox.id,
      reason: 'MAIL_SENDER_UNKNOWN',
    }),
  );
  await userEvent.click(
    await screen.findByRole('menuitem', { name: enUS.support.filters.clear }),
  );
  await waitFor(() => expect(lists.at(-1)).not.toHaveProperty('reason'));
  expect(lists.at(-1)).not.toHaveProperty('mailboxId');
});
it('explains on hover what the automatic filter sets aside', async () => {
  const filtered = {
    ...pending,
    state: 'ignored',
    reason: 'MAIL_FILTERED',
    ignoredAt: new Date().toISOString(),
  };
  await renderSupport(<Pages />, {
    route: '/pending-mail?view=ignored',
    grants,
    api: (call) =>
      call.path === 'pendingMail' && call.query?.view === 'ignored'
        ? { data: [filtered], meta: { total: 1 } }
        : answers(call),
  });
  const user = userEvent.setup();
  const badge = await screen.findByText(enUS.mail.reasons.MAIL_FILTERED);
  await user.hover(badge);
  expect(await screen.findByText(enUS.mail.filteredHint)).toBeInTheDocument();
});
it("explains on hover that the mailbox's ignored senders set a mail aside", async () => {
  const listed = {
    ...pending,
    state: 'ignored',
    reason: 'MAIL_SENDER_IGNORED',
    ignoredAt: new Date().toISOString(),
  };
  await renderSupport(<Pages />, {
    route: '/pending-mail?view=ignored',
    grants,
    api: (call) =>
      call.path === 'pendingMail' && call.query?.view === 'ignored'
        ? { data: [listed], meta: { total: 1 } }
        : answers(call),
  });
  const user = userEvent.setup();
  await user.hover(
    await screen.findByText(enUS.mail.reasons.MAIL_SENDER_IGNORED),
  );
  expect(
    await screen.findByText(enUS.mail.senderIgnoredHint),
  ).toBeInTheDocument();
});
it('lists ignored mail apart and processes one again from its page', async () => {
  const restore = vi.fn(() => ({ data: { id: pending.id } }));
  const ignored = {
    ...pending,
    state: 'ignored',
    reason: 'MAIL_SENDER_UNKNOWN',
    ignoredAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
  };
  await renderSupport(<Pages />, {
    route: '/pending-mail',
    grants,
    api: (call) => {
      if (call.path.endsWith('/restore')) return restore();
      if (call.path === 'pendingMail' && call.query?.view === 'ignored')
        return { data: [ignored], meta: { total: 1 } };
      if (call.path === 'pendingMail/pending-1') {
        const response = answers(call) as { data: object };
        return { data: { ...response.data, ...ignored } };
      }
      return answers(call);
    },
  });
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('link', { name: enUS.mail.ignoredTab }),
  );
  // Why it was ignored: by a person, under a column saying so.
  expect(await screen.findByText(enUS.mail.ignoredByPerson)).toBeVisible();
  expect(screen.getByText(enUS.mail.ignoredReason)).toBeInTheDocument();
  // When it was ignored, in a column of its own.
  // The column's title, and its name read out with the row's value.
  expect(screen.getAllByText(enUS.mail.ignoredAt)).toHaveLength(2);
  expect(screen.getByText('3 hours ago')).toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: pending.subject }));
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  // Where it stands, first, and why it was ignored.
  const facts = within(dialog).getAllByRole('definition');
  expect(facts[0]).toHaveTextContent(enUS.mail.ignoredTab);
  // Why it was ignored, in the row right under where it stands.
  expect(facts[1]).toHaveTextContent(enUS.mail.ignoredByPerson);
  expect(within(dialog).getByText(enUS.mail.ignoredReason)).toBeInTheDocument();
  // Read only: no claim, only processing it again.
  const again = await within(dialog).findByRole('button', {
    name: enUS.mail.restore,
  });
  expect(
    within(dialog).queryByRole('button', { name: enUS.mail.claim }),
  ).not.toBeInTheDocument();
  await user.click(again);
  await waitFor(() => expect(restore).toHaveBeenCalledOnce());
});
it('claims unknown mail while creating a matching contact, then refreshes the pending list', async () => {
  const claim = vi.fn((_json: unknown) => ({ data: { id: pending.id } }));
  let converted = false;
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      if (call.path.endsWith('/claim')) {
        converted = true;
        return claim(call.json);
      }
      if (call.path === 'pendingMail' && converted)
        return { data: [], meta: { total: 0 } };
      return answers(call);
    },
  });
  const user = userEvent.setup();
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  // The new ticket is called by the subject until someone renames it here.
  const title = await within(dialog).findByRole('textbox', {
    name: enUS.mail.ticketTitle,
  });
  expect(title).toHaveValue(pending.subject);
  await user.clear(title);
  await user.type(title, 'Export fails for large reports');
  // Without `assign` on tickets, the owner is nobody or oneself.
  const owner = within(dialog).getByRole('combobox', {
    name: enUS.tickets.fields.owner,
  });
  expect(owner).toHaveTextContent(enUS.tickets.unassigned);
  await user.click(owner);
  await user.click(
    await screen.findByRole('option', { name: enUS.tickets.create.ownerMe }),
  );
  await user.click(
    await within(dialog).findByRole('button', { name: enUS.mail.newContact }),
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
  // A new contact takes the sender's address and what is filled in beside it.
  expect(
    within(dialog).getByRole('textbox', { name: enUS.mail.email }),
  ).toHaveValue(pending.from.address);
  expect(
    within(dialog).getByRole('textbox', { name: enUS.mail.email }),
  ).toBeDisabled();
  await user.type(
    within(dialog).getByRole('textbox', { name: enUS.mail.phone }),
    '+1 555 0100',
  );
  await user.click(
    within(dialog).getByRole('button', { name: enUS.mail.claim }),
  );
  await waitFor(() => expect(claim).toHaveBeenCalledOnce());
  expect(claim).toHaveBeenCalledWith(
    expect.objectContaining({
      title: 'Export fails for large reports',
      companyId: 'company-1',
      name: 'Alex Rivera',
      phone: '+1 555 0100',
      ownerId: agent.id,
    }),
  );
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: pending.subject }),
    ).not.toBeInTheDocument(),
  );
});
it('keeps sender content visible and hides actions for read-only pending mail', async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants: { 'resource:support.pendingMail': ['read'] },
    api: answers,
  });
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  expect(await within(dialog).findByText(/Customer body/)).toBeInTheDocument();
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
it('shows how each reply went by mail beside it, and retries a failed one in place', async () => {
  let accepted = false;
  const retry = vi.fn(() => {
    accepted = true;
    return { data: {} };
  });
  // The ticket page's part: its mail, read once, given to what its timeline shows.
  function Mail() {
    const mail = useTicketMailState('ticket-1', {
      enabled: true,
      canHandle: true,
      revision: 0,
    });
    const reply = mail?.byEntry.get('entry-1');
    const envelope = mail?.envelopes.get('entry-0');
    return (
      <TicketMailContext value={mail}>
        {envelope ? <MailEnvelopeLine envelope={envelope} /> : null}
        {reply ? <DeliveryStatus delivery={reply} /> : null}
        {reply ? <DeliveryProblem delivery={reply} /> : null}
        <AcknowledgementLines />
      </TicketMailContext>
    );
  }
  await renderSupport(<Mail />, {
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
                  error: accepted ? null : 'SMTP_RECIPIENTS_REJECTED',
                  canRetry: !accepted,
                },
                {
                  id: 'ack-1',
                  entryId: null,
                  status: 'accepted',
                  error: null,
                  canRetry: false,
                },
              ],
              followers: [{ id: 'f-1', contactId: 'c-2' }],
              mergedIntoId: null,
              envelopes: [
                {
                  entryId: 'entry-0',
                  from: { address: 'ada@example.test', name: 'Ada' },
                  cc: [
                    { address: 'bob@example.test', name: 'Bob' },
                    { address: 'carol@example.test' },
                  ],
                },
              ],
            },
          },
  });
  const user = userEvent.setup();
  // The reply: failed, why, and a retry; copied to its follower.
  expect(
    await screen.findByLabelText(
      `${enUS.mail.sentByMail} · ${enUS.mail.delivery.failed}`,
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText(enUS.mail.reasons.SMTP_RECIPIENTS_REJECTED),
  ).toBeInTheDocument();
  // The customer's mail: who it came from, by the name the mail gave, and whom it was copied to, each under its label.
  const from = screen.getByText(enUS.mail.envelope.from, { selector: 'dt' });
  expect(from.nextElementSibling?.textContent).toBe('Ada ada@example.test');
  const cc = screen.getByText(enUS.mail.envelope.cc, { selector: 'dt' });
  expect(
    [...(cc.nextElementSibling?.children ?? [])].map(
      (item) => item.textContent,
    ),
  ).toEqual(['Bob bob@example.test,', 'carol@example.test']);
  // The acknowledgement, where the ticket was created.
  expect(
    screen.getByText(
      enUS.mail.ackSent.replace('{{status}}', enUS.mail.delivery.accepted),
    ),
  ).toBeInTheDocument();
  await user.click(
    screen.getByRole('button', { name: enUS.mail.retryDelivery }),
  );
  expect(retry).toHaveBeenCalledOnce();
  expect(
    await screen.findByLabelText(
      `${enUS.mail.sentByMail} · ${enUS.mail.delivery.accepted}`,
    ),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: enUS.mail.retryDelivery }),
  ).not.toBeInTheDocument();
});

it('shows a long Cc list in part, with each name beside its address', async () => {
  await renderSupport(
    <MailEnvelopeLine
      envelope={{
        from: { address: 'pearl@example.test' },
        cc: [
          { address: 'cao3769@example.test', name: 'cao3769' },
          { address: 'bob@example.test', name: 'Bob Lee' },
          { address: 'carol@example.test' },
          { address: 'dan@example.test' },
          { address: 'erin@example.test' },
        ],
      }}
    />,
    { route: '/tickets/all/ticket-1', grants, api: () => ({ data: {} }) },
  );
  const cc = screen.getByText(enUS.mail.envelope.cc, { selector: 'dt' })
    .nextElementSibling as HTMLElement;
  const items = () => [...cc.children].map((item) => item.textContent);
  expect(items()).toEqual([
    'cao3769 cao3769@example.test,',
    'Bob Lee bob@example.test,',
    'carol@example.test,',
    enUS.mail.envelope.ccMore.replace('{{count}}', '2'),
  ]);
  fireEvent.click(
    screen.getByRole('button', {
      name: enUS.mail.envelope.ccMore.replace('{{count}}', '2'),
    }),
  );
  expect(items().slice(3)).toEqual(['dan@example.test,', 'erin@example.test']);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('shows under a reply by mail whom it went to and was copied to', async () => {
  await renderSupport(
    <MailEnvelopeLine
      envelope={{
        from: null,
        to: [{ address: 'ada@example.test', name: 'Ada' }],
        cc: [{ address: 'partner@example.test' }],
      }}
    />,
    { route: '/tickets/all/ticket-1', grants, api: () => ({ data: {} }) },
  );
  expect(
    screen.queryByText(enUS.mail.envelope.from, { selector: 'dt' }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(enUS.mail.envelope.to, { selector: 'dt' })
      .nextElementSibling,
  ).toHaveTextContent('Ada ada@example.test');
  expect(
    screen.getByText(enUS.mail.envelope.cc, { selector: 'dt' })
      .nextElementSibling,
  ).toHaveTextContent('partner@example.test');
});

it('says whom a reply by mail goes to, and changes its Cc in place to contacts or any address', async () => {
  const to = {
    contactId: 'contact-1',
    name: 'Ada',
    address: 'ada@example.test',
  };
  const bob = {
    contactId: 'contact-2',
    name: 'Bob',
    address: 'bob@example.test',
  };
  const carol = {
    contactId: null,
    name: 'Carol',
    address: 'carol@example.test',
  };
  let data = { to, cc: [bob], fromLatestMail: true, options: [carol] };
  const saved: { cc: { address: string; name?: string }[] }[] = [];
  function Recipients() {
    const state = useMailRecipientsState('ticket-1', {
      enabled: true,
      canEdit: true,
      revision: 0,
    });
    return (
      <MailRecipientsContext value={state}>
        <ReplyRecipients />
      </MailRecipientsContext>
    );
  }
  await renderSupport(<Recipients />, {
    route: '/tickets/all/ticket-1',
    grants,
    api: (call) => {
      if (call.method === 'PUT') {
        const json = call.json as { cc: { address: string; name?: string }[] };
        saved.push(json);
        const known = [bob, carol];
        data = {
          to,
          cc: json.cc.map(
            (item) =>
              known.find((person) => person.address === item.address) ?? {
                contactId: null,
                name: '',
                address: item.address,
              },
          ),
          fromLatestMail: false,
          options: known.filter(
            (person) =>
              !json.cc.some((item) => item.address === person.address),
          ),
        };
      }
      return { data };
    },
  });
  const ccLabel = await screen.findByText(enUS.mail.recipients.cc, {
    selector: 'dt',
  });
  expect(
    screen.getByText(enUS.mail.recipients.to, { selector: 'dt' })
      .nextElementSibling,
  ).toHaveTextContent('Ada ada@example.test');
  expect(ccLabel.nextElementSibling).toHaveTextContent('Bob bob@example.test');
  const user = userEvent.setup();
  await user.click(
    screen.getByRole('button', { name: enUS.mail.recipients.edit }),
  );
  const field = screen.getByRole('combobox', { name: enUS.mail.recipients.cc });
  // Choosing someone listed keeps whom the ticket already copies.
  await user.click(field);
  await user.click(await screen.findByRole('option', { name: /Carol/ }));
  await waitFor(() =>
    expect(saved.at(-1)).toEqual({
      cc: [
        { address: 'bob@example.test', name: 'Bob' },
        { address: 'carol@example.test', name: 'Carol' },
      ],
    }),
  );
  // Any address may be typed; text that is no address is not copied.
  await user.type(field, 'not an address');
  await user.click(
    await screen.findByRole('option', {
      name: enUS.mail.recipients.addAddress.replace('{name}', 'not an address'),
    }),
  );
  expect(
    await screen.findByText(enUS.mail.recipients.invalidAddress),
  ).toBeInTheDocument();
  expect(saved).toHaveLength(1);
  await user.clear(field);
  await user.type(field, 'Partner@Example.test');
  await user.click(
    await screen.findByRole('option', {
      name: enUS.mail.recipients.addAddress.replace(
        '{name}',
        'Partner@Example.test',
      ),
    }),
  );
  await waitFor(() =>
    expect(saved.at(-1)).toEqual({
      cc: [
        { address: 'bob@example.test', name: 'Bob' },
        { address: 'carol@example.test', name: 'Carol' },
        { address: 'partner@example.test' },
      ],
    }),
  );
  // Escape only leaves the options: the Cc stays as it is.
  await user.keyboard('{Escape}{Escape}');
  await user.click(
    await screen.findByRole('button', { name: enUS.mail.recipients.done }),
  );
  expect(saved).toHaveLength(2);
  expect(
    screen.getByText(enUS.mail.recipients.cc, { selector: 'dt' })
      .nextElementSibling,
  ).toHaveTextContent(
    'Bob bob@example.test,Carol carol@example.test,partner@example.test',
  );
});

it('retries a failed incoming message and, processed, names its ticket and closes', async () => {
  let recovered = false;
  const retry = vi.fn(() => {
    recovered = true;
    return {
      data: {
        id: 'pending-1',
        state: 'processed',
        reason: null,
        outcome: 'created',
        ticket: { id: 'ticket-1', number: 42, title: 'Help' },
      },
    };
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
  expect(await screen.findByText('Made into ticket #42')).toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: pending.subject }),
    ).not.toBeInTheDocument(),
  );
});
it('says a body is not downloaded yet when the provider gave no preview of it', async () => {
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      const response = answers(call) as {
        data: { snapshot: { message: object } };
      };
      return call.path === 'pendingMail/pending-1'
        ? {
            data: {
              ...response.data,
              state: 'retry',
              reason: 'MAIL_CONTENT_INCOMPLETE',
              snapshot: {
                ready: false,
                message: {
                  ...response.data.snapshot.message,
                  text: undefined,
                  preview: '',
                },
              },
            },
          }
        : response;
    },
  });
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  expect(
    within(dialog).getByRole('heading', { name: enUS.mail.messageBody }),
  ).toBeInTheDocument();
  expect(
    within(dialog).getByText(enUS.mail.bodyNotDownloaded),
  ).toBeInTheDocument();
  expect(
    within(dialog).queryByText(enUS.mail.previewOnly),
  ).not.toBeInTheDocument();
});
it('keeps the drawer open on a retry that leaves the mail waiting, showing why it waits now', async () => {
  let retried = false;
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      if (call.path.endsWith('/retry')) {
        retried = true;
        return {
          data: {
            id: 'pending-1',
            state: 'pending',
            reason: 'MAIL_SENDER_UNKNOWN',
            outcome: null,
            ticket: null,
          },
        };
      }
      const response = answers(call);
      if (call.path === 'pendingMail/pending-1')
        return {
          data: {
            ...(response as { data: object }).data,
            state: retried ? 'pending' : 'retry',
            reason: retried ? 'MAIL_SENDER_UNKNOWN' : 'MAIL_CONTENT_INCOMPLETE',
            snapshot: {
              ...(response as { data: { snapshot: object } }).data.snapshot,
              ready: retried,
            },
          },
        };
      return response;
    },
  });
  const user = userEvent.setup();
  const dialog = await screen.findByRole('dialog', { name: pending.subject });
  expect(
    within(dialog).getByText(enUS.mail.reasons.MAIL_CONTENT_INCOMPLETE),
  ).toBeInTheDocument();
  // Without its body, the preview is called that.
  expect(
    within(dialog).getByRole('heading', { name: enUS.mail.messagePreview }),
  ).toBeInTheDocument();
  expect(within(dialog).getByText(enUS.mail.previewOnly)).toBeInTheDocument();
  await user.click(
    await within(dialog).findByRole('button', {
      name: enUS.mail.retryProcessing,
    }),
  );
  expect(await screen.findByText(enUS.mail.retryWaiting)).toBeInTheDocument();
  // Still open, on the reason it waits for now, with nothing left to retry.
  expect(
    await within(dialog).findByText(enUS.mail.reasons.MAIL_SENDER_UNKNOWN),
  ).toBeInTheDocument();
  expect(
    within(dialog).queryByRole('button', { name: enUS.mail.retryProcessing }),
  ).not.toBeInTheDocument();
  expect(
    within(dialog).getByRole('heading', { name: enUS.mail.messageBody }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('dialog', { name: pending.subject }),
  ).toBeInTheDocument();
});
/**
 * A person checks an unknown claim later, not in the same instant: by then the claim form's save has ended (it ends
 * a task after `submitting` drops), so a close that still saw changed values would ask to discard them.
 */
const afterTheSave = () => new Promise((resolve) => setTimeout(resolve, 0));
it('settles an unknown claim from the mail itself: gone from pending mail, it became a ticket', async () => {
  let claimed = false;
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      // The ticket was made, but the answer was lost.
      if (call.path.endsWith('/claim')) {
        claimed = true;
        return apiError(503);
      }
      if (call.path === 'pendingMail/pending-1' && claimed)
        return apiError(404, 'MAIL_PENDING_NOT_FOUND');
      return answers(call);
    },
  });
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: enUS.mail.newContact }),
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
  const check = await screen.findByRole('button', {
    name: enUS.support.unknownOutcome.check,
  });
  await afterTheSave();
  await user.click(check);
  // No asking: it is settled, and the mail closes.
  expect(
    await screen.findByText(enUS.support.unknownOutcome.found),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: pending.subject }),
    ).not.toBeInTheDocument(),
  );
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});
it('settles an unknown claim the server committed: the mail reads back processed, and the drawer closes', async () => {
  let claimed = false;
  await renderSupport(<Pages />, {
    route: '/pending-mail/pending-1',
    grants,
    api: (call) => {
      // The ticket was made, but the answer was lost.
      if (call.path.endsWith('/claim')) {
        claimed = true;
        return apiError(503);
      }
      // As the server answers it: the detail still reads claimed mail, now processed into its ticket.
      if (call.path === 'pendingMail/pending-1' && claimed) {
        const detail = answers(call) as { data: Record<string, unknown> };
        return {
          data: {
            ...detail.data,
            state: 'processed',
            ticket: { id: 'ticket-1', number: 42, title: pending.subject },
          },
        };
      }
      return answers(call);
    },
  });
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: enUS.mail.newContact }),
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
  const check = await screen.findByRole('button', {
    name: enUS.support.unknownOutcome.check,
  });
  await afterTheSave();
  await user.click(check);
  expect(
    await screen.findByText(enUS.support.unknownOutcome.found),
  ).toBeInTheDocument();
  expect(
    screen.queryByText(enUS.support.unknownOutcome.manual),
  ).not.toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: pending.subject }),
    ).not.toBeInTheDocument(),
  );
  // The changed claim form became the ticket: closing does not ask to discard it.
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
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
    await screen.findByRole('button', { name: enUS.mail.newContact }),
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

const workspace = {
  imapHost: 'imap.gmail.com',
  imapPort: 993,
  imapSecure: true,
  smtpHost: 'smtp.gmail.com',
  smtpPort: 465,
  smtpSecure: true,
  sentCopyMode: 'server',
};

/** A new mailbox, which opens on its connect card, with what detection finds for each domain. */
async function openConnect(
  posted: { path: string; json: unknown }[],
  detect: Record<string, unknown>,
  accounts: () => unknown = () => ({
    accounts: [],
    identities: [],
    providers: [],
  }),
) {
  const asked: string[] = [];
  await renderSupport(<Pages />, {
    route: '/mailboxes/new',
    grants,
    api: (call) => {
      if (call.method === 'POST')
        posted.push({ path: call.path, json: call.json });
      if (call.path === 'supportMailboxes/detect') {
        const domain = String(call.query?.domain);
        asked.push(domain);
        return { data: detect[domain] ?? { kind: 'unknown' } };
      }
      if (
        call.path === 'supportMailboxes/serviceUsers' &&
        call.method === 'POST'
      )
        return { data: { id: 'service-1', name: 'help@acme.test' } };
      if (call.path === 'supportMailboxes/connect')
        return { data: { id: 'account-new' } };
      if (call.path.startsWith('supportMailboxes/accounts'))
        return { data: accounts() };
      return answers(call);
    },
  });
  await screen.findByText(enUS.mail.connectHint);
  return asked;
}

it('finds the servers from the address, so a mailbox connects with its address and code alone', async () => {
  const user = userEvent.setup();
  const posted: { path: string; json: unknown }[] = [];
  let connected = false;
  const asked = await openConnect(
    posted,
    {
      'acme.test': {
        kind: 'server',
        name: 'Google Workspace',
        server: workspace,
      },
    },
    () => ({
      accounts: connected
        ? [
            {
              id: 'account-new',
              address: 'help@acme.test',
              provider: { type: 'imap-smtp', name: 'imap-gmail-com' },
            },
          ]
        : [],
      identities: connected
        ? [
            {
              id: 'identity-new',
              accountId: 'account-new',
              address: 'help@acme.test',
              canSend: true,
            },
          ]
        : [],
      providers: [],
    }),
  );
  // Nothing else is asked for until the mailbox is connected.
  expect(screen.getByLabelText(`${enUS.mail.displayName}*`)).not.toBeVisible();
  const connect = screen.getByRole('button', { name: enUS.mail.connect });
  expect(connect).toBeDisabled();
  expect(
    screen.queryByRole('button', { name: enUS.actions.save }),
  ).not.toBeInTheDocument();
  // The only Cancel is the one beside Connect.
  expect(
    screen.getAllByRole('button', { name: enUS.actions.cancel }),
  ).toHaveLength(1);
  await user.type(screen.getByLabelText(/^Email address/), 'help@acme.test');
  expect(
    await screen.findByText(/Connects through Google Workspace/),
  ).toBeInTheDocument();
  // Only the domain is sent to be looked up, never the address.
  expect(asked).toEqual(['acme.test']);
  expect(screen.queryByLabelText(/^IMAP server/)).not.toBeInTheDocument();
  await user.type(screen.getByLabelText(/^Password/), 'code-123');
  connected = true;
  await user.click(connect);
  await waitFor(() =>
    expect(
      posted.find((p) => p.path === 'supportMailboxes/connect')?.json,
    ).toEqual({
      serviceUserId: 'service-1',
      server: { name: 'Google Workspace', ...workspace },
      address: 'help@acme.test',
      password: 'code-123',
    }),
  );
  // The service account is made on the way, named after the mailbox.
  expect(
    posted.find((p) => p.path === 'supportMailboxes/serviceUsers')?.json,
  ).toEqual({ name: 'help@acme.test', address: 'help@acme.test' });
  // The account just connected is chosen, and the rest of the form follows.
  await waitFor(() =>
    expect(screen.getByLabelText(`${enUS.mail.displayName}*`)).toBeVisible(),
  );
  expect(screen.getByText('help@acme.test')).toBeInTheDocument();
  expect(screen.getByRole('switch', { name: enUS.mail.enabled })).toBeChecked();
  await user.type(screen.getByLabelText(`${enUS.mail.displayName}*`), 'Atlas');
  expect(screen.getByRole('button', { name: enUS.actions.save })).toBeEnabled();
});

it('comes back from signing in at the provider and carries on with the account it connected', async () => {
  sessionStorage.setItem(
    'nocosupport:mail-authorizing',
    JSON.stringify({
      serviceUserId: 'service-9',
      address: 'help@contoso.test',
      provider: 'microsoft-365',
      at: Date.now(),
    }),
  );
  const asked: string[] = [];
  await renderSupport(<Pages />, {
    route: '/mailboxes/new?mailAuthorization=success',
    grants,
    api: (call) => {
      if (call.path.startsWith('supportMailboxes/accounts')) {
        asked.push(String(call.query?.serviceUserId ?? ''));
        return {
          data: {
            accounts: [
              {
                id: 'account-ms',
                address: 'help@contoso.test',
                provider: { type: 'microsoft', name: 'microsoft-365' },
              },
            ],
            identities: [
              {
                id: 'identity-ms',
                accountId: 'account-ms',
                address: 'help@contoso.test',
                canSend: true,
              },
            ],
            providers: [],
          },
        };
      }
      return answers(call);
    },
  });
  // The rest of the form, for the account the sign-in connected under the same service account.
  await waitFor(() =>
    expect(screen.getByLabelText(`${enUS.mail.displayName}*`)).toBeVisible(),
  );
  expect(screen.getByText('help@contoso.test')).toBeInTheDocument();
  expect(asked).toContain('service-9');
  expect(sessionStorage.getItem('nocosupport:mail-authorizing')).toBeNull();
});

it('says a sign-in at the provider did not finish, and keeps its service account for the next try', async () => {
  sessionStorage.setItem(
    'nocosupport:mail-authorizing',
    JSON.stringify({
      serviceUserId: 'service-9',
      address: 'help@contoso.test',
      provider: 'microsoft-365',
      at: Date.now(),
    }),
  );
  await renderSupport(<Pages />, {
    route: '/mailboxes/new?mailAuthorization=failure',
    grants,
    api: answers,
  });
  expect(
    await screen.findByText(enUS.mail.authorizeFailed),
  ).toBeInTheDocument();
  expect(screen.getByText(enUS.mail.connectHint)).toBeInTheDocument();
  expect(sessionStorage.getItem('nocosupport:mail-authorizing')).not.toBeNull();
  sessionStorage.clear();
});

it('keeps what was typed while connecting, and after a refused connection', async () => {
  const user = userEvent.setup();
  const posted: { path: string; json: unknown }[] = [];
  let refuse = true;
  await renderSupport(<Pages />, {
    route: '/mailboxes/new',
    grants,
    api: (call) => {
      if (call.method === 'POST')
        posted.push({ path: call.path, json: call.json });
      if (call.path === 'supportMailboxes/detect')
        return {
          data: { kind: 'server', name: 'Google Workspace', server: workspace },
        };
      if (
        call.path === 'supportMailboxes/serviceUsers' &&
        call.method === 'POST'
      )
        return { data: { id: 'service-1', name: 'help@acme.test' } };
      if (call.path === 'supportMailboxes/connect')
        return refuse
          ? apiError(400, 'MAIL_ACCOUNT_INVALID')
          : { data: { id: 'account-new' } };
      if (call.path.startsWith('supportMailboxes/accounts'))
        return { data: { accounts: [], identities: [], providers: [] } };
      return answers(call);
    },
  });
  await user.type(
    await screen.findByLabelText(/^Email address/),
    'help@acme.test',
  );
  await screen.findByText(/Connects through Google Workspace/);
  await user.type(screen.getByLabelText(/^Password/), 'wrong-code');
  // Unchanged servers keep the found service's name.
  await user.click(
    screen.getByRole('button', { name: enUS.mail.changeServer }),
  );
  await user.click(screen.getByRole('button', { name: enUS.mail.connect }));
  await screen.findByText(enUS.mail.reasons.MAIL_ACCOUNT_INVALID);
  expect(screen.getByLabelText(/^Email address/)).toHaveValue('help@acme.test');
  expect(screen.getByLabelText(/^Password/)).toHaveValue('wrong-code');
  expect(
    posted.find((p) => p.path === 'supportMailboxes/connect')?.json,
  ).toMatchObject({ server: { name: 'Google Workspace' } });
  refuse = false;
});

it('asks for the servers when none are found, and lets found ones be changed', async () => {
  const user = userEvent.setup();
  const posted: { path: string; json: unknown }[] = [];
  await openConnect(posted, {
    'acme.test': {
      kind: 'server',
      name: 'Google Workspace',
      server: workspace,
    },
  });
  await user.type(screen.getByLabelText(/^Email address/), 'help@acme.test');
  await user.click(
    await screen.findByRole('button', { name: enUS.mail.changeServer }),
  );
  expect(screen.getByLabelText(/^IMAP server/)).toHaveValue('imap.gmail.com');

  await user.clear(screen.getByLabelText(/^Email address/));
  await user.type(screen.getByLabelText(/^Email address/), 'help@corp.test');
  expect(await screen.findByText(enUS.mail.notDetected)).toBeInTheDocument();
  expect(screen.getByLabelText(/^IMAP server/)).toHaveValue('');
  await user.type(screen.getByLabelText(/^Password/), 'secret');
  await user.type(screen.getByLabelText(/^IMAP server/), 'mail.corp.test');
  await user.type(screen.getByLabelText(/^SMTP server/), 'mail.corp.test');
  await user.click(screen.getByRole('button', { name: enUS.mail.connect }));
  await waitFor(() =>
    expect(
      posted.find((p) => p.path === 'supportMailboxes/connect')?.json,
    ).toMatchObject({
      server: {
        name: 'corp.test',
        imapHost: 'mail.corp.test',
        smtpHost: 'mail.corp.test',
      },
      address: 'help@corp.test',
    }),
  );
});

it('says a Microsoft 365 mailbox needs OAuth set up, instead of trying a password', async () => {
  const user = userEvent.setup();
  await openConnect([], {
    'contoso.test': { kind: 'oauth', name: 'Microsoft 365', type: 'microsoft' },
  });
  await user.type(screen.getByLabelText(/^Email address/), 'help@contoso.test');
  expect(
    await screen.findByText(
      /cannot connect with a password, only by signing in/,
    ),
  ).toBeInTheDocument();
  expect(screen.queryByLabelText(/^Password/)).not.toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: enUS.mail.connect }),
  ).toBeDisabled();
});

it('edits the server a mailbox connects through over its form, without asking to discard the form', async () => {
  const user = userEvent.setup();
  const saved: unknown[] = [];
  await renderSupport(<Pages />, {
    route: '/mailboxes/box-1/edit',
    grants,
    api: (call) => {
      if (call.path === 'supportMailServers') return { data: [server] };
      if (
        call.path === 'supportMailServers/server-1' &&
        call.method === 'PUT'
      ) {
        saved.push(call.json);
        return { data: server };
      }
      if (call.path === 'supportMailboxes/accounts')
        return {
          data: {
            accounts: [
              {
                id: mailbox.accountId,
                address: mailbox.address,
                provider: { type: 'imap-smtp', name: server.key },
              },
            ],
            identities: [],
            providers: [],
          },
        };
      return answers(call);
    },
  });
  expect(await screen.findByText(enUS.mail.server)).toBeInTheDocument();
  await user.clear(screen.getByLabelText(`${enUS.mail.displayName}*`));
  await user.type(
    screen.getByLabelText(`${enUS.mail.displayName}*`),
    'Unsaved',
  );
  await user.click(screen.getByRole('button', { name: enUS.mail.editServer }));
  const port = await screen.findByLabelText(/^IMAP port/);
  expect(
    screen.queryByText(enUS.settings.discardTitle),
  ).not.toBeInTheDocument();
  await user.clear(port);
  await user.type(port, '143');
  await user.click(screen.getByRole('button', { name: enUS.actions.save }));
  await waitFor(() => expect(saved).toMatchObject([{ imapPort: 143 }]));
  await waitFor(() =>
    expect(screen.queryByLabelText(/^IMAP port/)).not.toBeInTheDocument(),
  );
  expect(
    screen.queryByText(enUS.settings.discardTitle),
  ).not.toBeInTheDocument();
  expect(screen.getByLabelText(`${enUS.mail.displayName}*`)).toHaveValue(
    'Unsaved',
  );
});
it('says an emptied server field under it in the interface language, and saves nothing', async () => {
  const user = userEvent.setup();
  const saved: unknown[] = [];
  await renderSupport(<Pages />, {
    route: '/mailboxes/box-1/edit',
    grants,
    api: (call) => {
      if (call.path === 'supportMailServers') return { data: [server] };
      if (
        call.path === 'supportMailServers/server-1' &&
        call.method === 'PUT'
      ) {
        saved.push(call.json);
        return { data: server };
      }
      if (call.path === 'supportMailboxes/accounts')
        return {
          data: {
            accounts: [
              {
                id: mailbox.accountId,
                address: mailbox.address,
                provider: { type: 'imap-smtp', name: server.key },
              },
            ],
            identities: [],
            providers: [],
          },
        };
      return answers(call);
    },
  });
  await user.click(
    await screen.findByRole('button', { name: enUS.mail.editServer }),
  );
  const host = await screen.findByLabelText(`${enUS.mail.imapHost}*`);
  // No browser check: the form says it, under the field, in the interface's words.
  expect(host).not.toHaveAttribute('required');
  expect(host).toHaveAttribute('aria-required', 'true');
  await user.clear(host);
  await user.click(screen.getByRole('button', { name: enUS.actions.save }));
  expect(await screen.findByText(enUS.formFeedback.required)).toBeVisible();
  expect(host).toHaveAttribute('aria-invalid', 'true');
  expect(host).toHaveFocus();
  expect(saved).toEqual([]);
  await user.type(host, 'imap.example.test');
  expect(screen.queryByText(enUS.formFeedback.required)).toBeNull();
});
it('opens what an automatic line sent on a tap as well as under the pointer', async () => {
  await renderSupport(
    <SentTextHover text='Received #42'>Acknowledgement sent</SentTextHover>,
    { route: '/', grants, api: answers },
  );
  const user = userEvent.setup();
  // A touch screen has no pointer to rest on the line: a tap opens it.
  await user.click(await screen.findByText('Acknowledgement sent'));
  expect(await screen.findByText('Received #42')).toBeInTheDocument();
  expect(screen.getByText(enUS.tickets.sentText)).toBeInTheDocument();
});
it("says a ticket's channel on a tap at its top, as under the pointer", async () => {
  await renderSupport(
    <TicketChannel source='email' place='help@acme.test' large />,
    { route: '/', grants, api: answers },
  );
  const user = userEvent.setup();
  const name = `${enUS.tickets.sourceHint.replace('{{name}}', enUS.tickets.source.email)} · help@acme.test`;
  await user.click(await screen.findByRole('img', { name }));
  // Still open after the press, as a tap ends.
  await waitFor(() =>
    expect(
      document.querySelector('[data-slot="tooltip-content"][data-open]'),
    ).toHaveTextContent(name),
  );
});

it('asks before a new mailbox’s address and password are thrown away', async () => {
  const user = userEvent.setup();
  await openConnect([], {});
  await user.type(screen.getByLabelText(/^Email address/), 'help@acme.test');
  await user.click(screen.getByRole('button', { name: enUS.actions.cancel }));
  const question = await screen.findByRole('alertdialog');
  await user.click(
    within(question).getByRole('button', { name: enUS.settings.cancel }),
  );
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(screen.getByLabelText(/^Email address/)).toHaveValue('help@acme.test');
});

it('goes to the provider’s sign-in page without the browser asking to stay', async () => {
  const user = userEvent.setup();
  await renderSupport(
    <RouteLeaveBoundary hidden={false}>
      <Pages />
    </RouteLeaveBoundary>,
    {
      route: '/mailboxes/new',
      grants,
      api: (call) => {
        if (call.path === 'supportMailboxes/detect')
          return {
            data: { kind: 'oauth', type: 'microsoft', name: 'Microsoft 365' },
          };
        if (call.path === 'supportMailboxes/serviceUsers')
          return { data: { id: 'service-1', name: 'help@contoso.test' } };
        if (call.path === 'supportMailboxes/authorize')
          return { data: { authorizationUrl: '#signed-in' } };
        if (call.path.startsWith('supportMailboxes/accounts'))
          return {
            data: {
              accounts: [],
              identities: [],
              providers: [
                {
                  type: 'microsoft',
                  name: 'microsoft-365',
                  title: 'Microsoft 365',
                  connection: 'oauth',
                },
              ],
            },
          };
        return answers(call);
      },
    },
  );
  const asks = () =>
    !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  await user.type(
    await screen.findByLabelText(/^Email address/),
    'help@contoso.test',
  );
  expect(asks()).toBe(true);
  const connect = screen.getByRole('button', { name: enUS.mail.connect });
  await waitFor(() => expect(connect).toBeEnabled());
  await user.click(connect);
  await waitFor(() => expect(window.location.hash).toBe('#signed-in'));
  expect(asks()).toBe(false);
});
