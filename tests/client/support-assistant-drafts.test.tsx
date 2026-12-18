import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import NewTaskPage from '../../client/pages/support/tasks/new.js';
import { AssistantConversation } from '../../client/pages/support/tickets/detail/ticket-assistant.js';
import { type Grants, renderSupport } from '../helpers/support-client.js';

// What the assistant drafted opens the ticket's own New task, filled in and marked as drafted; only its Create writes.

afterEach(cleanup);

const fromTicket = { id: 't-1', number: 63, title: 'Exports time out' };
const createTasks: Grants = {
  'page:support.tasks': ['access'],
  'composite:support.tasks': ['view', 'create'],
  'composite:support.tickets': ['view', 'handle'],
};

const message = (drafts: unknown[]) => ({
  id: 'm-2',
  executionId: 'e-1',
  role: 'assistant',
  text: 'Drafted. Open it, check it and choose Create.',
  tools: [{ name: 'support_draft_task', done: true }],
  failed: false,
  drafts,
});
const taskDraft = {
  kind: 'task',
  platform: null,
  title: 'Large CSV exports time out after 60 s',
  description: 'About 400k rows stop with E504.',
};
const issueDraft = {
  kind: 'issue',
  platform: 'github',
  title: 'CSV export times out for large tables',
  description:
    'Exports of about 400k rows stop with E504.\n\nSupport ticket: #63',
};

function apiFor(drafts: unknown[]) {
  return vi.fn((call: ApiCall) => {
    if (call.path === 'tickets/t-1/assistant')
      return {
        data: { enabled: true, running: false, messages: [message(drafts)] },
      };
    if (call.path === 'taskExternalPlatforms')
      return { data: [{ platform: 'github' }] };
    return { data: [] };
  });
}

function render(
  api: ReturnType<typeof apiFor>,
  grants: Grants = createTasks,
  canHandle = true,
) {
  return renderSupport(
    <Routes>
      <Route
        path='/ticket'
        element={
          <>
            <AssistantConversation
              ticketId='t-1'
              canHandle={canHandle}
              onChanged={() => undefined}
            />
            <Outlet context={{ reload: () => undefined, fromTicket }} />
          </>
        }
      >
        <Route path='new-task' element={<NewTaskPage />} />
      </Route>
    </Routes>,
    { route: '/ticket', grants, api },
  );
}

const writes = (api: ReturnType<typeof apiFor>) =>
  api.mock.calls.filter(([call]) => call.method !== 'GET');

it('opens a drafted task in New task with its words, says the assistant wrote them, and creates nothing', async () => {
  const api = apiFor([taskDraft]);
  await render(api);
  expect(await screen.findByText(taskDraft.title)).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole('button', {
      name: enUS.ticketAgent.taskDraft.open.replace(
        '{{dialog}}',
        enUS.tasks.form.newTitle,
      ),
    }),
  );
  const dialog = await screen.findByRole('dialog', {
    name: enUS.tasks.form.newTitle,
  });
  expect(screen.getByTestId('location').textContent).toBe('/ticket/new-task');
  expect(
    within(dialog).getByRole('textbox', { name: enUS.tasks.fields.title }),
  ).toHaveValue(taskDraft.title);
  // The description's editor loads when the dialog opens.
  expect(
    await within(dialog).findByRole('textbox', {
      name: enUS.tasks.fields.description,
    }),
  ).toHaveTextContent(taskDraft.description);
  expect(within(dialog).getByText(enUS.tasks.form.drafted)).toBeInTheDocument();
  // Linked to this ticket, as New task from the card is.
  expect(within(dialog).getByText(/#63/u)).toBeInTheDocument();
  expect(writes(api)).toEqual([]);
});

it('opens a drafted GitHub issue in New GitHub issue, its repository left to choose', async () => {
  const api = apiFor([issueDraft]);
  await render(api);
  await userEvent.click(
    await screen.findByRole('button', {
      name: enUS.ticketAgent.taskDraft.open.replace(
        '{{dialog}}',
        enUS.tasks.form.openTitle,
      ),
    }),
  );
  const dialog = await screen.findByRole('dialog', {
    name: enUS.tasks.form.openTitle,
  });
  expect(
    within(dialog).getByRole('textbox', { name: enUS.tasks.fields.title }),
  ).toHaveValue(issueDraft.title);
  // The description's editor loads when the dialog opens.
  expect(
    await within(dialog).findByRole('textbox', {
      name: enUS.tasks.fields.description,
    }),
  ).toHaveTextContent('Support ticket: #63');
  // No repository is chosen for the person: they pick it each time.
  expect(
    within(dialog).getByRole('combobox', {
      name: enUS.tasks.external.createLabel,
    }),
  ).toHaveValue('');
  expect(within(dialog).getByText(enUS.tasks.form.drafted)).toBeInTheDocument();
  expect(writes(api)).toEqual([]);
});

it('offers no way to a draft to whoever may not create tasks or handle the ticket, nor to an issue on a platform not connected', async () => {
  const withoutCreate = apiFor([taskDraft]);
  await render(withoutCreate, {
    'composite:support.tickets': ['view', 'handle'],
  });
  expect(await screen.findByText(message([]).text)).toBeInTheDocument();
  expect(screen.queryByText(taskDraft.title)).not.toBeInTheDocument();
  cleanup();

  await render(apiFor([taskDraft]), createTasks, false);
  expect(await screen.findByText(message([]).text)).toBeInTheDocument();
  expect(screen.queryByText(taskDraft.title)).not.toBeInTheDocument();
  cleanup();

  await render(apiFor([{ ...issueDraft, platform: 'linear' }]));
  expect(await screen.findByText(message([]).text)).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.queryByText(issueDraft.title)).not.toBeInTheDocument(),
  );
});
