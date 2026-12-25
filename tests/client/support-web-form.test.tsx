import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import FormRequestDetailPage from '../../client/pages/support/form-requests/detail.js';
import FormRequestsPage from '../../client/pages/support/form-requests/index.js';
import WebFormPage from '../../client/pages/support/web-form/index.js';
import SupportRequestPage from '../../client/pages/support-request/index.js';
import { RouteLeaveBoundary } from '../../client/routing/route-leave-boundary.js';
import {
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';
import { expectFailureAbove } from '../helpers/form-failure.js';

afterEach(cleanup);

const manager: Grants = { 'resource:support.webForm': ['read', 'update'] };
const decider: Grants = {
  'resource:support.formRequests': ['read', 'convert', 'ignore'],
};
const reader: Grants = { 'resource:support.formRequests': ['read'] };

async function publicPage(open: boolean, respond?: (call: ApiCall) => unknown) {
  const api = vi.fn((call: ApiCall) => {
    const answer = respond?.(call);
    if (answer !== undefined) return answer;
    if (call.method === 'GET' && call.path === 'publicForm')
      return { data: { open } };
    return new Response(null, { status: 404 });
  });
  await renderSupport(<SupportRequestPage />, {
    api,
    grants: {},
    route: '/support-request',
  });
  return api;
}

const sentBody = (api: ReturnType<typeof vi.fn>) =>
  api.mock.calls.find(([call]) => (call as ApiCall).method === 'POST')?.[0]
    .json;

it('says so when the form is closed', async () => {
  await publicPage(false);
  expect(await screen.findByText('This form is not open')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
});

it('shows its logo at its own address, and none inside another site’s page', async () => {
  await publicPage(true);
  await screen.findByRole('button', { name: 'Send' });
  // One image per color scheme.
  expect(screen.getAllByRole('img', { name: enUS.app.title })).toHaveLength(2);
  cleanup();

  // In a frame: another site's page is above it.
  const top = Object.getOwnPropertyDescriptor(window, 'top');
  Object.defineProperty(window, 'top', { configurable: true, value: {} });
  try {
    await publicPage(true);
    await screen.findByRole('button', { name: 'Send' });
    expect(screen.queryAllByRole('img', { name: enUS.app.title })).toEqual([]);
  } finally {
    if (top) Object.defineProperty(window, 'top', top);
  }
});

it('asks for what it needs, sends it, and says where the answer will go', async () => {
  const user = userEvent.setup();
  const api = await publicPage(true, (call) =>
    call.method === 'POST' ? { data: { received: true } } : undefined,
  );
  await user.click(await screen.findByRole('button', { name: 'Send' }));
  expect(await screen.findAllByText('Fill this in')).toHaveLength(5);
  expect(sentBody(api)).toBeUndefined();

  await user.type(screen.getByLabelText(/Your name/), 'Sam');
  await user.type(screen.getByLabelText(/^Email/), 'sam');
  await user.type(screen.getByLabelText(/^Company/), 'Acme');
  await user.type(screen.getByLabelText(/Subject/), 'Printer');
  await user.type(screen.getByLabelText(/How can we help/), 'It jams');
  // Within its limit what is asked shows no counter: one shows only past it.
  expect(screen.queryByText(/ \/ 6000$/u)).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByText('Enter a valid email address')).toBeTruthy();
  expect(sentBody(api)).toBeUndefined();

  await user.type(screen.getByLabelText(/^Email/), '@acme.test');
  await user.click(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByText('Thanks, we have your request')).toBeTruthy();
  expect(screen.getByText(/sam@acme\.test/)).toBeTruthy();
  // The field people never see left out.
  expect(sentBody(api)).toEqual({
    name: 'Sam',
    email: 'sam@acme.test',
    company: 'Acme',
    title: 'Printer',
    description: 'It jams',
  });
});

it('keeps what was written when too much has come in', async () => {
  const user = userEvent.setup();
  await publicPage(true, (call) =>
    call.method === 'POST' ? apiError(429, 'FORM_RATE_LIMITED') : undefined,
  );
  await user.type(await screen.findByLabelText(/Your name/), 'Sam');
  await user.type(screen.getByLabelText(/^Email/), 'sam@acme.test');
  await user.type(screen.getByLabelText(/^Company/), 'Acme');
  await user.type(screen.getByLabelText(/Subject/), 'Printer');
  await user.type(screen.getByLabelText(/How can we help/), 'It jams');
  await user.click(screen.getByRole('button', { name: 'Send' }));
  expectFailureAbove(
    await screen.findByText(/Too many requests/),
    screen.getByLabelText(/Your name/),
  );
  expect(
    (screen.getByLabelText(/How can we help/) as HTMLTextAreaElement).value,
  ).toBe('It jams');
});

async function settings(
  values: { enabled: boolean; mailboxId: string | null },
  mailboxes: unknown[],
  respond?: (call: ApiCall) => unknown,
) {
  const api = vi.fn((call: ApiCall) => {
    const answer = respond?.(call);
    if (answer !== undefined) return answer;
    if (call.method === 'GET' && call.path === 'supportSettings/webForm')
      return { data: { key: 'webForm', version: 2, values } };
    if (call.method === 'GET' && call.path === 'supportWebForm/mailboxes')
      return { data: mailboxes };
    return new Response(null, { status: 404 });
  });
  await renderSupport(<WebFormPage />, {
    api,
    grants: manager,
    route: '/settings/web-form',
  });
  return api;
}

it('will not open the form without a mailbox, and sends the version it read', async () => {
  const user = userEvent.setup();
  const api = await settings(
    { enabled: false, mailboxId: null },
    [{ id: 'm1', address: 'help@acme.test', displayName: 'Help' }],
    (call) =>
      call.method === 'PUT'
        ? {
            data: {
              key: 'webForm',
              version: 3,
              values: { enabled: true, mailboxId: 'm1' },
            },
          }
        : undefined,
  );
  await user.click(
    await screen.findByRole('switch', { name: enUS.webForm.enabled }),
  );
  // The form card's own Save, the first of the page's two.
  await user.click(screen.getAllByRole('button', { name: 'Save' })[0]!);
  expect(
    await screen.findByText('Choose a mailbox before opening the form'),
  ).toBeTruthy();

  await user.click(
    screen.getByRole('combobox', { name: enUS.webForm.mailbox }),
  );
  await user.click(
    await screen.findByRole('option', { name: 'Help <help@acme.test>' }),
  );
  // The choice reads as the mailbox, not as its ID.
  expect(
    await within(
      screen.getByRole('combobox', { name: enUS.webForm.mailbox }),
    ).findByText('Help <help@acme.test>'),
  ).toBeTruthy();
  await user.click(screen.getAllByRole('button', { name: 'Save' })[0]!);
  await waitFor(() =>
    expect(
      api.mock.calls.some(([call]) => (call as ApiCall).method === 'PUT'),
    ).toBe(true),
  );
  expect(
    api.mock.calls.find(([call]) => (call as ApiCall).method === 'PUT')?.[0]
      .json,
  ).toEqual({
    version: 2,
    values: {
      enabled: true,
      mailboxId: 'm1',
      // Never written yet: on, with the texts as shipped, which the server answers.
      acknowledge: true,
      acks: {},
    },
  });
});

it('gives the embed code for the form’s address, shown as it is', async () => {
  await settings({ enabled: false, mailboxId: null }, []);
  expect(
    (await screen.findByLabelText(enUS.webForm.embed)).textContent,
  ).toMatch(
    /^<iframe src="http:\/\/[^"]+\/support-request" title="Contact support" /,
  );
});

