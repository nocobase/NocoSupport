import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { TicketAssistant } from '../../client/pages/support/tickets/detail/ticket-assistant.js';
import { renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.ticketAgent;

function apiFor(view: Record<string, unknown>) {
  return vi.fn((call: ApiCall) => {
    if (call.path.endsWith('/assistant'))
      return {
        data: { enabled: true, running: false, messages: [], ...view },
      };
    return { data: view };
  });
}

const open = async (api: ReturnType<typeof apiFor>, onChanged = vi.fn()) => {
  renderSupport(<TicketAssistant ticketId='t-1' onChanged={onChanged} />, {
    api,
    grants: {},
  });
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.ask }));
  return user;
};

it('shows what was said and which tools were used, not what they read', async () => {
  await open(
    apiFor({
      messages: [
        {
          id: 'm-1',
          role: 'user',
          text: 'What happened?',
          tools: [],
          failed: false,
        },
        {
          id: 'm-2',
          role: 'assistant',
          text: 'The certificate expired.',
          tools: [{ name: 'support_get_ticket', done: true }],
          failed: false,
        },
      ],
    }),
  );
  expect(await screen.findByText('The certificate expired.')).toBeTruthy();
  expect(screen.getByText('What happened?')).toBeTruthy();
  expect(screen.getByText(copy.tools.support_get_ticket)).toBeTruthy();
  expect(screen.getByText(copy.assistantHint)).toBeTruthy();
});

it('offers ways to begin before anything is asked, asking the one chosen', async () => {
  const api = apiFor({});
  const user = await open(api);
  await user.click(
    await screen.findByRole('button', { name: copy.suggested.history }),
  );
  await waitFor(() => {
    const sent = api.mock.calls.find(([call]) =>
      call.path.endsWith('/assistant/messages'),
    );
    expect(sent?.[0].json).toEqual({ text: copy.suggested.history });
  });
});

it('sends what is typed, and clears it', async () => {
  const api = apiFor({});
  const user = await open(api);
  const box = await screen.findByRole('textbox', {
    name: copy.assistantPlaceholder,
  });
  await user.type(box, 'Summarize it{Enter}');
  await waitFor(() => {
    const sent = api.mock.calls.find(([call]) =>
      call.path.endsWith('/assistant/messages'),
    );
    expect(sent?.[0].json).toEqual({ text: 'Summarize it' });
  });
  await waitFor(() => expect((box as HTMLTextAreaElement).value).toBe(''));
});

it('can be stopped while it works, and takes no new question meanwhile', async () => {
  const api = apiFor({ running: true });
  const user = await open(api);
  await user.click(
    await screen.findByRole('button', { name: copy.assistantStop }),
  );
  await waitFor(() =>
    expect(
      api.mock.calls.some(([call]) => call.path.endsWith('/assistant/stop')),
    ).toBe(true),
  );
  expect(
    screen
      .getByRole('button', { name: copy.assistantSend })
      .hasAttribute('disabled'),
  ).toBe(true);
});

it('says so when an answer was cut short, which may have left something behind', async () => {
  await open(
    apiFor({
      messages: [
        { id: 'm-1', role: 'assistant', text: '', tools: [], failed: true },
      ],
    }),
  );
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByText(copy.assistantInterrupted)).toBeTruthy();
});
