import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { ImReplyWindow } from '../../client/pages/support/im-channel/reply-window.js';
import { Composer } from '../../client/pages/support/tickets/detail/composer.js';
import { TemplateDialog } from '../../client/pages/support/whatsapp/template-dialog.js';
import type {
  TicketDetail,
  TicketSource,
} from '../../client/pages/support/tickets/types.js';
import { renderSupport } from '../helpers/support-client.js';

// A chat whose platform takes no reply now (a WhatsApp or WeChat window past, WeChat's five messages used): Reply is
// off with the platform's rule as its tooltip, and nothing is said above the box.

vi.mock('#components/rich-text-editor', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  RichTextEditor: (await import('../helpers/rich-text-stand-in.js'))
    .RichTextStandIn,
}));

afterEach(cleanup);

const words = enUS.tickets.composer;

/** The ticket page's foot: the window above the composer, telling it why Reply is off. */
function Foot({ ticket }: { readonly ticket: TicketDetail }) {
  const [shut, setShut] = useState<string | null>(null);
  return (
    <>
      <ImReplyWindow
        ticketId={ticket.id}
        source={ticket.source}
        revision={0}
        onShut={setShut}
      />
      <Composer
        ticket={ticket}
        pausedDefault={undefined}
        closedStatus={undefined}
        onPosted={() => undefined}
        onStale={() => undefined}
        onForbidden={() => undefined}
        onNotFound={() => undefined}
        replyShut={shut}
        // As the ticket page has it: on WhatsApp past its window, the template in Reply's place.
        replyInstead={
          ticket.source === 'whatsapp' && shut ? (
            <TemplateDialog
              ticketId={ticket.id}
              hint={shut}
              onSent={() => undefined}
            />
          ) : undefined
        }
      />
    </>
  );
}

async function render(source: TicketSource, thread: Record<string, unknown>) {
  const ticket = {
    id: 't-1',
    number: 18,
    status: 'pending',
    source,
    available: [],
    portalVisible: false,
  } as unknown as TicketDetail;
  const api = vi.fn((call: ApiCall) =>
    call.method === 'GET' && call.path === 'tickets/t-1/imThread'
      ? {
          data: {
            group: { name: 'Nick' },
            replyWindowUntil: '2026-11-07T10:00:00.000Z',
            deliveries: [],
            ...thread,
          },
        }
      : { data: {} },
  );
  await renderSupport(<Foot ticket={ticket} />, {
    api,
    grants: { 'composite:support.tickets': ['view', 'handle'] },
    route: '/tickets/all/t-1',
  });
}

const replyTab = () => screen.findByRole('tab', { name: words.modes.reply });

async function tooltipOf(tab: HTMLElement): Promise<void> {
  await userEvent.hover(tab.parentElement as HTMLElement);
}

it('turns Reply off past WeChat’s 48 hours, saying it is WeChat’s rule', async () => {
  await render('wechat', {
    replyWindowOpen: false,
    replyWindowHours: 48,
    replyMessagesLeft: null,
  });
  await waitFor(async () =>
    expect((await replyTab()).hasAttribute('disabled')).toBe(true),
  );
  await tooltipOf(await replyTab());
  expect(
    await screen.findByText(
      words.windowClosed.wechat.replace('{{hours}}', '48'),
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/Past the 48-hour window/)).toBeNull();
  // A note still goes.
  expect(
    (await screen.findByRole('tab', { name: words.modes.note })).hasAttribute(
      'disabled',
    ),
  ).toBe(false);
});

it('turns Reply off once WeChat’s five messages are used', async () => {
  await render('wechat', {
    replyWindowOpen: true,
    replyWindowHours: 48,
    replyMessagesLeft: 0,
  });
  await waitFor(async () =>
    expect((await replyTab()).hasAttribute('disabled')).toBe(true),
  );
  await tooltipOf(await replyTab());
  expect(await screen.findByText(words.messagesUsed)).toBeTruthy();
});

it('leaves Reply on while the window is open, saying until when', async () => {
  await render('wechat', {
    replyWindowOpen: true,
    replyWindowHours: 48,
    replyMessagesLeft: 3,
  });
  expect(
    await screen.findByText(/3 more messages can reach them/),
  ).toBeTruthy();
  expect((await replyTab()).hasAttribute('disabled')).toBe(false);
});

it('puts Send a template in Reply’s place past WhatsApp’s 24 hours, saying why on hover', async () => {
  await render('whatsapp', { replyWindowOpen: false, replyWindowHours: 24 });
  const template = await screen.findByRole('button', {
    name: 'Send a template',
  });
  expect(
    screen.queryByRole('tab', { name: words.modes.reply }),
  ).not.toBeInTheDocument();
  // In the row with Internal note, not above it.
  expect(template.closest('[role="tablist"]')).not.toBeNull();
  await userEvent.hover(template);
  expect(
    await screen.findByText(
      words.windowClosed.whatsapp.replace('{{hours}}', '24'),
    ),
  ).toBeTruthy();
});