it('puts the form and its acknowledgement in two tabs, the tab kept in the address', async () => {
  const user = userEvent.setup();
  await settings({ enabled: false, mailboxId: null }, []);
  const ack = await screen.findByRole('tab', {
    name: enUS.webForm.acknowledge,
  });
  expect(
    screen.getByRole('tab', { name: enUS.webForm.formCard }),
  ).toHaveAttribute('aria-selected', 'true');
  await user.click(ack);
  expect(ack).toHaveAttribute('aria-selected', 'true');
  expect(
    screen.getByRole('switch', { name: enUS.webForm.sendAck }),
  ).toBeVisible();
});

it('says what to do when there is no mailbox yet', async () => {
  await settings({ enabled: false, mailboxId: null }, []);
  expect(
    await screen.findByText(/There is no enabled mailbox yet/),
  ).toBeTruthy();
  // The words link to where a mailbox is added.
  expect(
    screen
      .getByRole('link', { name: 'Connections › Email' })
      .getAttribute('href'),
  ).toMatch(/\/settings\/support-mailboxes$/);
});

const summary = {
  id: 'r1',
  name: 'Sam Asker',
  email: 'sam@acme.test',
  company: 'Acme',
  title: 'The printer is down',
  createdAt: '2026-11-06T10:00:00.000Z',
  state: 'pending',
  decidedAt: null,
  decidedBy: null,
  ticket: null,
};
const detail = {
  ...summary,
  description: 'It says paper jam.',
  state: 'pending',
  ticketId: null,
  match: null,
};

