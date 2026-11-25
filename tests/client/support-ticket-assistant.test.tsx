import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import {
  AssistantConversation,
  type FollowUpTarget,
} from '../../client/pages/support/tickets/detail/ticket-assistant.js';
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

const open = async (
  api: ReturnType<typeof apiFor>,
  onChanged = vi.fn(),
  followUp: FollowUpTarget | null = null,
  onFollowUpDone = vi.fn(),
) => {
  renderSupport(
    <AssistantConversation
      ticketId='t-1'
      onChanged={onChanged}
      followUp={followUp}
      onFollowUpDone={onFollowUpDone}
    />,
    { api, grants: {} },
  );
  return userEvent.setup();
};

const sent = (api: ReturnType<typeof apiFor>) =>
  api.mock.calls.find(([call]) =>
    call.path.endsWith('/assistant/messages'),
  )?.[0].json;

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

it('investigates the ticket from a button of its own, asked with the investigation method and answered here', async () => {
  const api = apiFor({});
  const user = await open(api);
  await user.click(
    await screen.findByRole('button', { name: copy.investigateTicket }),
  );
  await waitFor(() =>
    expect(sent(api)).toEqual({
      text: copy.skills['ticket-investigation'].ask,
      skill: 'ticket-investigation',
    }),
  );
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

it('offers the methods on `/`, and asks with the one chosen for that question only', async () => {
  const api = apiFor({});
  const user = await open(api);
  const box = await screen.findByRole('textbox', {
    name: copy.assistantPlaceholder,
  });
  await user.type(box, '/ticket-b');
  const methods = screen.getByRole('list', { name: copy.skillsTitle });
  expect(methods.textContent).toContain('/ticket-brief');
  expect(methods.textContent).not.toContain('/reply-draft');
  expect(methods.textContent).not.toContain('/ticket-investigation');
  await user.click(screen.getByText('/ticket-brief'));
  expect(screen.getByText('/ticket-brief')).toBeTruthy();
  await user.type(box, 'What now?{Enter}');
  await waitFor(() =>
    expect(sent(api)).toEqual({ text: 'What now?', skill: 'ticket-brief' }),
  );
});

it('reads a method typed in full in front of the question, and asks it alone in its own words', async () => {
  const api = apiFor({});
  const user = await open(api);
  await user.type(
    await screen.findByRole('textbox', { name: copy.assistantPlaceholder }),
    '/ticket-investigation please{Enter}',
  );
  await waitFor(() =>
    expect(sent(api)).toEqual({
      text: 'please',
      skill: 'ticket-investigation',
    }),
  );
});

it('asks about the output it follows up on, and lets that go once asked', async () => {
  const api = apiFor({});
  const done = vi.fn();
  const user = await open(
    api,
    vi.fn(),
    { runId: 'run-1', label: 'Investigation' },
    done,
  );
  expect(
    await screen.findByText(
      copy.followingUp.replace('{{name}}', 'Investigation'),
    ),
  ).toBeTruthy();
  await user.type(
    await screen.findByRole('textbox', { name: copy.assistantPlaceholder }),
    'Why?{Enter}',
  );
  await waitFor(() =>
    expect(sent(api)).toEqual({ text: 'Why?', runId: 'run-1' }),
  );
  await waitFor(() => expect(done).toHaveBeenCalled());
});

const question = {
  id: 'm-1',
  role: 'user',
  text: 'What happened?',
  tools: [],
  failed: false,
};
const steps = [
  { name: 'support_get_ticket', done: true },
  { name: 'support_search_knowledge', done: false },
];

it('lists the steps of the answer it is giving, as they come, and only of that one', async () => {
  await open(
    apiFor({
      running: true,
      messages: [
        {
          id: 'm-0',
          role: 'assistant',
          executionId: 'e-0',
          text: 'An earlier answer.',
          tools: [{ name: 'support_company_tickets', done: true }],
          failed: false,
        },
        question,
        {
          id: 'm-2',
          role: 'assistant',
          executionId: 'e-1',
          text: '',
          tools: steps,
          failed: false,
        },
      ],
    }),
  );
  expect(await screen.findByText(copy.tools.support_get_ticket)).toBeTruthy();
  expect(screen.getByText(copy.tools.support_search_knowledge)).toBeTruthy();
  // An answer given before this one keeps its steps in its process.
  expect(screen.queryByText(copy.tools.support_company_tickets)).toBeNull();
});

it('leaves the steps of a finished answer, and of earlier ones, to its process', async () => {
  await open(
    apiFor({
      messages: [
        question,
        {
          id: 'm-2',
          role: 'assistant',
          executionId: 'e-1',
          text: 'The certificate expired.',
          tools: steps.map((step) => ({ ...step, done: true })),
          failed: false,
        },
      ],
    }),
  );
  expect(await screen.findByText('The certificate expired.')).toBeTruthy();
  expect(
    screen.getByRole('link', { name: enUS.agentSource.view }),
  ).toBeTruthy();
  expect(screen.queryByText(copy.tools.support_get_ticket)).toBeNull();
  expect(screen.queryByText(copy.tools.support_search_knowledge)).toBeNull();
});

it('keeps the steps of a finished answer that has no process to open', async () => {
  await open(
    apiFor({
      messages: [
        question,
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
  expect(screen.getByText(copy.tools.support_get_ticket)).toBeTruthy();
  expect(
    screen.queryByRole('link', { name: enUS.agentSource.view }),
  ).toBeNull();
});

it('treats the steps of an answer cut short as those of a finished one, and says it was cut short', async () => {
  await open(
    apiFor({
      messages: [
        question,
        {
          id: 'm-2',
          role: 'assistant',
          executionId: 'e-1',
          text: '',
          tools: steps,
          failed: true,
        },
        {
          id: 'm-3',
          role: 'assistant',
          text: '',
          tools: [{ name: 'support_company_tickets', done: false }],
          failed: true,
        },
      ],
    }),
  );
  expect((await screen.findAllByRole('alert')).length).toBe(2);
  expect(screen.queryByText(copy.tools.support_get_ticket)).toBeNull();
  expect(
    screen.getByRole('link', { name: enUS.agentSource.view }),
  ).toBeTruthy();
  // Without a process, what it had done before it stopped stays in sight.
  expect(screen.getByText(copy.tools.support_company_tickets)).toBeTruthy();
});