function Pages() {
  return (
    <Routes>
      <Route path='/form-requests' element={<FormRequestsPage />}>
        <Route path=':id' element={<FormRequestDetailPage />} />
      </Route>
    </Routes>
  );
}

async function queue(
  grants: Grants,
  item: unknown,
  respond?: (call: ApiCall) => unknown,
) {
  const api = vi.fn((call: ApiCall) => {
    const answer = respond?.(call);
    if (answer !== undefined) return answer;
    if (call.method === 'GET' && call.path.startsWith('formRequests?'))
      return { data: [summary], meta: { total: 1 } };
    if (call.method === 'GET' && call.path === 'formRequests/r1')
      return { data: item };
    return new Response(null, { status: 404 });
  });
  await renderSupport(<Pages />, {
    api,
    grants,
    route: '/form-requests/r1',
  });
  return api;
}

const posted = (api: ReturnType<typeof vi.fn>, path: string) =>
  api.mock.calls.find(
    ([call]) =>
      (call as ApiCall).method === 'POST' && (call as ApiCall).path === path,
  )?.[0].json;

it('keeps the form sender and the new contact name when switching contact modes', async () => {
  const user = userEvent.setup();
  await queue(decider, detail);
  const name = await screen.findByLabelText(
    new RegExp(enUS.formRequests.contactName),
  );
  expect(name).toHaveAttribute('maxlength', '64');
  await user.clear(name);
  await user.type(name, 'Casey');
  await user.click(screen.getByText(enUS.mail.existingContact));
  expect(name).not.toBeInTheDocument();
  await user.click(screen.getByText(enUS.mail.newContact));
  expect(screen.getByDisplayValue('Casey')).toBeVisible();
  expect(screen.getByDisplayValue(detail.email)).toBeDisabled();
});

it('offers the matching contact but says it is unproved, and sends that contact', async () => {
  const user = userEvent.setup();
  const api = await queue(
    decider,
    {
      ...detail,
      match: {
        contact: { id: 'c1', name: 'Sam' },
        company: { id: 'co1', name: 'Acme Inc' },
      },
    },
    (call) =>
      call.method === 'POST'
        ? { data: { id: 'r1', ticketId: 't1' } }
        : undefined,
  );
  expect(await screen.findByText(/It has not been proved/)).toBeTruthy();
  await user.click(
    await screen.findByRole('button', { name: 'Create ticket' }),
  );
  await waitFor(() =>
    expect(posted(api, 'formRequests/r1/convert')).toEqual({
      contactId: 'c1',
    }),
  );
});

it('says why a contact with another address cannot be used', async () => {
  const user = userEvent.setup();
  await queue(
    decider,
    {
      ...detail,
      match: {
        contact: { id: 'c1', name: 'Sam' },
        company: { id: 'co1', name: 'Acme Inc' },
      },
    },
    (call) =>
      call.method === 'POST'
        ? apiError(400, 'MAIL_CONTACT_INVALID')
        : undefined,
  );
  await user.click(
    await screen.findByRole('button', { name: 'Create ticket' }),
  );
  expect(
    await screen.findByText(/replies would not reach the person who asked/),
  ).toBeTruthy();
});

it('keeps a new contact ready to retry when the mailbox is unavailable', async () => {
  const user = userEvent.setup();
  const api = await queue(
    decider,
    {
      ...detail,
      match: {
        contact: { id: 'c1', name: 'Sam' },
        company: { id: 'co1', name: 'Acme' },
      },
    },
    (call) =>
      call.method === 'POST' ? apiError(400, 'MAILBOX_DISABLED') : undefined,
  );
  await user.click(await screen.findByText(enUS.mail.newContact));
  const name = screen.getByLabelText(new RegExp(enUS.formRequests.contactName));
  await user.clear(name);
  await user.type(name, 'Casey');
  const convert = screen.getByRole('button', { name: 'Create ticket' });
  await user.click(convert);
  expectFailureAbove(
    await screen.findByText(enUS.formRequests.mailboxUnavailable),
    name,
  );
  expect(posted(api, 'formRequests/r1/convert')).toEqual({
    companyId: 'co1',
    name: 'Casey',
  });
  expect(name).toHaveValue('Casey');
  expect(convert).toBeEnabled();
});

it('sets a request aside only after asking', async () => {
  const user = userEvent.setup();
  const api = await queue(decider, detail, (call) =>
    call.method === 'POST' ? { data: { id: 'r1' } } : undefined,
  );
  await user.click(await screen.findByRole('button', { name: 'Set aside' }));
  expect(posted(api, 'formRequests/r1/ignore')).toBeUndefined();
  const dialog = await screen.findByRole('alertdialog');
  await user.click(within(dialog).getByRole('button', { name: 'Set aside' }));
  await waitFor(() =>
    expect(posted(api, 'formRequests/r1/ignore')).toEqual({}),
  );
});

it('takes back a request set aside, handling it again', async () => {
  const user = userEvent.setup();
  const api = await queue(
    decider,
    {
      ...detail,
      state: 'ignored',
      decidedAt: '2026-11-06T11:00:00.000Z',
      decidedBy: { id: 'u1', name: 'Alex Agent' },
    },
    (call) =>
      call.method === 'POST'
        ? { data: { id: 'r1', state: 'pending', ticketId: null } }
        : undefined,
  );
  expect(screen.queryByRole('button', { name: 'Create ticket' })).toBeNull();
  await user.click(
    await screen.findByRole('button', { name: enUS.formRequests.restore }),
  );
  await waitFor(() =>
    expect(posted(api, 'formRequests/r1/restore')).toEqual({}),
  );
  expect(await screen.findByText(enUS.formRequests.restored)).toBeTruthy();
});

it('says how a decided request went, with its ticket, and offers nothing to decide', async () => {
  await queue(decider, {
    ...detail,
    state: 'converted',
    ticketId: 't1',
    decidedAt: '2026-11-06T11:00:00.000Z',
    decidedBy: { id: 'u1', name: 'Alex Agent' },
    ticket: { id: 't1', number: 42, title: 'The printer is down' },
  });
  expect(
    await screen.findByText(/Made a ticket on .* · Alex Agent/),
  ).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: '#42 The printer is down' })
      .getAttribute('href'),
  ).toMatch(/\/tickets\/everything\/t1$/);
  expect(screen.queryByRole('button', { name: 'Create ticket' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Set aside' })).toBeNull();
});

it('says a request from a known contact became a ticket by itself', async () => {
  await queue(decider, {
    ...detail,
    state: 'converted',
    ticketId: 't1',
    decidedAt: '2026-11-06T11:00:00.000Z',
    decidedBy: null,
    ticket: { id: 't1', number: 42, title: 'The printer is down' },
  });
  expect(
    await screen.findByText(/Made a ticket on .* · Made by itself/),
  ).toBeTruthy();
});

it('shows someone who may only read no way to decide', async () => {
  await queue(reader, detail);
  expect(await screen.findByText('It says paper jam.')).toBeTruthy();
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Create ticket' })).toBeNull(),
  );
  expect(screen.queryByRole('button', { name: 'Set aside' })).toBeNull();
});

it('opens the form’s address in a new tab', async () => {
  await settings({ enabled: true, mailboxId: 'm1' }, [
    { id: 'm1', address: 'help@acme.test', displayName: 'Help' },
  ]);
  // A link drawn as a button, which is how it is announced.
  const open = await screen.findByRole('button', { name: enUS.webForm.open });
  expect(open.getAttribute('href')).toMatch(/\/support-request$/u);
  expect(open.getAttribute('target')).toBe('_blank');
  expect(open.getAttribute('rel')).toBe('noreferrer');
});

it('locks simultaneous sends and waits for explicit recovery after a lost response', async () => {
  let writes = 0;
  await publicPage(true, (call) =>
    call.method === 'POST'
      ? ++writes === 1
        ? apiError(500)
        : { data: { received: true } }
      : undefined,
  );
  const send = await screen.findByRole('button', { name: 'Send' });
  for (const [label, value] of [
    [/Your name/, 'Sam'],
    [/^Email/, 'sam@acme.test'],
    [/^Company/, 'Acme'],
    [/Subject/, 'Printer'],
    [/How can we help/, 'It jams'],
  ] as const)
    await userEvent.type(screen.getByLabelText(label), value);
  const form = send.closest('form')!;
  form.requestSubmit();
  form.requestSubmit();
  const discard = await screen.findByText(enUS.support.unknownOutcome.discard);
  expect(send).toBeDisabled();
  expect(writes).toBe(1);
  await userEvent.click(discard);
  await userEvent.click(send);
  expect(await screen.findByText('Thanks, we have your request')).toBeTruthy();
  expect(writes).toBe(2);
});

it('asks before leaving a changed form, not between its tabs nor once it is saved', async () => {
  const user = userEvent.setup();
  let refuse = true;
  const api = vi.fn((call: ApiCall) => {
    if (call.path === 'supportSettings/webForm') {
      if (call.method === 'PUT' && refuse) return apiError(400);
      return {
        data: {
          key: 'webForm',
          version: 2,
          values: { enabled: false, mailboxId: 'm1' },
        },
      };
    }
    if (call.path === 'supportWebForm/mailboxes')
      return {
        data: [{ id: 'm1', address: 'help@acme.test', displayName: 'Help' }],
      };
    return new Response(null, { status: 404 });
  });
  await renderSupport(
    <RouteLeaveBoundary hidden={false}>
      <Link to='/elsewhere'>Elsewhere</Link>
      <Routes>
        <Route path='/settings/web-form' element={<WebFormPage />} />
        <Route path='/elsewhere' element={<p>Another page</p>} />
      </Routes>
    </RouteLeaveBoundary>,
    { api, grants: manager, route: '/settings/web-form' },
  );
  const open = await screen.findByRole('switch', {
    name: enUS.webForm.enabled,
  });
  await user.click(open);

  // The tabs are in the address, and both stay mounted: nothing is lost, so nothing is asked.
  await user.click(screen.getByRole('tab', { name: enUS.webForm.acknowledge }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  await user.click(screen.getByRole('tab', { name: enUS.webForm.formCard }));

  await user.click(screen.getByRole('link', { name: 'Elsewhere' }));
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: enUS.settings.cancel,
    }),
  );
  expect(screen.queryByText('Another page')).toBeNull();
  expect(open).toBeChecked();

  const save = screen.getAllByRole('button', { name: 'Save' })[0]!;
  await user.click(save);
  expectFailureAbove(
    await screen.findByText(enUS.supportEdit.saveFailed),
    open,
  );
  refuse = false;
  await user.click(save);
  await screen.findByText(enUS.webForm.saved);
  await user.click(screen.getByRole('link', { name: 'Elsewhere' }));
  expect(await screen.findByText('Another page')).toBeTruthy();
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

it('checks the request itself when the answer to a decision was lost', async () => {
  const user = userEvent.setup();
  let made = false;
  const api = await queue(
    decider,
    {
      ...detail,
      match: {
        contact: { id: 'c1', name: 'Sam' },
        company: { id: 'co1', name: 'Acme' },
      },
    },
    (call) => {
      if (call.method === 'POST') {
        // The ticket was made; only the answer did not come back.
        made = true;
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      return made && call.path === 'formRequests/r1'
        ? { data: { ...detail, state: 'converted', ticketId: 't1' } }
        : undefined;
    },
  );
  await user.click(
    await screen.findByRole('button', { name: 'Create ticket' }),
  );
  const unknown = enUS.support.unknownOutcome;
  expect(await screen.findByText(unknown.message)).toBeVisible();
  await user.click(screen.getByRole('button', { name: unknown.check }));
  await waitFor(() =>
    expect(screen.queryByText(unknown.message)).not.toBeInTheDocument(),
  );
  // Looked up, not sent a second time.
  expect(
    api.mock.calls.filter(([call]) => (call as ApiCall).method === 'POST'),
  ).toHaveLength(1);
});
