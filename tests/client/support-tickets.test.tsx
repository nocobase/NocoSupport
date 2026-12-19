import { realtimeClientToken } from '@nocobase/app-client';
import type { ApiCall } from '@nocobase/app-testing/client';
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { avatarInitials } from '../../client/lib/avatar.js';
import enUS from '../../client/locales/en-US.js';
import MyTicketsPage from '../../client/pages/support/my-tickets.js';
import TicketWithDrawers from '../../client/pages/support/tickets/detail/customer-drawers.js';
import TicketPage from '../../client/pages/support/tickets/detail/index.js';
import EditTicketPage from '../../client/pages/support/tickets/edit.js';
import TicketsPage from '../../client/pages/support/tickets/index.js';
import TicketListPage from '../../client/pages/support/tickets/list.js';
import NewTicketPage from '../../client/pages/support/tickets/new.js';
import {
  agent,
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

// The tickets pages against the server contract (server/routes/support/ticket-schemas.ts), as client/routes.ts
// declares them: the views as tabs, the create dialog and the ticket page over a view, and the edit dialog over the
// ticket page.

// A browser's editing does not run in jsdom: the composer is typed into a stand-in for the rich text area.
// The page is read in English here, but its colleague writes and reads Simplified Chinese, as most tests assume: what
// is translated, and what a reply is written in, follow the viewer's language. A test that needs another sets it.
const viewer = vi.hoisted(() => ({ language: 'zh-CN' }));
vi.mock('../../client/pages/support/languages.js', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../client/pages/support/languages.js')
  >()),
  useViewerLanguage: () => viewer.language,
}));
vi.mock('#components/rich-text-editor', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  RichTextEditor: (await import('../helpers/rich-text-stand-in.js'))
    .RichTextStandIn,
}));

const substatus = (
  id: string,
  key: string,
  status: 'open' | 'paused' | 'done',
  isDefault = false,
) => ({
  id,
  key,
  name: null,
  status,
  needsPausedUntil: key === 'scheduled',
  isDefault,
});
const options = {
  tags: [{ id: 'tag-1', name: 'Outage', color: 'red', description: null }],
  substatuses: {
    open: [
      substatus('s-new', 'new', 'open', true),
      substatus('s-progress', 'inProgress', 'open'),
    ],
    paused: [
      substatus('s-wait', 'waitingCustomer', 'paused', true),
      substatus('s-sched', 'scheduled', 'paused'),
    ],
    done: [
      substatus('s-resolved', 'resolved', 'done', true),
      substatus('s-closed', 'closed', 'done'),
    ],
  },
};
const timer = (state: string) => ({
  state,
  target: 60,
  dueAt: '2026-10-29T10:00:00.000Z',
  at: null,
  remainingMinutes: 45,
});
const summary = {
  id: 't-1',
  number: 1024,
  title: 'Console shows a blank page',
  status: 'open',
  substatus: substatus('s-new', 'new', 'open'),
  priority: 'urgent',
  source: 'manual',
  company: { id: 'c-1', name: 'Acme Robotics', shortName: 'Acme' },
  contact: { id: 'p-1', name: 'Li Lei' },
  serviceId: 'svc-1',
  ownerId: agent.id,
  owner: agent,
  participantIds: [],
  tags: [{ id: 'tag-1', name: 'Outage', color: 'red' }],
  sla: { status: 'warning', dueAt: '2099-01-01T00:00:00.000Z' },
  createdAt: '2026-10-29T08:00:00.000Z',
  updatedAt: '2026-10-29T09:00:00.000Z',
};
const pause = {
  name: 'pause',
  title: 'Pause',
  to: ['paused'],
  allowed: true,
  blockers: [],
};
const complete = {
  name: 'complete',
  title: 'Complete',
  to: ['done'],
  allowed: true,
  blockers: [],
};
const detail = {
  ...summary,
  // Reaches the customer unless a test says not: that is what makes it a reply rather than a logged one.
  hasMailThread: false,
  portalVisible: true,
  description: 'The console is **blank** after signing in.',
  company: { id: 'c-1', name: 'Acme Robotics', status: 'active' },
  contact: {
    id: 'p-1',
    name: 'Li Lei',
    email: 'li@acme.test',
    phone: null,
    employed: true,
  },
  service: {
    id: 'svc-1',
    name: 'Standard support',
    isDefault: false,
    companyServiceId: 'cs-1',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    termStatus: 'active',
  },
  participants: [],
  createdBy: agent,
  pausedUntil: null,
  completedAt: null,
  reopenUntil: null,
  statusChangedAt: '2026-10-29T08:00:00.000Z',
  sla: {
    status: 'warning',
    dueAt: '2026-10-29T10:00:00.000Z',
    hours: {
      mode: 'always',
      workDays: null,
      dayStart: null,
      dayEnd: null,
      timezone: null,
    },
    pausedMinutes: 0,
    timers: {
      firstResponse: timer('warning'),
      nextResponse: {
        ...timer('none'),
        target: null,
        dueAt: null,
        remainingMinutes: null,
      },
      resolution: timer('ok'),
    },
  },
  version: 3,
  available: [
    pause,
    complete,
    {
      name: 'changeOpenSubstatus',
      title: 'Change sub-status',
      to: ['open'],
      allowed: true,
      blockers: [],
    },
  ],
  can: { handle: true, assign: false },
};
const entries = {
  data: [
    {
      id: 'e-1',
      ticketId: 't-1',
      at: '2026-10-29T08:00:00.000Z',
      type: 'activity',
      actorType: 'person',
      actorId: agent.id,
      actor: agent,
      content: null,
      action: 'statusChanged',
      changes: [
        { field: 'status', from: 'paused', to: 'open' },
        { field: 'substatusId', from: 's-wait', to: 's-new' },
      ],
      customerVisible: false,
    },
  ],
  meta: {
    hasMore: false,
    cursor: null,
    refs: {
      users: { [agent.id]: { name: agent.name } },
      tags: {},
      substatuses: {
        's-wait': { key: 'waitingCustomer', name: null, status: 'paused' },
        's-new': { key: 'new', name: null, status: 'open' },
      },
      services: {},
    },
  },
};
const handler: Grants = {
  'page:support.tickets': ['access'],
  'composite:support.tickets': ['view', 'create', 'handle'],
};

let listAnswer: (call: ApiCall) => unknown;
let detailAnswer: () => unknown;
let mailRecipientsAnswer: () => unknown;
let serviceOptions: unknown[] = [];
let entriesAnswer: () => unknown;
let postEntry: (call: ApiCall) => unknown;
let translationsAnswer: () => unknown;
let replyTranslation: (call: ApiCall) => unknown;
let claimAnswer: (call: ApiCall) => unknown = () => apiError(500);
let createTicket: (call: ApiCall) => unknown;
let patchTicket: (call: ApiCall) => unknown;
let deleteTicket: (call: ApiCall) => unknown;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'tickets') return listAnswer(call);
  if (call.method === 'POST' && call.path === 'tickets')
    return createTicket(call);
  if (call.method === 'GET' && call.path === 'tickets/t-1/mail')
    return { data: { deliveries: [], followers: [], mergedIntoId: null } };
  if (call.method === 'GET' && call.path === 'tickets/t-1/mailRecipients')
    return mailRecipientsAnswer();
  if (call.method === 'GET' && call.path === 'tickets/t-1')
    return detailAnswer();
  if (call.method === 'DELETE' && call.path === 'tickets/t-1')
    return deleteTicket(call);
  if (call.method === 'PATCH' && call.path === 'tickets/t-1')
    return patchTicket(call);
  if (call.method === 'GET' && call.path === 'tickets/t-1/entries')
    return entriesAnswer();
  if (call.method === 'POST' && call.path === 'tickets/t-1/entries')
    return postEntry(call);
  if (call.method === 'GET' && call.path === 'tickets/t-1/translations')
    return translationsAnswer();
  if (call.method === 'POST' && call.path === 'tickets/t-1/replyTranslation')
    return replyTranslation(call);
  if (call.method === 'POST' && call.path === 'tickets/t-1/claim')
    return claimAnswer(call);
  if (call.method === 'GET' && call.path === 'tickets/t-1/serviceOptions')
    return { data: serviceOptions };
  if (call.method === 'GET' && call.path === 'ticketOptions')
    return { data: options };
  if (call.method === 'GET' && call.path === 'ticketOptions/services')
    return { data: [] };
  if (call.method === 'GET' && call.path === 'ticketOptions/mailboxes')
    return {
      data: [
        { id: 'm1', address: 'help@acme.test', displayName: 'Help' },
        { id: 'm2', address: 'sales@acme.test', displayName: '' },
      ],
    };
  if (call.method === 'GET' && call.path === 'ticketOptions/imGroups')
    return { data: [{ id: 'g1', provider: 'feishu', name: '客户群' }] };
  if (call.method === 'GET' && call.path === 'ticketOptions/companies')
    return { data: [{ id: 'c-1', name: 'Acme Robotics', status: 'active' }] };
  if (call.method === 'GET' && call.path === 'ticketOptions/contacts')
    return { data: [{ id: 'p-1', name: 'Li Lei', email: null, phone: null }] };
  if (call.method === 'GET' && call.path === 'supportAssignees')
    return { data: [agent] };
  if (call.method === 'GET' && call.path === 'lifecycles/tickets/t-1')
    return {
      data: {
        record: {},
        state: 'open',
        version: 3,
        available: [],
        history: { transitions: [], effectRuns: [] },
      },
    };
  if (call.method === 'GET' && call.path === 'lifecycles/tickets/lifecycle')
    return apiError(404, 'NOT_HANDLED');
  return apiError(404, 'NOT_HANDLED');
});

function page(rows: unknown[], total = rows.length) {
  return { data: rows, meta: { page: 1, pageSize: 20, total } };
}

function Pages() {
  const ticket = (
    <Route path=':ticketId' element={<TicketPage />}>
      <Route path='edit' element={<EditTicketPage />} />
      <Route path='new-ticket' element={<NewTicketPage />} />
    </Route>
  );
  return (
    <Routes>
      <Route path='/tickets' element={<TicketsPage />}>
        <Route path=':view' element={<TicketListPage />}>
          <Route path='new' element={<NewTicketPage />} />
          {ticket}
        </Route>
      </Route>
      <Route path='/my-tickets' element={<MyTicketsPage />}>
        {ticket}
      </Route>
      <Route
        path='/other'
        element={<Outlet context={{ reload: () => undefined }} />}
      />
      <Route path='/with-drawers/:ticketId' element={<TicketWithDrawers />} />
    </Routes>
  );
}

/** The `Idempotency-Key` of every write, in order, by path. */
let keys: { readonly path: string; readonly key: string | null }[] = [];
const servicesAsked = (): boolean =>
  api.mock.calls.some(([call]) => call.path === 'tickets/t-1/serviceOptions');
/**
 * The bar at the top of a ticket's page, which holds its number, channel and SLA tag: in these tests, as below lg, where
 * the bar is held at the top of the page. Called with the heading once it shows, so the ticket has loaded.
 */
function barOf(heading: HTMLElement): HTMLElement {
  void heading;
  return document.querySelector<HTMLElement>('[data-slot="record-bar"]')!;
}

function render(route: string, grants: Grants = handler) {
  return renderSupport(<Pages />, {
    route,
    grants,
    api,
    onRequest: ({ url, method, headers }) => {
      if (method !== 'GET')
        keys.push({
          path: url.replace(/^.*\/api\//u, ''),
          key: headers.get('Idempotency-Key'),
        });
    },
  });
}

beforeEach(() => {
  for (const key of Object.keys(localStorage))
    if (key.endsWith(':support:reply-action')) localStorage.removeItem(key);
  api.mockClear();
  keys = [];
  listAnswer = () => page([summary]);
  detailAnswer = () => ({ data: detail });
  mailRecipientsAnswer = () => ({
    data: {
      mailbox: { name: 'Support', enabled: true },
      to: null,
      cc: [],
      fromLatestMail: false,
      options: [],
    },
  });
  entriesAnswer = () => entries;
  postEntry = () => apiError(500);
  translationsAnswer = () => ({
    data: [],
    meta: {
      enabled: false,
      teamLanguage: 'zh-CN',
      customerLanguage: null,
      customerLanguageSource: null,
    },
  });
  replyTranslation = () => apiError(500);
  createTicket = () => apiError(500);
  patchTicket = () => apiError(500);
  deleteTicket = () => apiError(500);
});

/** The composer rests as its actions: chooses Reply, answering its region. */
async function openComposer(): Promise<HTMLElement> {
  const composer = await screen.findByRole('region', {
    name: enUS.tickets.composer.label,
  });
  await userEvent.click(
    within(composer).getByRole('tab', {
      name: enUS.tickets.composer.modes.reply,
    }),
  );
  return composer;
}

/** The ticket's customer card: the company is named at the ticket's top too, by its short name and logo. */
const customerCard = async () =>
  within(
    (
      await screen.findAllByRole('region', {
        name: enUS.tickets.cards.customer,
      })
    )[0]!,
  );

describe('tickets list', () => {
  it('opens on All, keeping the query, and lists the tickets with their header action', async () => {
    await render('/tickets?priority=urgent');

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/tickets/everything?priority=urgent',
      ),
    );
    expect(await screen.findByRole('link', { name: /#1024/u })).toHaveAttribute(
      'href',
      '/tickets/everything/t-1?priority=urgent',
    );
    // The company's short name stands in for its full name in the row.
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.queryByText('Acme Robotics')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: enUS.tickets.create.action }),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'tickets',
        query: expect.objectContaining({
          view: 'all',
          priority: 'urgent',
          sort: 'attention',
          order: 'desc',
        }),
      }),
    );
  });

  it('keeps the group and order on the ticket link and only requests the group when a mailbox is also present', async () => {
    const search = '?q=Console&imGroup=g1&mailbox=m1&sort=updatedAt&order=asc';
    await render('/tickets/everything' + search);
    expect(await screen.findByRole('link', { name: /#1024/u })).toHaveAttribute(
      'href',
      '/tickets/everything/t-1' + search,
    );
    const query = api.mock.calls.find(([call]) => call.path === 'tickets')?.[0]
      .query;
    expect(query).toMatchObject({
      view: 'all',
      q: 'Console',
      imGroupId: 'g1',
      sort: 'updatedAt',
      order: 'asc',
      page: '1',
    });
    expect(query).not.toHaveProperty('mailboxId');
  });

  it('drops the owner filter when moving to Unassigned, and keeps it for another view', async () => {
    const moveTo = async (name: string) => {
      await userEvent.click(
        await screen.findByRole('button', { name: enUS.tickets.queue.view }),
      );
      await userEvent.click(await screen.findByRole('menuitemradio', { name }));
    };
    await render('/tickets/all?ownerId=agent-9&priority=high');
    await moveTo(enUS.tickets.views.warning);
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/tickets/warning?ownerId=agent-9&priority=high',
      ),
    );
    await moveTo(enUS.tickets.views.unassigned);
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/tickets/unassigned?priority=high',
      ),
    );
  });

  describe('where the queue fits beside a ticket', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', () => ({
        matches: true,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }));
    });
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('opens the first ticket, keeping the query, in place of the list', async () => {
      await render('/tickets/all?priority=urgent');
      await waitFor(() =>
        expect(screen.getByTestId('location')).toHaveTextContent(
          '/tickets/all/t-1?priority=urgent',
        ),
      );
      expect(
        await screen.findByRole('heading', { name: summary.title }),
      ).toBeInTheDocument();
    });

    it('stays with nothing to open', async () => {
      listAnswer = () => page([]);
      await render('/tickets/all');
      expect(
        await screen.findByText(enUS.tickets.empty.noOpen),
      ).toBeInTheDocument();
      expect(screen.getByTestId('location')).toHaveTextContent('/tickets/all');
    });

    it('offers New ticket beside the ticket, and cancelling comes back to that ticket', async () => {
      listAnswer = () =>
        page([{ ...summary, id: 't-2', number: 1025 }, summary]);
      await render('/tickets/all/t-1');
      await userEvent.click(
        await screen.findByRole('button', { name: enUS.tickets.create.action }),
      );
      const dialog = await screen.findByRole('dialog', {
        name: enUS.tickets.create.title,
      });
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/tickets/all/t-1/new-ticket',
      );
      // The ticket stays in place behind it.
      expect(
        screen.getByRole('heading', { name: summary.title, hidden: true }),
      ).toBeInTheDocument();
      await userEvent.click(
        within(dialog).getByRole('button', { name: enUS.actions.cancel }),
      );
      await waitFor(() =>
        expect(screen.getByTestId('location')).toHaveTextContent(
          '/tickets/all/t-1',
        ),
      );
    });
  });

  it('offers New ticket as a plus beside filtering and sorting on a phone, and nowhere by the title', async () => {
    await render('/tickets/all');
    const newTicket = await screen.findByRole('button', {
      name: enUS.tickets.create.action,
    });
    expect(newTicket.closest('nav')).not.toBeNull();
    expect(
      screen.getAllByRole('button', { name: enUS.tickets.create.action }),
    ).toHaveLength(1);
  });

  it('marks what New ticket offers, with no line under the description', async () => {
    await render('/tickets/all/new');
    const dialog = await screen.findByRole('dialog', {
      name: enUS.tickets.create.title,
    });
    // The priority chosen: its bars beside its word, then the trigger's own arrow.
    expect(
      within(dialog)
        .getByRole('combobox', { name: enUS.tickets.fields.priority })
        .querySelectorAll('svg').length,
    ).toBeGreaterThan(1);
    // The hint is in the field, not a line under it.
    expect(
      within(dialog).queryByText(enUS.tickets.create.descriptionPlaceholder),
    ).not.toBeInTheDocument();
  });

  it('puts New ticket only in the empty state while All is empty', async () => {
    listAnswer = () => page([]);
    await render('/tickets/all');

    expect(
      await screen.findByText(enUS.tickets.empty.noOpen),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: enUS.tickets.create.action }),
    ).toHaveLength(1);
  });

  it('covers the list while a ticket opened over it loads, but not for a dialog', async () => {
    const cover = () => document.querySelector('.absolute.inset-0.z-10');
    await render('/tickets/all');
    await screen.findByRole('link', { name: /#1024/u });
    expect(cover()).toBeNull();
    cleanup();

    await render('/tickets/all/new');
    await screen.findByRole('dialog');
    expect(cover()).toBeNull();
    cleanup();

    await render('/tickets/all/t-1');
    await screen.findByRole('heading', { name: summary.title });
    expect(cover()).not.toBeNull();
  });

  it('shows only unresolved tickets unless every status is asked for', async () => {
    const asked = (query: Record<string, unknown>) =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'tickets',
          query: expect.objectContaining(query),
        }),
      );
    await render('/tickets/all');
    await waitFor(() => asked({ view: 'all', status: 'unfinished' }));
    // The default is no filter the person chose: nothing to clear.
    expect(
      await screen.findByRole('button', { name: enUS.listToolbar.filters }),
    ).toBeInTheDocument();
    cleanup();
    api.mockClear();

    listAnswer = () => page([]);
    await render('/tickets/all');
    // Nothing open: all the statuses are one click away, and the view is not "filtered".
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.tickets.filters.allStatuses,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'tickets',
          query: expect.not.objectContaining({ status: expect.anything() }),
        }),
      ),
    );
    cleanup();
    api.mockClear();

    listAnswer = () => page([summary]);
    // One status shows only it, what moved last first.
    await render('/tickets/all?status=resolved');
    await waitFor(() =>
      asked({
        view: 'all',
        substatusId: 'substatus-resolved',
        sort: 'updatedAt',
      }),
    );
  });

  it('narrows a channel to one of its chat groups, from the menu or a group’s table, and lets it go', async () => {
    listAnswer = (call) =>
      call.query?.imGroupId === 'g1'
        ? {
            ...page([summary]),
            meta: {
              ...page([summary]).meta,
              imGroup: { id: 'g1', name: '客户群', provider: 'feishu' },
            },
          }
        : page([summary]);
    // From a group's table: the channel's chip names the group.
    await render('/tickets/everything?imGroup=g1');
    expect(
      await screen.findByText('客户群', {
        selector: '[data-slot="tooltip-trigger"]',
      }),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'tickets',
        query: expect.objectContaining({ imGroupId: 'g1' }),
      }),
    );
    await userEvent.click(
      screen.getByRole('button', {
        name: enUS.listToolbar.removeFilter.replace(
          '{{name}}',
          enUS.tickets.fields.source,
        ),
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).not.toHaveTextContent('imGroup'),
    );

    // From the menu: Channel › Feishu, then the group, after the channel as a whole.
    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.tickets.fields.source }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.tickets.source.feishu }),
    );
    expect(
      await screen.findByRole('menuitemradio', {
        name: enUS.tickets.filters.wholeChannel,
      }),
    ).toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: '客户群' }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        'source=feishu&imGroup=g1',
      ),
    );
  });

  it('says in the menu which filters the count on its button is', async () => {
    await render('/tickets/everything?priority=urgent');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.listToolbar.filtersApplied.replace('{{count}}', '1'),
      }),
    );
    // The applied value beside its filter, and nothing beside the others.
    expect(
      await screen.findByRole('menuitem', {
        name: new RegExp(
          `^${enUS.tickets.fields.priority}\\s*${enUS.services.priority.urgent}$`,
          'u',
        ),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: enUS.tickets.fields.source }),
    ).toBeInTheDocument();
  });

  it('narrows Email to one support mailbox when there are several', async () => {
    await render('/tickets/everything');
    await screen.findByRole('button', { name: enUS.listToolbar.filters });
    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.tickets.fields.source }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.tickets.source.email }),
    );
    // A mailbox without a name goes by its address.
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: 'sales@acme.test' }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'tickets',
          query: expect.objectContaining({ mailboxId: 'm2' }),
        }),
      ),
    );
    expect(screen.getByTestId('location')).toHaveTextContent(
      'source=email&mailbox=m2',
    );
  });

  it('marks an applied filter as its option is marked in the menu', async () => {
    await render('/tickets/everything?status=waiting');
    const value = await screen.findByText(
      enUS.tickets.substatus.waitingCustomer,
      { selector: '[data-slot="tooltip-trigger"]' },
    );
    expect(value.previousElementSibling?.querySelector('svg')).not.toBeNull();
  });

  it('marks a row the customer is waiting on, or the team is working on', async () => {
    listAnswer = () =>
      page([{ ...summary, awaitingReply: true, hasOpenWork: true }]);
    await render('/tickets/everything');
    expect(
      await screen.findByText(enUS.tickets.marks.awaitingReply),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: enUS.tickets.marks.openWorkHint }),
    ).toBeInTheDocument();
  });

  it('offers what the sidebar offers in the view menu, and opens a status from it', async () => {
    await render('/tickets/everything?priority=urgent');
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tickets.queue.view }),
    );
    const names = (await screen.findAllByRole('menuitemradio')).map(
      (item) => item.textContent,
    );
    expect(names).toEqual([
      enUS.tickets.views.everything,
      enUS.tickets.views.unassigned,
      enUS.tickets.views.awaitingReply,
      enUS.tickets.views.breached,
      enUS.tickets.views.warning,
      enUS.tickets.substatus.open,
      enUS.tickets.substatus.waitingCustomer,
      enUS.tickets.substatus.scheduled,
      enUS.tickets.substatus.resolved,
      enUS.tickets.substatus.closed,
    ]);
    await userEvent.click(
      screen.getByRole('menuitemradio', {
        name: enUS.tickets.substatus.closed,
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/tickets/everything?priority=urgent&status=closed',
      ),
    );
    expect(
      screen.getByRole('button', { name: enUS.tickets.queue.view }),
    ).toHaveTextContent(enUS.tickets.substatus.closed);
  });

  it('keeps the header action on an empty view other than All', async () => {
    listAnswer = () => page([]);
    await render('/tickets/unassigned');

    expect(
      await screen.findByText(enUS.tickets.queue.empty),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: enUS.tickets.create.action }),
    ).toHaveLength(1);
    // The owner filter would contradict the view, so the filter menu does not offer it.
    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    expect(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.fields.status,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: enUS.tickets.fields.owner }),
    ).not.toBeInTheDocument();
  });

  it('offers the same filters on My tickets and All tickets, with the owner and the role', async () => {
    const offered = async () => {
      await userEvent.click(
        await screen.findByRole('button', { name: enUS.listToolbar.filters }),
      );
      const items = (await screen.findAllByRole('menuitem')).map(
        (item) => item.textContent,
      );
      await userEvent.keyboard('{Escape}');
      return items;
    };
    const all = await render('/tickets/everything');
    const ofAll = await offered();
    expect(ofAll).toEqual(
      expect.arrayContaining([
        enUS.tickets.fields.owner,
        enUS.myTickets.column.me,
      ]),
    );
    all.unmount();
    const mine = await render('/my-tickets');
    expect(await offered()).toEqual(ofAll);
    mine.unmount();
    // Nobody owns these, so neither would mean anything.
    await render('/tickets/unassigned');
    const ofNobody = await offered();
    expect(ofNobody).not.toContain(enUS.tickets.fields.owner);
    expect(ofNobody).not.toContain(enUS.myTickets.column.me);
  });

  it('marks each channel in the filter menu with its icon', async () => {
    await render('/tickets/all');
    await screen.findByRole('link', { name: /#1024/u });
    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.tickets.fields.source }),
    );
    for (const source of ['manual', 'portal'] as const) {
      const option = await screen.findByRole('menuitemradio', {
        name: enUS.tickets.source[source],
      });
      expect(option.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }
    // Email, with several mailboxes, opens a level further, and wears its icon as well.
    const email = await screen.findByRole('menuitem', {
      name: enUS.tickets.source.email,
    });
    expect(email.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('marks each status in the filter menu with its icon, and not the choice of all', async () => {
    await render('/tickets/all');
    await screen.findByRole('link', { name: /#1024/u });
    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.tickets.fields.status }),
    );
    const options = await screen.findAllByRole('menuitemradio');
    const marked = options.filter((option) =>
      option.querySelector('svg[aria-hidden="true"].size-3\\.5'),
    );
    expect(marked.length).toBeGreaterThan(0);
    expect(
      screen
        .queryAllByRole('menuitemradio', {
          name: enUS.tickets.filters.allStatuses,
        })
        .filter((option) => marked.includes(option)),
    ).toEqual([]);
  });

  it('marks each company and owner in the filter menu', async () => {
    const open = async (field: string) => {
      const view = await render('/tickets/all');
      await screen.findByRole('link', { name: /#1024/u });
      await userEvent.click(
        screen.getByRole('button', { name: enUS.listToolbar.filters }),
      );
      await userEvent.click(
        await screen.findByRole('menuitem', { name: field }),
      );
      return view;
    };
    const first = await open(enUS.tickets.fields.company);
    const company = await screen.findByRole('menuitemradio', {
      name: 'Acme Robotics',
    });
    expect(company.querySelector('[data-slot="company-logo"]')).not.toBeNull();
    first.unmount();

    await open(enUS.tickets.fields.owner);
    // The avatar is decorative: the name alone names the option.
    const owner = await screen.findByRole('menuitemradio', {
      name: agent.name,
    });
    expect(owner.querySelector('[data-slot="avatar"]')).not.toBeNull();
  });

  it('marks each tag in the filter menu with its icon', async () => {
    await render('/tickets/all');
    await screen.findByRole('link', { name: /#1024/u });
    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.tickets.fields.tags }),
    );
    const options = await screen.findAllByRole('menuitemradio');
    expect(options.length).toBeGreaterThan(0);
    for (const option of options)
      expect(option.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('marks each priority in the filter menu with its bars, the word naming it', async () => {
    await render('/tickets/all');
    await screen.findByRole('link', { name: /#1024/u });
    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.fields.priority,
      }),
    );
    for (const value of ['urgent', 'high', 'normal', 'low'] as const) {
      const option = await screen.findByRole('menuitemradio', {
        name: enUS.services.priority[value],
      });
      expect(option.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it('filters through the menu of the queue, by company and owner', async () => {
    await render('/tickets/all');
    await screen.findByRole('link', { name: /#1024/u });

    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.fields.company,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: 'Acme Robotics' }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'tickets',
          query: expect.objectContaining({ companyId: 'c-1' }),
        }),
      ),
    );
    // The menu stays open: the owner is picked from the people the menu lists.
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.tickets.fields.owner }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: agent.name }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/tickets/all?companyId=c-1&ownerId=agent-1',
      ),
    );
    const last = api.mock.calls
      .map(([call]) => call)
      .filter((call) => call.path === 'tickets')
      .at(-1);
    expect(last?.query).toEqual(
      expect.objectContaining({ companyId: 'c-1', ownerId: 'agent-1' }),
    );
    expect(last?.query).not.toHaveProperty('q');
  });

  it('filters by a created-date preset, worked out as days in the browser time zone', async () => {
    await render('/tickets/all');
    await screen.findByRole('link', { name: /#1024/u });

    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.fields.createdAt,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.tickets.filters.createdPresets.last7,
      }),
    );
    const now = new Date();
    const day = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'tickets',
          query: expect.objectContaining({
            createdFrom: day(
              new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6),
            ),
            createdTo: day(now),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        }),
      ),
    );
    // The URL keeps the preset, not the dates, so the range stays relative.
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/tickets/all?created=7d',
    );
    expect(
      screen.getByRole('button', {
        name: enUS.listToolbar.removeFilter.replace(
          '{{name}}',
          enUS.tickets.fields.createdAt,
        ),
      }),
    ).toBeInTheDocument();
  });

  it('reads again every minute, and a read of its own that fails leaves the rows', async () => {
    const setInterval = vi.spyOn(window, 'setInterval');
    await render('/tickets/all');
    await screen.findByRole('link', { name: /#1024/u });
    const tick = () =>
      act(() => {
        const timers = setInterval.mock.calls.filter(
          ([, delay]) => delay === 60_000,
        );
        (timers.at(-1)![0] as () => void)();
      });

    listAnswer = () => page([{ ...summary, number: 1025 }]);
    tick();
    expect(await screen.findByRole('link', { name: /#1025/u })).toBeVisible();

    const reads = () =>
      api.mock.calls.filter(([call]) => call.path === 'tickets').length;
    const before = reads();
    listAnswer = () => apiError(500);
    tick();
    await waitFor(() => expect(reads()).toBe(before + 1));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(screen.getByRole('link', { name: /#1025/u })).toBeVisible();
    setInterval.mockRestore();
  });

  it('offers no New ticket without create', async () => {
    await render('/tickets/all', {
      'page:support.tickets': ['access'],
      'composite:support.tickets': ['view'],
    });

    expect(
      await screen.findByRole('link', { name: /#1024/u }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: enUS.tickets.create.action }),
    ).not.toBeInTheDocument();
  });
});

describe('new ticket', () => {
  it('validates on submit and keeps the contact closed until a company is chosen', async () => {
    await render('/tickets/all/new');

    const dialog = await screen.findByRole('dialog', {
      name: enUS.tickets.create.title,
    });
    expect(
      within(dialog).getByRole('combobox', {
        name: enUS.tickets.fields.contact,
      }),
    ).toBeDisabled();
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    expect(
      await within(dialog).findByText(enUS.tickets.form.companyRequired),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(enUS.tickets.form.titleRequired),
    ).toBeInTheDocument();
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: 'POST', path: 'tickets' }),
    );
  });

  it('opens what it created in place of the ticket it was opened over', async () => {
    createTicket = () => ({ data: { ...detail, id: 't-9', number: 1099 } });
    await render('/tickets/all/t-1/new-ticket');
    const dialog = await screen.findByRole('dialog', {
      name: enUS.tickets.create.title,
    });
    await userEvent.click(
      within(dialog).getByRole('combobox', {
        name: enUS.tickets.fields.company,
      }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: /Acme Robotics/u }),
    );
    await userEvent.click(
      within(dialog).getByRole('combobox', {
        name: enUS.tickets.fields.contact,
      }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: /Li Lei/u }),
    );
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: enUS.tickets.fields.title }),
      'Export is slow',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/tickets/all/t-9',
      ),
    );
  });

  async function submitToEmptyCatalog(grants?: Grants) {
    createTicket = () => apiError(400, 'DEFAULT_SERVICE_REQUIRED');
    await render('/tickets/all/new', grants);
    const dialog = await screen.findByRole('dialog', {
      name: enUS.tickets.create.title,
    });
    await userEvent.click(
      within(dialog).getByRole('combobox', {
        name: enUS.tickets.fields.company,
      }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: /Acme Robotics/u }),
    );
    await userEvent.click(
      within(dialog).getByRole('combobox', {
        name: enUS.tickets.fields.contact,
      }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: /Li Lei/u }),
    );
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: /Title/u }),
      'Export fails',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    return dialog;
  }

  it('says the catalog has no service, and whom to ask, instead of "try again later"', async () => {
    const dialog = await submitToEmptyCatalog();
    expect(
      await within(dialog).findByText(enUS.tickets.form.noServiceAskAdmin),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText(enUS.tickets.form.failed),
    ).not.toBeInTheDocument();
  });

  it('points who may change the catalog at it', async () => {
    const dialog = await submitToEmptyCatalog({
      ...handler,
      'settings:support.services': ['read', 'update'],
    });
    expect(
      await within(dialog).findByRole('link', {
        name: enUS.tickets.form.noServiceOpenCatalog,
      }),
    ).toHaveAttribute('href', '/settings/services');
  });
});

describe('ticket page', () => {
  it("marks customer messages on a ticket the company's portal shows", async () => {
    detailAnswer = () => ({
      data: {
        ...detail,
        source: 'portal',
        portalVisible: true,
        portalAudience: 'company',
      },
    });
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          id: 'e-9',
          ticketId: 't-1',
          at: '2026-10-29T09:30:00.000Z',
          type: 'customerMessage',
          actorType: 'customer',
          actorId: 'p-1',
          actor: { id: 'p-1', name: 'Li Lei' },
          content: 'Still broken.',
          action: null,
          changes: null,
          customerVisible: true,
        },
      ],
    });
    await render('/tickets/all/t-1');

    const message = (await screen.findByText('Still broken.')).closest(
      'article',
    )!;
    // Headed by who said it, its colour saying it is a customer's; where it came from is the ticket's Source.
    expect(message).toHaveAttribute(
      'aria-label',
      enUS.tickets.timeline.customerMessage,
    );
    expect(within(message).getByRole('banner')).toHaveTextContent(/^Li Lei/u);
    expect(within(message).queryByText(/portal/iu)).toBeNull();
  });

  const getsOf = (path: string) =>
    api.mock.calls.filter(
      ([call]) => (call.method ?? 'GET') === 'GET' && call.path === path,
    ).length;
  /** A promise and what settles it, for an answer held back until a test lets it go. */
  function held<T>(): { promise: Promise<T>; release: (value: T) => void } {
    let release!: (value: T) => void;
    const promise = new Promise<T>((resolve) => {
      release = resolve;
    });
    return { promise, release };
  }
  /** Lets every answer under way arrive and what it starts run, a few rounds over. */
  const settle = () =>
    act(() => new Promise<void>((resolve) => setTimeout(resolve, 80)));

  it.each([
    ['/tickets/all/t-1', 'ticket'],
    ['/tickets/all/t-1', 'timeline'],
    ['/my-tickets/t-1', 'ticket'],
    ['/my-tickets/t-1', 'timeline'],
  ] as const)(
    'reads what its parts share once as it opens at %s, its %s arriving last: the agents’ insights, the translations, the tags',
    async (route, last) => {
      const late = held<void>();
      if (last === 'ticket') {
        const answer = detailAnswer;
        detailAnswer = () => late.promise.then(answer);
      } else {
        const answer = entriesAnswer;
        entriesAnswer = () => late.promise.then(answer);
      }
      await render(route);
      // Whichever part arrived first reads the translations: the title with the timeline, the reply box with the ticket.
      await waitFor(() => expect(getsOf('tickets/t-1/translations')).toBe(1));
      await settle();
      late.release();
      // Every part shows, each having read: the title, the timeline, the reply box.
      expect(
        await screen.findByText('The console is', { exact: false }),
      ).toBeInTheDocument();
      expect(
        await screen.findByRole('region', {
          name: enUS.tickets.composer.label,
        }),
      ).toBeInTheDocument();
      await settle();
      expect(getsOf('tickets/t-1/agentInsights')).toBe(1);
      expect(getsOf('tickets/t-1/translations')).toBe(1);
      expect(getsOf('ticketOptions')).toBe(1);
      // The first answers have settled before the draft card mounts.
      await userEvent.click(
        screen.getByRole('tab', { name: enUS.tickets.composer.modes.reply }),
      );
      await settle();
      expect(getsOf('tickets/t-1/agentInsights')).toBe(1);
      expect(getsOf('tickets/t-1/translations')).toBe(1);
    },
  );

  it('keeps the new ticket’s summary when the previous ticket answers late', async () => {
    const first = held<void>();
    const answer = api.getMockImplementation()!;
    const second = {
      ...detail,
      id: 't-2',
      number: 1025,
      title: 'Export times out',
    };
    listAnswer = () => page([summary, second]);
    const insights = (text: string) => ({
      data: {
        enabled: true,
        summary: { state: 'ready', text, at: null },
        triagePending: false,
        customerReply: null,
        groups: [],
      },
    });
    api.mockImplementation((call: ApiCall) => {
      if (call.path === 'tickets/t-1/agentInsights')
        return first.promise.then(() => insights('First summary'));
      if (call.path === 'tickets/t-2/agentInsights')
        return insights('Export summary');
      if (call.path === 'tickets/t-2') return { data: second };
      if (call.path === 'tickets/t-2/entries') return { ...entries, data: [] };
      if (call.path === 'tickets/t-2/translations') return translationsAnswer();
      return answer(call);
    });
    try {
      await render('/tickets/all/t-1');
      await waitFor(() => expect(getsOf('tickets/t-1/agentInsights')).toBe(1));
      const queue = await screen.findByRole('navigation', {
        name: enUS.tickets.title,
      });
      await userEvent.click(
        await within(queue).findByRole('link', { name: /Export times out/u }),
      );
      expect(await screen.findByText('Export summary')).toBeInTheDocument();
      first.release();
      await settle();
      expect(screen.queryByText('First summary')).toBeNull();
      expect(screen.getByText('Export summary')).toBeInTheDocument();
      expect(getsOf('tickets/t-2/agentInsights')).toBe(1);
      expect(getsOf('tickets/t-2/translations')).toBe(1);
    } finally {
      first.release();
      api.mockImplementation(answer);
    }
  });
  it.each([
    ['/tickets/all/t-1', 'saved here'],
    ['/tickets/all/t-1', 'renamed by a colleague'],
    ['/my-tickets/t-1', 'saved here'],
    ['/my-tickets/t-1', 'renamed by a colleague'],
  ] as const)(
    'at %s, translates the new title when it is %s while the timeline is still on its way, not showing the old one’s',
    async (route, how) => {
      const renamedTitle = 'Console blank after login';
      // The timeline's first read is held back: the reply box reads the translations first, the old title's among them.
      const late = held<void>();
      const answerEntries = entriesAnswer;
      let entryReads = 0;
      entriesAnswer = () => {
        entryReads += 1;
        return entryReads === 1
          ? late.promise.then(answerEntries)
          : answerEntries();
      };
      const meta = {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'en-US',
        customerLanguageSource: 'detected',
      };
      // Renaming takes the old title's translation away, as the server does.
      let renamed = false;
      translationsAnswer = () => ({
        data: renamed
          ? []
          : [
              {
                sourceKey: 'title',
                targetLanguage: 'zh-CN',
                state: 'ready',
                language: 'en',
                title: null,
                text: '旧标题的译文',
              },
            ],
        meta,
      });
      const renamedDetail = {
        data: { ...detail, title: renamedTitle, version: 4 },
      };
      patchTicket = vi.fn(() => {
        renamed = true;
        return renamedDetail;
      });
      const translate = vi.fn(() => ({
        data: { sourceKey: 'title', state: 'pending' },
      }));
      const answer = api.getMockImplementation();
      api.mockImplementation((call: ApiCall) =>
        call.method === 'POST' && call.path === 'tickets/t-1/translations/title'
          ? translate()
          : answer?.(call),
      );
      const watches: {
        topic: string;
        onEvent?: (event: { payload: unknown }) => void;
      }[] = [];
      await renderSupport(<Pages />, {
        route,
        grants: handler,
        api,
        services: (app) => {
          const realtime = app.container.resolve(realtimeClientToken);
          vi.spyOn(realtime, 'watch').mockImplementation((topic, options) => {
            watches.push({ topic, ...(options as object) });
            return { close: vi.fn() } as never;
          });
        },
      });
      await waitFor(() => expect(getsOf('tickets/t-1/translations')).toBe(1));
      await settle();
      if (how === 'saved here') {
        const heading = await screen.findByRole('heading', {
          level: 1,
          name: new RegExp(detail.title),
        });
        // The timeline not read yet, nothing is offered to translate: the pencil after the title.
        await userEvent.click(
          await within(heading).findByTitle(enUS.tickets.detail.editTitle),
        );
        const box = await screen.findByRole('textbox', {
          name: new RegExp(enUS.tickets.fields.title),
        });
        await userEvent.clear(box);
        await userEvent.type(box, `${renamedTitle}{Enter}`);
        await waitFor(() => expect(patchTicket).toHaveBeenCalled());
      } else {
        renamed = true;
        detailAnswer = () => renamedDetail;
        await act(() => {
          for (const watch of watches)
            if (watch.topic === 'support:tickets')
              watch.onEvent?.({ payload: { ids: ['t-1'] } });
        });
      }
      const heading = await screen.findByRole('heading', {
        level: 1,
        name: new RegExp(renamedTitle),
      });
      // The timeline arrives after the rename.
      late.release();
      await settle();
      await userEvent.click(
        await within(heading).findByRole('button', {
          name: enUS.tickets.translation.translate,
        }),
      );
      await userEvent.click(
        await screen.findByRole('menuitem', { name: /Chinese \(Simplified\)/ }),
      );
      // The new title is sent to be translated; the old one's translation is not shown under it.
      await waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
      expect(screen.queryByText('旧标题的译文')).not.toBeInTheDocument();
    },
  );

  it('drops the old title’s translation it shows when a colleague renames the ticket, and translates the new title', async () => {
    const renamedTitle = 'Console blank after login';
    let renamed = false;
    translationsAnswer = () => ({
      data: renamed
        ? []
        : [
            {
              sourceKey: 'title',
              targetLanguage: 'zh-CN',
              state: 'ready',
              language: 'en',
              title: null,
              text: '旧标题的译文',
            },
          ],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'en-US',
        customerLanguageSource: 'detected',
      },
    });
    const translate = vi.fn(() => ({
      data: { sourceKey: 'title', state: 'pending' },
    }));
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'POST' && call.path === 'tickets/t-1/translations/title'
        ? translate()
        : answer?.(call),
    );
    const watches: {
      topic: string;
      onEvent?: (event: { payload: unknown }) => void;
    }[] = [];
    await renderSupport(<Pages />, {
      route: '/tickets/all/t-1',
      grants: handler,
      api,
      services: (app) => {
        const realtime = app.container.resolve(realtimeClientToken);
        vi.spyOn(realtime, 'watch').mockImplementation((topic, options) => {
          watches.push({ topic, ...(options as object) });
          return { close: vi.fn() } as never;
        });
      },
    });
    const chooseChinese = async (heading: HTMLElement) => {
      await userEvent.click(
        await within(heading).findByRole('button', {
          name: enUS.tickets.translation.translate,
        }),
      );
      await userEvent.click(
        await screen.findByRole('menuitem', { name: /Chinese \(Simplified\)/ }),
      );
    };
    // Kept from before: shown with no model call.
    await chooseChinese(
      await screen.findByRole('heading', {
        level: 1,
        name: new RegExp(detail.title),
      }),
    );
    expect(await screen.findByText('旧标题的译文')).toBeInTheDocument();
    expect(translate).not.toHaveBeenCalled();
    // A colleague renames it: the old title's translation goes with the old title.
    renamed = true;
    detailAnswer = () => ({
      data: { ...detail, title: renamedTitle, version: 4 },
    });
    await act(() => {
      for (const watch of watches)
        if (watch.topic === 'support:tickets')
          watch.onEvent?.({ payload: { ids: ['t-1'] } });
    });
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: new RegExp(renamedTitle),
    });
    await waitFor(() =>
      expect(screen.queryByText('旧标题的译文')).not.toBeInTheDocument(),
    );
    await settle();
    await chooseChinese(heading);
    await waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
  });

  it('keeps the translations a write brought when the first read answers late', async () => {
    const meta = (enabled: boolean) => ({
      enabled,
      teamLanguage: 'zh-CN',
      customerLanguage: 'en-US',
      customerLanguageSource: 'detected',
    });
    // The first read, from before the reply, says translating is off; every read after it says it is on.
    const first = held<void>();
    let read = 0;
    translationsAnswer = () => {
      read += 1;
      return read === 1
        ? first.promise.then(() => ({ data: [], meta: meta(false) }))
        : { data: [], meta: meta(true) };
    };
    postEntry = vi.fn(() => ({
      data: { entries: [], ticket: { ...detail, version: 5 } },
    }));
    await render('/tickets/all/t-1');
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: new RegExp(detail.title),
    });
    await waitFor(() => expect(getsOf('tickets/t-1/translations')).toBe(1));
    const composer = await openComposer();
    await userEvent.type(within(composer).getByRole('textbox'), 'Fixed.');
    await userEvent.keyboard('{Meta>}{Enter}{/Meta}');
    await waitFor(() => expect(postEntry).toHaveBeenCalled());
    // Read again after the reply, which says translating is on: the title offers it.
    await waitFor(() =>
      expect(getsOf('tickets/t-1/translations')).toBeGreaterThan(1),
    );
    expect(
      await within(heading).findByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    ).toBeInTheDocument();
    // The read from before the reply answers at last, and changes nothing.
    first.release();
    await settle();
    expect(
      within(heading).getByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    ).toBeInTheDocument();
  });

  it('says in the list’s column when the tickets beside a ticket could not be read, and reads them again there', async () => {
    let failing = true;
    const rows = listAnswer;
    listAnswer = (call) => (failing ? apiError(500) : rows(call));
    await render('/tickets/all/t-1');
    expect(
      await screen.findByText('The console is', { exact: false }),
    ).toBeInTheDocument();
    // In the column the list keeps beside the ticket, in place of its placeholder rows.
    const column = (
      await screen.findByText(enUS.support.error.requestFailed)
    ).closest<HTMLElement>('[role="alert"]')!.parentElement!.parentElement!;
    expect(within(column).queryByRole('status')).not.toBeInTheDocument();
    failing = false;
    await userEvent.click(
      within(column).getByRole('button', { name: 'Retry' }),
    );
    expect(await within(column).findByText(summary.title)).toBeInTheDocument();
    expect(
      screen.queryByText(enUS.support.error.requestFailed),
    ).not.toBeInTheDocument();
  });

  it('translates a ticket’s title only when asked, by itself', async () => {
    let asked = false;
    detailAnswer = () => ({
      data: { ...detail, title: 'The console stays blank after signing in' },
    });
    translationsAnswer = () => ({
      data: asked
        ? [
            {
              sourceKey: 'title',
              targetLanguage: 'zh-CN',
              state: 'ready',
              language: 'en',
              title: null,
              text: '登录后控制台一片空白',
            },
          ]
        : [],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'en-US',
        customerLanguageSource: 'detected',
      },
    });
    const translate = vi.fn(() => {
      asked = true;
      return { data: { sourceKey: 'title', state: 'pending' } };
    });
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'POST' && call.path === 'tickets/t-1/translations/title'
        ? translate()
        : answer?.(call),
    );
    await render('/tickets/all/t-1');
    // After the title, the languages to choose from, as a message's beside its More button.
    const heading = (
      await screen.findByText('The console stays blank after signing in')
    ).closest('h1')!;
    // Once the timeline is read, with which the translations are read.
    const translateTitle = await within(heading).findByRole('button', {
      name: enUS.tickets.translation.translate,
    });
    await userEvent.click(translateTitle);
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Chinese \(Simplified\)/ }),
    );
    expect(translate).toHaveBeenCalledTimes(1);
    // Laid out as a message's translation: where it came from on a line of its own, the translation under it.
    expect(await screen.findByText('登录后控制台一片空白')).toBeInTheDocument();
    expect(
      screen.getByText(/^Translated from English into .*Chinese/),
    ).toBeInTheDocument();
  });

  it("keeps a phone's title and message translating in their More menus, the title's beside editing it", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === '(max-width: 767px)',
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      translationsAnswer = () => ({
        data: [],
        meta: {
          enabled: true,
          teamLanguage: 'zh-CN',
          customerLanguage: 'en-US',
          customerLanguageSource: 'detected',
        },
      });
      const asked: string[] = [];
      const answer = api.getMockImplementation();
      api.mockImplementation((call: ApiCall) => {
        const key = /^tickets\/t-1\/translations\/(.+)$/u.exec(call.path)?.[1];
        if (call.method === 'POST' && key) {
          asked.push(key);
          return { data: { sourceKey: key, state: 'pending' } };
        }
        return answer?.(call);
      });
      entriesAnswer = () => ({
        ...entries,
        data: [
          ...entries.data,
          {
            id: 'e-said',
            ticketId: 't-1',
            at: '2026-10-29T09:30:00.000Z',
            type: 'customerMessage',
            actorType: 'customer',
            actorId: 'p-1',
            actor: { id: 'p-1', name: 'Li Lei' },
            content: 'Still broken after the restart.',
            action: null,
            changes: null,
            customerVisible: true,
          },
        ],
      });
      await render('/tickets/all/t-1');
      const chooseChinese = async (menu: HTMLElement) => {
        await userEvent.click(menu);
        await userEvent.click(
          await screen.findByRole('menuitem', {
            name: enUS.tickets.translation.translate,
          }),
        );
        await userEvent.click(
          await screen.findByRole('menuitem', {
            name: /Chinese \(Simplified\)/,
          }),
        );
      };

      // The title: one More menu, translating and editing it, no icons of their own.
      const heading = (await screen.findByRole('heading', {
        level: 1,
        name: detail.title,
      }))!;
      await waitFor(() =>
        expect(
          within(heading).getByRole('button', {
            name: enUS.tickets.detail.titleMore,
          }),
        ).toBeInTheDocument(),
      );
      expect(
        within(heading).queryByRole('button', {
          name: enUS.tickets.translation.translate,
        }),
      ).toBeNull();
      const titleMenu = within(heading).getByRole('button', {
        name: enUS.tickets.detail.titleMore,
      });
      await userEvent.click(titleMenu);
      expect(
        await screen.findByRole('menuitem', {
          name: enUS.tickets.detail.editTitle,
        }),
      ).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
      await chooseChinese(titleMenu);
      await waitFor(() => expect(asked).toEqual(['title']));

      // A message: its More menu holds the languages, with no translate icon beside it.
      const message = (
        await screen.findByText('Still broken after the restart.')
      ).closest('article')!;
      expect(
        within(message).queryByRole('button', {
          name: enUS.tickets.translation.translate,
        }),
      ).toBeNull();
      await chooseChinese(
        within(message).getByRole('button', {
          name: enUS.tickets.timeline.more,
        }),
      );
      await waitFor(() => expect(asked).toEqual(['title', 'e-said']));
    } finally {
      window.matchMedia = original;
    }
  });

  it('marks a reply on a ticket the customer reads in the portal with the portal, as their own messages are', async () => {
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          ...entries.data[0],
          id: 'e-reply',
          type: 'reply',
          content: 'We are on it',
          action: null,
          changes: null,
          customerVisible: true,
        },
      ],
    });
    await render('/tickets/all/t-1');
    const reply = (await screen.findByText('We are on it')).closest('article')!;
    expect(
      within(reply).getByRole('img', {
        name: enUS.tickets.sourceHint.replace(
          '{{name}}',
          enUS.tickets.source.portal,
        ),
      }),
    ).toBeInTheDocument();
  });

  it('says between the name and the time that the customer agent sent a reply, or that a colleague used its draft, as written or edited', async () => {
    const base = {
      ...entries.data[0],
      type: 'reply',
      action: null,
      changes: null,
      customerVisible: true,
      viaAgent: true,
      agentCapability: 'reply',
      trigger: 'customerMessage',
      agentEdited: false,
      agentName: null,
    };
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          ...base,
          id: 'e-auto',
          actorType: 'agent',
          actorId: null,
          actor: null,
          content: 'Sent by itself',
          agentRunId: 'run-auto',
          agentName: 'NocoBase Support',
        },
        {
          ...base,
          id: 'e-used',
          content: 'Sent as drafted',
          agentRunId: 'run-used',
        },
        {
          ...base,
          id: 'e-edited',
          content: 'Sent edited',
          agentRunId: 'run-edited',
          agentEdited: true,
        },
      ],
    });
    await render('/tickets/all/t-1');
    const articleOf = async (text: string) =>
      (await screen.findByText(text)).closest('article')!;
    const link = (article: HTMLElement, name: string) =>
      within(article).getByRole('link', {
        name: `${enUS.agentSource.view}: ${name}`,
      });
    const header = (article: HTMLElement) =>
      article.querySelector('header')!.textContent ?? '';
    // Sent by itself: under the name Agent settings give it, its mark for an avatar, "Automatic reply" opening its
    // process, between the name and the time.
    const auto = await articleOf('Sent by itself');
    expect(header(auto)).toMatch(
      // Then the time, in whatever words its age gives it (a clock time, Yesterday, Last month).
      new RegExp(`^NocoBase Support${enUS.tickets.activity.autoReply}\\S`, 'u'),
    );
    expect(auto.parentElement!.querySelector('.lucide-bot')).not.toBeNull();
    expect(
      link(auto, enUS.tickets.activity.autoReply).getAttribute('href'),
    ).toContain('agent-runs/run-auto');
    // What started it is not said beside it any more, nor the old marks.
    for (const words of [
      enUS.agentSource.customerMessage,
      enUS.tickets.activity.sentByAgent,
      enUS.tickets.activity.draftedByAgent,
    ])
      expect(within(auto).queryByText(words)).toBeNull();
    // Sent by a colleague from its draft: theirs, saying they used it, or edited it first.
    const used = await articleOf('Sent as drafted');
    expect(used.parentElement!.querySelector('.lucide-bot')).toBeNull();
    expect(header(used)).toContain(
      enUS.tickets.activity.autoReplyUsed.replace(
        '{{reply}}',
        enUS.tickets.activity.autoReplyInSentence,
      ),
    );
    expect(
      link(used, enUS.tickets.activity.autoReplyInSentence).getAttribute(
        'href',
      ),
    ).toContain('agent-runs/run-used');
    expect(header(await articleOf('Sent edited'))).toContain(
      enUS.tickets.activity.autoReplyEdited.replace(
        '{{reply}}',
        enUS.tickets.activity.autoReplyInSentence,
      ),
    );
  });

  it('lets a colleague mark wrong, from its More menu, a reply the automatic reply sent by itself, says so once marked, and takes the mark back', async () => {
    const base = {
      ...entries.data[0],
      type: 'reply',
      action: null,
      changes: null,
      customerVisible: true,
      viaAgent: true,
      agentCapability: 'reply',
      trigger: 'customerMessage',
      agentEdited: false,
      agentName: null,
    };
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          ...base,
          id: 'e-auto',
          actorType: 'agent',
          actorId: null,
          actor: null,
          content: 'Sent by itself',
          agentRunId: 'run-auto',
          agentFlag: 'open',
        },
        {
          ...base,
          id: 'e-used',
          content: 'Sent as drafted',
          agentRunId: 'run-used',
          agentFlag: null,
        },
      ],
    });
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'POST' &&
      call.path === 'tickets/t-1/agentReplies/run-auto/flag'
        ? { data: { flagged: true } }
        : call.method === 'DELETE' &&
            call.path === 'tickets/t-1/agentReplies/run-auto/flag'
          ? { data: { unflagged: true } }
          : answer?.(call),
    );
    await render('/tickets/all/t-1');
    const user = userEvent.setup();
    const menuOf = async (text: string) => {
      const article = (await screen.findByText(text)).closest('article')!;
      await user.click(
        within(article).getByRole('button', {
          name: enUS.tickets.timeline.more,
        }),
      );
      return article;
    };
    // A colleague's reply sent from its draft is theirs: nothing to mark.
    await menuOf('Sent as drafted');
    expect(
      screen.queryByRole('menuitem', { name: enUS.tickets.timeline.flag }),
    ).toBeNull();
    await user.keyboard('{Escape}');
    const auto = await menuOf('Sent by itself');
    await user.click(
      await screen.findByRole('menuitem', { name: enUS.tickets.timeline.flag }),
    );
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'POST' &&
          call.path === 'tickets/t-1/agentReplies/run-auto/flag',
      ),
    ).toBe(true);
    expect(
      await within(auto).findByText(enUS.tickets.timeline.flaggedMark),
    ).toBeTruthy();
    // Marked, it offers taking the mark back in its place.
    await user.click(
      within(auto).getByRole('button', { name: enUS.tickets.timeline.more }),
    );
    expect(
      screen.queryByRole('menuitem', { name: enUS.tickets.timeline.flag }),
    ).toBeNull();
    await user.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.timeline.unflag,
      }),
    );
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.method === 'DELETE' &&
          call.path === 'tickets/t-1/agentReplies/run-auto/flag',
      ),
    ).toBe(true);
    await waitFor(() =>
      expect(
        within(auto).queryByText(enUS.tickets.timeline.flaggedMark),
      ).toBeNull(),
    );
  });

  it('tells the colleague in passing when a message they asked to have translated needed none, and leaves nothing under it', async () => {
    let asked = false;
    translationsAnswer = () => ({
      data: [
        ...(asked
          ? [
              {
                sourceKey: 'e-asked',
                targetLanguage: 'zh-CN',
                state: 'ready',
                trigger: 'person',
                language: 'zh-CN',
                title: null,
                text: null,
              },
            ]
          : []),
        {
          sourceKey: 'e-before',
          targetLanguage: 'zh-CN',
          state: 'ready',
          trigger: 'customerMessage',
          language: 'zh-CN',
          title: null,
          text: null,
        },
      ],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'zh-CN',
        customerLanguageSource: 'detected',
      },
    });
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) => {
      if (
        call.method === 'POST' &&
        call.path === 'tickets/t-1/translations/e-asked'
      ) {
        asked = true;
        return { data: { sourceKey: 'e-asked', state: 'pending' } };
      }
      return answer?.(call);
    });
    const said = (id: string, content: string) => ({
      id,
      ticketId: 't-1',
      at: '2026-10-29T09:30:00.000Z',
      type: 'customerMessage',
      actorType: 'customer',
      actorId: 'p-1',
      actor: { id: 'p-1', name: 'Li Lei' },
      content,
      action: null,
      changes: null,
      customerVisible: true,
    });
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        said('e-asked', '导出还是失败。'),
        said('e-before', '谢谢，已经好了。'),
      ],
    });
    await render('/tickets/all/t-1');
    const message = (await screen.findByText('导出还是失败。')).closest(
      'article',
    )!;
    // Nothing said of the one translated by itself before.
    expect(screen.queryByText(/nothing to translate/)).toBeNull();
    await userEvent.click(
      await within(message).findByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Chinese \(Simplified\)/ }),
    );
    expect(
      await screen.findByText(
        /Already in Chinese \(Simplified\): nothing to translate/,
      ),
    ).toBeInTheDocument();
    expect(within(message).queryByText(/nothing to translate/)).toBeNull();
    localStorage.clear();
  });

  it('leaves what an agent sent as it was when a public demo refuses to translate it, the demo saying so itself', async () => {
    translationsAnswer = () => ({
      data: [],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'en',
        customerLanguageSource: 'detected',
      },
    });
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) => {
      if (
        call.method === 'POST' &&
        call.path === 'tickets/t-1/textTranslations'
      )
        return apiError(400, 'DEMO_READ_ONLY', { domain: 'demoMode' });
      return answer?.(call);
    });
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          id: 'e-agent',
          ticketId: 't-1',
          at: '2026-10-29T09:40:00.000Z',
          type: 'reply',
          actorType: 'agent',
          actorId: null,
          actor: { id: 'agent', name: 'Agent' },
          content: 'Please clear the browser cache and try again.',
          action: null,
          changes: null,
          customerVisible: true,
        },
      ],
    });
    await render('/tickets/all/t-1');
    const reply = (
      await screen.findByText('Please clear the browser cache and try again.')
    ).closest('article')!;
    await userEvent.click(
      await within(reply).findByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Chinese \(Simplified\)/ }),
    );
    // Back as it was, ready to ask again; not marked as failed.
    expect(
      await within(reply).findByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    ).toBeInTheDocument();
    expect(
      within(reply).queryByText(enUS.tickets.translation.failed),
    ).toBeNull();
    expect(
      within(reply).queryByText(enUS.tickets.translation.pending),
    ).toBeNull();
  });

  it('translates what an agent sent the customer for a colleague to read, keeping it for everyone', async () => {
    translationsAnswer = () => ({
      data: [],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'en',
        customerLanguageSource: 'detected',
      },
    });
    const asked = vi.fn((_json: unknown) => ({
      data: { runId: 'tr-1', text: '请清除浏览器缓存后重试。', kept: false },
    }));
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'POST' && call.path === 'tickets/t-1/textTranslations'
        ? asked(call.json)
        : answer?.(call),
    );
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          id: 'e-agent',
          ticketId: 't-1',
          at: '2026-10-29T09:40:00.000Z',
          type: 'reply',
          actorType: 'agent',
          actorId: null,
          actor: { id: 'agent', name: 'Agent' },
          content: 'Please clear the browser cache and try again.',
          action: null,
          changes: null,
          customerVisible: true,
        },
      ],
    });
    await render('/tickets/all/t-1');
    const reply = (
      await screen.findByText('Please clear the browser cache and try again.')
    ).closest('article')!;
    await userEvent.click(
      await within(reply).findByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Chinese \(Simplified\)/ }),
    );
    expect(
      await within(reply).findByText('请清除浏览器缓存后重试。'),
    ).toBeInTheDocument();
    // From the language the words are in, told with no model.
    expect(
      within(reply).getByText(
        /Translated from English into Chinese \(Simplified\)/,
      ),
    ).toBeInTheDocument();
    expect(asked).toHaveBeenCalledWith({
      text: 'Please clear the browser cache and try again.',
      language: 'zh-CN',
    });
    // Into the language it is plainly in already: said in passing, the model not asked.
    await userEvent.click(
      within(reply).getByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'English' }),
    );
    expect(
      await screen.findByText('Already in English: nothing to translate.'),
    ).toBeInTheDocument();
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('puts the summary at the timeline’s foot, and looking into the ticket again on the investigation’s note, or in the ticket’s menu before there is one', async () => {
    const investigationOf = (noteEntryId: string | null) => ({
      state: noteEntryId ? 'ready' : 'none',
      runId: noteEntryId ? 'run-i' : null,
      at: noteEntryId ? '2026-10-29T09:30:00.000Z' : null,
      sources: [],
      stale: false,
      failure: null,
      on: true,
      noteEntryId,
    });
    let investigation = investigationOf('e-note');
    const answer = api.getMockImplementation()!;
    api.mockImplementation((call: ApiCall) => {
      if (call.path === 'tickets/t-1/agentInsights')
        return {
          data: {
            enabled: true,
            summary: {
              state: 'ready',
              text: 'The customer cannot sign in. Next: ask for the error.',
              at: '2026-10-29T09:40:00.000Z',
              runId: 'run-s',
            },
            triagePending: false,
            customerReply: null,
            investigation,
          },
        };
      if (
        call.method === 'POST' &&
        call.path === 'tickets/t-1/agentInvestigation'
      )
        return { data: { queued: true } };
      return answer(call);
    });
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          ...entries.data[0],
          id: 'e-note',
          type: 'note',
          actorType: 'agent',
          actorId: null,
          actor: null,
          content: '### Conclusion\nCookies are blocked inside the frame.',
          action: null,
          changes: null,
          customerVisible: false,
          viaAgent: true,
          agentRunId: 'run-i',
          agentCapability: 'investigation',
        },
      ],
    });
    try {
      await render('/tickets/all/t-1');
      const timeline = await screen.findByRole('region', {
        name: enUS.tickets.timeline.label,
      });
      const summary = await within(timeline).findByRole('region', {
        name: enUS.ticketAgent.summary,
      });
      // After the newest entry.
      expect(
        timeline.querySelector('ol')!.compareDocumentPosition(summary) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      // Looking into the ticket again is not the summary's, nor a card's of the side column: it is on the note.
      expect(
        within(summary).queryByRole('button', {
          name: enUS.ticketAgent.investigateTicket,
        }),
      ).toBeNull();
      expect(
        screen.queryByRole('region', {
          name: enUS.ticketAgent.investigation.name,
        }),
      ).toBeNull();
      const note = (
        await screen.findByText('Cookies are blocked inside the frame.')
      ).closest('article')!;
      // After the note's time, as a summary is written again.
      const again = await within(note).findByRole('button', {
        name: enUS.ticketAgent.investigateAgain,
      });
      expect(again.closest('header')).not.toBeNull();
      await userEvent.click(again);
      await waitFor(() =>
        expect(
          api.mock.calls.some(
            ([call]) =>
              call.method === 'POST' &&
              call.path === 'tickets/t-1/agentInvestigation',
          ),
        ).toBe(true),
      );
    } finally {
      api.mockImplementation(answer);
    }
    cleanup();

    // Nobody looked into it yet: the ticket's More menu offers it.
    investigation = investigationOf(null);
    entriesAnswer = () => entries;
    api.mockImplementation((call: ApiCall) =>
      call.path === 'tickets/t-1/agentInsights'
        ? {
            data: {
              enabled: true,
              summary: { state: 'none', text: null, at: null },
              triagePending: false,
              customerReply: null,
              investigation,
            },
          }
        : answer(call),
    );
    try {
      await render('/tickets/all/t-1');
      await screen.findByRole('region', { name: enUS.ticketAgent.summary });
      await userEvent.click(
        screen.getAllByRole('button', {
          name: enUS.support.actions.moreActions,
        })[0]!,
      );
      expect(
        await screen.findByRole('menuitem', {
          name: enUS.ticketAgent.investigateTicket,
        }),
      ).toBeTruthy();
    } finally {
      api.mockImplementation(answer);
    }
  });

  it('offers translating the summary and a group of the same problem, as a message, the translation under each', async () => {
    translationsAnswer = () => ({
      data: [],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'en',
        customerLanguageSource: 'detected',
      },
    });
    const asked = vi.fn((json: { text: string }) => ({
      data: {
        text: json.text.startsWith('客户')
          ? 'The customer cannot sign in.'
          : 'Login fails\n\nThey all fail at sign-in.',
        kept: false,
      },
    }));
    const answer = api.getMockImplementation()!;
    api.mockImplementation((call: ApiCall) => {
      if (
        call.method === 'POST' &&
        call.path === 'tickets/t-1/textTranslations'
      )
        return asked(call.json as { text: string });
      if (call.path === 'tickets/t-1/agentInsights')
        return {
          data: {
            enabled: true,
            summary: {
              state: 'ready',
              text: '客户无法登录。',
              at: '2026-10-29T09:40:00.000Z',
              runId: 'run-s',
            },
            triagePending: false,
            customerReply: null,
            groups: [
              {
                suggestionId: 'g-1',
                runId: 'run-g',
                theme: '登录失败',
                reason: '都在登录时失败。',
                at: '2026-10-29T09:40:00.000Z',
                others: 1,
                tickets: [],
              },
            ],
          },
        };
      return answer(call);
    });
    try {
      await render('/tickets/all/t-1');
      const choose = async (within_: HTMLElement) => {
        await userEvent.click(
          await within(within_).findByRole('button', {
            name: enUS.tickets.translation.translate,
          }),
        );
        await userEvent.click(
          await screen.findByRole('menuitem', { name: 'English' }),
        );
      };
      const panel = await screen.findByRole('region', {
        name: enUS.ticketAgent.summary,
      });
      await within(panel).findByText('客户无法登录。');
      await choose(panel);
      expect(
        await within(panel).findByText('The customer cannot sign in.'),
      ).toBeInTheDocument();
      expect(asked).toHaveBeenCalledWith({
        text: '客户无法登录。',
        language: 'en-US',
      });
      // A group's theme and what its tickets share, translated together.
      const group = (await screen.findByText('都在登录时失败。')).closest(
        '[role=note]',
      ) as HTMLElement;
      await choose(group);
      expect(
        await within(group).findByText(/They all fail at sign-in\./),
      ).toBeInTheDocument();
      expect(asked).toHaveBeenCalledWith({
        text: '登录失败\n\n都在登录时失败。',
        language: 'en-US',
      });
    } finally {
      api.mockImplementation(answer);
    }
  });

  it('offers translating every reply, marking a reply’s original language as the original, which opens it', async () => {
    translationsAnswer = () => ({
      data: [],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'en',
        customerLanguageSource: 'detected',
      },
    });
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'POST' && call.path === 'tickets/t-1/textTranslations'
        ? { data: { runId: 'tr-2', text: 'Envíe los registros.', kept: false } }
        : answer?.(call),
    );
    const reply = (id: string, content: string, original?: object) => ({
      id,
      ticketId: 't-1',
      at: '2026-10-29T09:40:00.000Z',
      type: 'reply',
      actorType: 'person',
      actorId: 'u-2',
      actor: { id: 'u-2', name: 'Wang Siqi' },
      content,
      action: null,
      changes: null,
      customerVisible: true,
      ...(original ? { original } : {}),
    });
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        reply('e-own', 'Are both sites served over HTTPS?'),
        reply('e-sent', 'Please send the logs.', {
          content: '请把日志发过来。',
          language: 'zh-CN',
        }),
      ],
    });
    await render('/tickets/all/t-1');
    const own = (
      await screen.findByText('Are both sites served over HTTPS?')
    ).closest('article')!;
    expect(
      await within(own).findByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    ).toBeInTheDocument();
    const sent = screen.getByText('Please send the logs.').closest('article')!;
    // Its original folded away, until its language is chosen, marked as the original: shown with no model call.
    expect(
      within(sent).queryByText('请把日志发过来。'),
    ).not.toBeInTheDocument();
    // Nor is the bar to show it: it comes with choosing its language.
    expect(
      within(sent).queryByText(enUS.tickets.original.show),
    ).not.toBeInTheDocument();
    await userEvent.click(
      within(sent).getByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    );
    const chinese = await screen.findByRole('menuitem', {
      name: /Chinese \(Simplified\)/,
    });
    expect(
      within(chinese).getByText(enUS.tickets.translation.original),
    ).toBeInTheDocument();
    await userEvent.click(chinese);
    expect(
      await within(sent).findByText('请把日志发过来。'),
    ).toBeInTheDocument();
    // One of the two at a time: another language folds the original away, and the original the translation.
    await userEvent.click(
      within(sent).getByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Spanish/ }),
    );
    expect(
      await within(sent).findByText('Envíe los registros.'),
    ).toBeInTheDocument();
    expect(
      within(sent).queryByText('请把日志发过来。'),
    ).not.toBeInTheDocument();
    await userEvent.click(
      within(sent).getByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Chinese \(Simplified\)/ }),
    );
    expect(
      await within(sent).findByText('请把日志发过来。'),
    ).toBeInTheDocument();
    expect(
      within(sent).queryByText('Envíe los registros.'),
    ).not.toBeInTheDocument();
    // Hiding it takes the whole bar away again.
    await userEvent.click(
      within(sent).getByRole('button', { name: enUS.tickets.original.hide }),
    );
    expect(
      within(sent).queryByText('请把日志发过来。'),
    ).not.toBeInTheDocument();
  });

  it('offers translating a colleague’s internal note, as an agent’s', async () => {
    translationsAnswer = () => ({
      data: [],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'en',
        customerLanguageSource: 'detected',
      },
    });
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          id: 'e-note',
          ticketId: 't-1',
          at: '2026-10-29T09:40:00.000Z',
          type: 'note',
          actorType: 'person',
          actorId: 'u-2',
          actor: { id: 'u-2', name: 'Wang Siqi' },
          content: 'Looks like the proxy drops the cookie.',
          action: null,
          changes: null,
          customerVisible: false,
          editedAt: null,
          files: [],
        },
      ],
    });
    await render('/tickets/all/t-1');
    const note = (
      await screen.findByText('Looks like the proxy drops the cookie.')
    ).closest('article')!;
    expect(
      await within(note).findByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    ).toBeInTheDocument();
  });

  it('offers translating a message beside its More button, into the viewer’s interface language where it is in another', async () => {
    const asked = vi.fn((_path: string, _language?: string) => ({
      data: { state: 'pending' },
    }));
    translationsAnswer = () => ({
      data: [],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'zh-CN',
        customerLanguageSource: 'detected',
      },
    });
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'POST' &&
      call.path.startsWith('tickets/t-1/translations/')
        ? asked(call.path, call.query?.language as string | undefined)
        : answer?.(call),
    );
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          id: 'e-8',
          ticketId: 't-1',
          at: '2026-10-29T09:30:00.000Z',
          type: 'customerMessage',
          actorType: 'customer',
          actorId: 'p-1',
          actor: { id: 'p-1', name: 'Li Lei' },
          content: '页面还是打不开。',
          action: null,
          changes: null,
          customerVisible: true,
        },
      ],
    });
    // Read in English, the Chinese message is offered in English under it.
    viewer.language = 'en-US';
    const { unmount } = await render('/tickets/all/t-1');
    let message = (await screen.findByText('页面还是打不开。')).closest(
      'article',
    )!;
    // Read in English, the Chinese message offers the languages, English among them.
    await userEvent.click(
      await within(message).findByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    );
    expect(
      await screen.findByRole('menuitem', { name: 'English' }),
    ).toBeInTheDocument();
    unmount();
    // Read in Chinese, no language is offered by itself: Translate, beside its More button, opens the languages.
    viewer.language = 'zh-CN';
    await render('/tickets/all/t-1');
    message = (await screen.findByText('页面还是打不开。')).closest('article')!;
    expect(
      within(message).queryByRole('button', { name: /^Translate into/ }),
    ).toBeNull();
    await userEvent.click(
      await within(message).findByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'English' }),
    );
    expect(asked).toHaveBeenLastCalledWith(
      'tickets/t-1/translations/e-8',
      'en-US',
    );
    localStorage.clear();
  });

  it('translates a customer message only when asked, offering it under words in another language than the team’s', async () => {
    let asked: string | null = null;
    translationsAnswer = () => ({
      data: asked
        ? [
            {
              sourceKey: 'e-9',
              targetLanguage: asked,
              state: 'pending',
              language: null,
              title: null,
              text: null,
            },
          ]
        : [],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'en-US',
        customerLanguageSource: 'detected',
      },
    });
    const translate = vi.fn((language?: string) => {
      asked = language ?? 'zh-CN';
      return { data: { sourceKey: 'e-9', state: 'pending' } };
    });
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'POST' && call.path === 'tickets/t-1/translations/e-9'
        ? translate(call.query?.language)
        : answer?.(call),
    );
    const said = (id: string, content: string) => ({
      id,
      ticketId: 't-1',
      at: '2026-10-29T09:30:00.000Z',
      type: 'customerMessage',
      actorType: 'customer',
      actorId: 'p-1',
      actor: { id: 'p-1', name: 'Li Lei' },
      content,
      action: null,
      changes: null,
      customerVisible: true,
    });
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        said('e-8', '页面还是打不开。'),
        said('e-9', 'The page still does not open after the update.'),
      ],
    });
    await render('/tickets/all/t-1');
    const chinese = (await screen.findByText('页面还是打不开。')).closest(
      'article',
    )!;
    const english = screen
      .getByText('The page still does not open after the update.')
      .closest('article')!;
    // Each message offers Translate beside its More button, opening the languages to choose from.
    expect(
      await within(chinese).findByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    ).toBeInTheDocument();
    await userEvent.click(
      await within(english).findByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    );
    expect(translate).not.toHaveBeenCalled();
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Chinese \(Simplified\)/ }),
    );
    expect(translate).toHaveBeenCalledTimes(1);
    expect(translate).toHaveBeenLastCalledWith(undefined);
    expect(
      await within(english).findByText(enUS.tickets.translation.pending),
    ).toBeInTheDocument();
    localStorage.clear();
  });

  it('opens a customer message untranslated, shows it in a language it was already translated into with no model call, and translates it again on asking, keeping the earlier translation in view meanwhile', async () => {
    let state: 'ready' | 'pending' = 'ready';
    translationsAnswer = () => ({
      data: [
        {
          sourceKey: 'e-9',
          targetLanguage: 'zh-CN',
          state: 'ready',
          language: 'en',
          title: null,
          text: '还是坏的。',
        },
        // A colleague had it in Spanish: kept for everyone.
        {
          sourceKey: 'e-9',
          targetLanguage: 'es-ES',
          state,
          language: 'en',
          title: null,
          text: 'Sigue roto.',
        },
      ],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'en',
        customerLanguageSource: 'detected',
      },
    });
    const retried = vi.fn((_language?: unknown) => {
      state = 'pending';
      return { data: { sourceKey: 'e-9', state: 'pending' } };
    });
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'POST' && call.path === 'tickets/t-1/translations/e-9'
        ? retried(call.query?.language)
        : answer?.(call),
    );
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          id: 'e-9',
          ticketId: 't-1',
          at: '2026-10-29T09:30:00.000Z',
          type: 'customerMessage',
          actorType: 'customer',
          actorId: 'p-1',
          actor: { id: 'p-1', name: 'Li Lei' },
          content: 'Still broken.',
          action: null,
          changes: null,
          customerVisible: true,
        },
      ],
    });
    await render('/tickets/all/t-1');
    const message = (await screen.findByText('Still broken.')).closest(
      'article',
    )!;
    // Kept translations are not shown when the page opens: it reads as the customer wrote it until asked.
    await within(message).findByRole('button', {
      name: enUS.tickets.translation.translate,
    });
    expect(within(message).queryByText('还是坏的。')).not.toBeInTheDocument();
    // The languages stay beside its More button once it is translated.
    await userEvent.click(
      within(message).getByRole('button', {
        name: enUS.tickets.translation.translate,
      }),
    );
    // Spanish is marked as ready to read; choosing it shows it as kept, asking nothing.
    const spanish = await screen.findByRole('menuitem', { name: /Spanish/ });
    expect(
      within(spanish).getByText(enUS.tickets.translation.translated),
    ).toBeInTheDocument();
    await userEvent.click(spanish);
    expect(await within(message).findByText('Sigue roto.')).toBeInTheDocument();
    expect(
      within(message).getByText(/Translated from English into Spanish/),
    ).toBeInTheDocument();
    expect(retried).not.toHaveBeenCalled();
    await userEvent.click(
      within(message).getByRole('button', {
        name: enUS.tickets.translation.retry,
      }),
    );
    expect(retried).toHaveBeenCalledTimes(1);
    expect(retried).toHaveBeenLastCalledWith('es-ES');
    // On its way: said so, the earlier translation still there, and not offered twice.
    expect(
      await within(message).findByText(enUS.tickets.translation.pending),
    ).toBeInTheDocument();
    expect(within(message).getByText('Sigue roto.')).toBeInTheDocument();
    expect(
      within(message).queryByRole('button', {
        name: enUS.tickets.translation.retry,
      }),
    ).not.toBeInTheDocument();
    // The choice is this browser's, and would carry to the next test.
    localStorage.clear();
  });

  it('says beside a group ticket’s replies where each was written or sent, and lists files left out', async () => {
    detailAnswer = () => ({ data: { ...detail, source: 'feishu' } });
    const reply = (id: string, content: string) => ({
      id,
      ticketId: 't-1',
      at: '2026-10-29T09:30:00.000Z',
      type: 'reply',
      actorType: 'person',
      actorId: 'u-feishu',
      actor: { id: 'u-feishu', name: 'Feishu' },
      content,
      action: null,
      changes: null,
      customerVisible: true,
    });
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        reply('e-there', 'Looking at it now'),
        reply('e-here', 'Please restart the printer'),
        {
          id: 'e-files',
          ticketId: 't-1',
          at: '2026-10-29T09:40:00.000Z',
          type: 'customerMessage',
          actorType: 'customer',
          actorId: null,
          content: 'Here is the log',
          action: null,
          changes: null,
          customerVisible: true,
        },
      ],
    });
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'GET' && call.path === 'tickets/t-1/imThread'
        ? {
            data: {
              group: { name: 'Acme support' },
              replyWindowUntil: null,
              replyWindowOpen: null,
              replyWindowHours: null,
              replyMessagesLeft: null,
              deliveries: [
                {
                  id: 'd-1',
                  kind: 'reply',
                  entryId: 'e-here',
                  state: 'sent',
                  attempts: 1,
                  error: null,
                  createdAt: '2026-10-29T09:30:00.000Z',
                  sentAt: '2026-10-29T09:30:01.000Z',
                  text: null,
                },
              ],
              bot: 'Support Bot',
              colleagues: [{ entryId: 'e-there', name: 'Zhang San' }],
              refusedFiles: [
                {
                  entryId: 'e-files',
                  files: [{ name: 'setup.exe', reason: 'FILE_TYPE_BLOCKED' }],
                },
              ],
            },
          }
        : answer?.(call),
    );
    await render('/tickets/all/t-1');

    // Written in the group: by the colleague the channel names, said to be from there.
    const there = (await screen.findByText('Looking at it now')).closest(
      'article',
    )!;
    expect(await within(there).findByText('Zhang San')).toBeVisible();
    expect(within(there).getByText('Replied in Feishu')).toBeVisible();
    // Sent from here: that it went to the group, from which bot.
    const here = (
      await screen.findByText('Please restart the printer')
    ).closest('article')!;
    expect(
      await within(here).findByText(
        `Support Bot · ${enUS.imChannel.ackStatus.sent}`,
      ),
    ).toBeVisible();
    // A file the ticket did not take is named under its message, with why.
    const files = (await screen.findByText('Here is the log')).closest(
      'article',
    )!;
    expect(
      await within(files).findByText(/setup\.exe \(file type not allowed\)/u),
    ).toBeVisible();
  });

  it('sends a group reply that failed again from beside it', async () => {
    detailAnswer = () => ({ data: { ...detail, source: 'feishu' } });
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          id: 'e-failed',
          ticketId: 't-1',
          at: '2026-10-29T09:30:00.000Z',
          type: 'reply',
          actorType: 'person',
          actorId: agent.id,
          content: 'Try this',
          action: null,
          changes: null,
          customerVisible: true,
        },
      ],
    });
    const retried = vi.fn(() => new Response(null, { status: 204 }));
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'GET' && call.path === 'tickets/t-1/imThread'
        ? {
            data: {
              group: { name: 'Acme support' },
              closed: false,
              replyWindowUntil: null,
              replyWindowOpen: null,
              deliveries: [
                {
                  id: 'd-9',
                  kind: 'reply',
                  entryId: 'e-failed',
                  state: 'failed',
                  attempts: 5,
                  error: '230002',
                  createdAt: '2026-10-29T09:30:00.000Z',
                  sentAt: null,
                  text: null,
                },
              ],
              bot: null,
              colleagues: [],
              refusedFiles: [],
            },
          }
        : call.method === 'POST' &&
            call.path === 'tickets/t-1/imThread/deliveries/d-9/retry'
          ? retried()
          : answer?.(call),
    );
    await render('/tickets/all/t-1');
    const reply = (await screen.findByText('Try this')).closest('article')!;
    await userEvent.click(
      await within(reply).findByRole('button', {
        name: enUS.imChannel.panel.retry,
      }),
    );
    await waitFor(() => expect(retried).toHaveBeenCalledOnce());
  });

  it('takes no reply while the ticket’s Feishu topic is closed, and says why a reply did not go', async () => {
    detailAnswer = () => ({
      data: { ...detail, source: 'feishu', portalVisible: false },
    });
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          id: 'e-closed',
          ticketId: 't-1',
          at: '2026-10-29T09:30:00.000Z',
          type: 'reply',
          actorType: 'person',
          actorId: agent.id,
          content: 'Still there?',
          action: null,
          changes: null,
          customerVisible: true,
        },
      ],
    });
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'GET' && call.path === 'tickets/t-1/imThread'
        ? {
            data: {
              group: { name: 'Acme support' },
              closed: true,
              replyWindowUntil: null,
              replyWindowOpen: null,
              replyWindowHours: null,
              replyMessagesLeft: null,
              deliveries: [
                {
                  id: 'd-1',
                  kind: 'reply',
                  entryId: 'e-closed',
                  state: 'failed',
                  attempts: 1,
                  error: 'TOPIC_CLOSED',
                  createdAt: '2026-10-29T09:30:00.000Z',
                  sentAt: null,
                  text: null,
                },
              ],
              bot: null,
              colleagues: [],
              refusedFiles: [],
            },
          }
        : answer?.(call),
    );
    await render('/tickets/all/t-1');
    const reply = (await screen.findByText('Still there?')).closest('article')!;
    expect(
      await within(reply).findByText(enUS.imChannel.replyMark.topicClosed),
    ).toBeVisible();
    const composer = await screen.findByRole('region', {
      name: enUS.tickets.composer.label,
    });
    await waitFor(() =>
      expect(
        within(composer).getByRole('tab', {
          name: enUS.tickets.composer.modes.reply,
        }),
      ).toBeDisabled(),
    );
  });

  it('takes no reply on a ticket whose group was removed, and says why', async () => {
    detailAnswer = () => ({
      data: { ...detail, source: 'feishu', portalVisible: false },
    });
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'GET' && call.path === 'tickets/t-1/imThread'
        ? {
            data: {
              group: null,
              replyWindowUntil: null,
              replyWindowOpen: null,
              replyWindowHours: null,
              replyMessagesLeft: null,
              deliveries: [],
              bot: null,
              colleagues: [],
              refusedFiles: [],
            },
          }
        : answer?.(call),
    );
    await render('/tickets/all/t-1');
    const composer = await screen.findByRole('region', {
      name: enUS.tickets.composer.label,
    });
    await waitFor(() =>
      expect(
        within(composer).getByRole('tab', {
          name: enUS.tickets.composer.modes.reply,
        }),
      ).toBeDisabled(),
    );
    // The channel's mark at the top says the group is gone under the pointer, and the properties write it out.
    expect(
      await screen.findByRole('img', {
        name: new RegExp(`· ${enUS.imChannel.groupRemoved}$`, 'u'),
      }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(enUS.imChannel.groupRemoved),
    ).toBeInTheDocument();
  });

  it("shows a ticket made from a mail once, as the contact's message with its files", async () => {
    const body = 'Login fails since this morning.';
    detailAnswer = () => ({
      data: { ...detail, source: 'email', description: body },
    });
    entriesAnswer = () => ({
      ...entries,
      data: [
        {
          id: 'e-mail',
          ticketId: 't-1',
          at: '2026-10-29T08:00:00.000Z',
          // Mail has no account behind it: no actor.
          type: 'customerMessage',
          actorType: 'customer',
          actorId: null,
          actor: null,
          content: body,
          action: null,
          changes: null,
          customerVisible: true,
        },
      ],
    });
    await render('/tickets/all/t-1');

    // Once, not as the description and again as the message.
    await waitFor(() => expect(screen.getAllByText(body)).toHaveLength(1));
    const message = screen.getByText(body).closest('article')!;
    expect(message).toHaveAttribute(
      'aria-label',
      enUS.tickets.timeline.customerMessage,
    );
    // Named by the ticket's contact rather than "someone".
    expect(within(message).getByRole('banner')).toHaveTextContent(/^Li Lei/u);
  });

  it('says how each customer message came, and what the web form said over its words', async () => {
    detailAnswer = () => ({
      data: {
        ...detail,
        source: 'form',
        form: { name: 'Peipei', email: 'pei@acme.test', company: 'ABC Inc' },
      },
    });
    entriesAnswer = () => ({
      ...entries,
      data: [
        {
          id: 'e-mail',
          ticketId: 't-1',
          at: '2026-10-29T09:00:00.000Z',
          type: 'customerMessage',
          actorType: 'customer',
          actorId: null,
          actor: null,
          content: 'Quite urgent, please.',
          action: null,
          changes: null,
          customerVisible: true,
          channel: 'email',
        },
      ],
    });
    await render('/tickets/all/t-1');

    const opening = (await screen.findByText(/The console is/u)).closest(
      'article',
    )!;
    // The form's own words: who filled it in, as they wrote it.
    expect(within(opening).getByText('pei@acme.test')).toBeInTheDocument();
    expect(within(opening).getByText('ABC Inc')).toBeInTheDocument();
    // Each says the way it came by its channel's mark alone, named under the pointer.
    const channelMark = (source: 'form' | 'email') =>
      ({
        name: enUS.tickets.sourceHint.replace(
          '{{name}}',
          enUS.tickets.source[source],
        ),
      }) as const;
    expect(
      within(opening).getByRole('img', channelMark('form')),
    ).toBeInTheDocument();
    expect(within(opening).queryByText(enUS.tickets.source.form)).toBeNull();
    const mail = screen.getByText('Quite urgent, please.').closest('article')!;
    expect(
      within(mail).getByRole('img', channelMark('email')),
    ).toBeInTheDocument();
    expect(within(mail).queryByText(enUS.tickets.source.email)).toBeNull();
  });

  const createdBy = (actorType: 'customer' | 'person') => ({
    id: 'e-created',
    ticketId: 't-1',
    at: '2026-10-29T08:00:00.000Z',
    type: 'activity',
    actorType,
    actorId: 'p-1',
    actor: { id: 'p-1', name: 'Li Lei' },
    content: null,
    action: 'created',
    changes: [],
    customerVisible: false,
  });
  const createdLine = (actor: string) =>
    enUS.tickets.activity.created.replace('{{actor}}', actor);

  it("drops the created line under a customer's own description, and keeps a colleague's", async () => {
    entriesAnswer = () => ({ ...entries, data: [createdBy('customer')] });
    const customerLine = createdLine(
      enUS.tickets.activity.customerActor.replace('{{name}}', 'Li Lei'),
    );
    const page = await render('/tickets/all/t-1');
    await screen.findByRole('article', {
      name: enUS.tickets.timeline.description,
    });
    expect(screen.queryByText(customerLine, { exact: false })).toBeNull();
    page.unmount();

    entriesAnswer = () => ({ ...entries, data: [createdBy('person')] });
    await render('/tickets/all/t-1');
    const line = await screen.findByText(createdLine('Li Lei'), {
      exact: false,
    });
    expect(line).toBeInTheDocument();
    // Above the description: the ticket is created, then speaks.
    expect(
      line.compareDocumentPosition(screen.getByText(/The console is/u)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("drops a customer's created line when their own message opens the ticket", async () => {
    // A mail repeating the description opens the ticket in its place; it already says who wrote and when.
    entriesAnswer = () => ({
      ...entries,
      data: [
        createdBy('customer'),
        {
          id: 'e-mail',
          ticketId: 't-1',
          at: '2026-10-29T08:00:00.000Z',
          type: 'customerMessage',
          actorType: 'customer',
          actorId: null,
          actor: null,
          content: detail.description,
          action: null,
          changes: null,
          customerVisible: true,
          channel: 'email',
        },
      ],
    });
    await render('/tickets/all/t-1');
    await screen.findByRole('article', {
      name: enUS.tickets.timeline.customerMessage,
    });
    expect(
      screen.queryByText(
        createdLine(
          enUS.tickets.activity.customerActor.replace('{{name}}', 'Li Lei'),
        ),
        { exact: false },
      ),
    ).toBeNull();
  });

  it('keeps the created line when no description says it', async () => {
    detailAnswer = () => ({
      data: { ...detail, description: null, descriptionFiles: [] },
    });
    entriesAnswer = () => ({ ...entries, data: [createdBy('customer')] });
    await render('/tickets/all/t-1');
    expect(
      await screen.findByText(
        createdLine(
          enUS.tickets.activity.customerActor.replace('{{name}}', 'Li Lei'),
        ),
        { exact: false },
      ),
    ).toBeInTheDocument();
  });

  it('shows the ticket, its translated history and its status actions', async () => {
    await render('/tickets/all/t-1');

    expect(
      await screen.findByRole('heading', { name: summary.title }),
    ).toBeInTheDocument();
    // The activity reads in words: who moved it, and an arrow from where to where, each status with its mark.
    const moved = (
      await screen.findByText('Agent One changed the status:')
    ).closest('p')!;
    expect(moved.textContent).toMatch(
      /Agent One changed the status:Waiting on customer→New/u,
    );
    expect(moved.querySelectorAll('svg')).toHaveLength(2);
    // The description comes first, labelled as such.
    expect(
      screen.getAllByRole('article', {
        name: enUS.tickets.timeline.description,
      }).length,
    ).toBeGreaterThan(0);
    // The status changes in its one list: no button changes it at a click.
    for (const name of ['pause', 'complete', 'reopen'] as const)
      expect(
        screen.queryByRole('button', { name: enUS.tickets.transitions[name] }),
      ).not.toBeInTheDocument();
  });

  it('moves a ticket by picking a sub-status from one list of them all', async () => {
    await render('/tickets/all/t-1');

    await userEvent.click(
      await screen.findByRole('combobox', {
        // The status beside the title names the status it is at: "Status: New".
        name: new RegExp(`^${enUS.tickets.fields.status}: `, 'u'),
      }),
    );
    const option = (name: string) => screen.findByRole('option', { name });
    expect(await option(enUS.tickets.substatus.new)).toBeInTheDocument();
    expect(
      screen.queryByText(enUS.tickets.status.paused),
    ).not.toBeInTheDocument();
    await userEvent.click(await option(enUS.tickets.substatus.waitingCustomer));

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'lifecycles/tickets/t-1/fire',
          json: expect.objectContaining({
            transition: 'pause',
            input: { substatusId: 's-wait' },
          }),
        }),
      ),
    );
  });

  it("lists the list's tickets beside the ticket, the open one marked, each opening in its place", async () => {
    listAnswer = () =>
      page([
        summary,
        {
          ...summary,
          id: 't-2',
          number: 1025,
          title: 'Export times out',
          ownerId: null,
          owner: null,
        },
      ]);
    await render('/tickets/all/t-1');

    const queue = await screen.findByRole('navigation', {
      name: enUS.tickets.title,
    });
    const open = await within(queue).findByRole('link', {
      current: 'page',
    });
    expect(open).toHaveTextContent(summary.title);
    // The number first in the row, in its short form, the company after a dot and the title below.
    expect(open).toHaveTextContent(`#1024·Acme`);
    expect(open).toHaveTextContent(summary.title);
    expect(open).toHaveTextContent(summary.tags[0]!.name);
    // Every row says who owns it, or that nobody does.
    expect(open).toHaveTextContent(summary.owner.name);
    const unowned = within(queue).getByRole('link', {
      name: /Export times out/u,
    });
    expect(unowned).toHaveTextContent(enUS.tickets.unassigned);
    expect(unowned).toHaveAttribute('href', '/tickets/all/t-2');
  });

  it('brings the open ticket into view in the list beside it, once', async () => {
    listAnswer = () =>
      page([
        summary,
        {
          ...summary,
          id: 't-2',
          number: 1025,
          title: 'Export times out',
        },
      ]);
    // jsdom lays nothing out and has no scrollIntoView: record what is brought into view instead.
    const shown: Element[] = [];
    const before = Object.getOwnPropertyDescriptor(
      Element.prototype,
      'scrollIntoView',
    );
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value(this: Element) {
        shown.push(this);
      },
    });
    try {
      await render('/tickets/all/t-2');
      const queue = await screen.findByRole('navigation', {
        name: enUS.tickets.title,
      });
      const open = await within(queue).findByRole('link', {
        current: 'page',
      });
      await waitFor(() => expect(shown).toContain(open));
      expect(shown.filter((element) => element === open)).toHaveLength(1);
    } finally {
      if (before)
        Object.defineProperty(Element.prototype, 'scrollIntoView', before);
      else
        delete (Element.prototype as { scrollIntoView?: unknown })
          .scrollIntoView;
    }
  });

  it('loads the list on until the open ticket is in it, when it sits beyond the first page', async () => {
    const first = Array.from({ length: 20 }, (_, i) => ({
      ...summary,
      id: `t-${i + 10}`,
      number: 2000 + i,
      title: `Ticket ${i}`,
    }));
    const pagesAsked: unknown[] = [];
    listAnswer = (call) => {
      pagesAsked.push(call.query?.page);
      return call.query?.page === '2'
        ? {
            data: [
              {
                ...summary,
                id: 't-2',
                number: 1025,
                title: 'Export times out',
              },
            ],
            meta: { page: 2, pageSize: 20, total: 21 },
          }
        : page(first, 21);
    };
    await render('/tickets/all/t-2');
    const queue = await screen.findByRole('navigation', {
      name: enUS.tickets.title,
    });
    // Opened from elsewhere, as from processed mail: the second page comes in without anyone asking.
    expect(
      await within(queue).findByRole('link', { current: 'page' }),
    ).toHaveTextContent('Export times out');
    expect(pagesAsked).toContain('2');
  });

  it('reads the open ticket and the list again at once when tickets change', async () => {
    // Keep the realtime hooks real without a connection, and keep what each topic is told to the test.
    const watches: {
      topic: string;
      onEvent?: (event: { payload: unknown }) => void;
    }[] = [];
    await renderSupport(<Pages />, {
      route: '/tickets/all/t-1',
      grants: handler,
      api,
      services: (app) => {
        const realtime = app.container.resolve(realtimeClientToken);
        vi.spyOn(realtime, 'watch').mockImplementation((topic, options) => {
          watches.push({ topic, ...(options as object) });
          return { close: vi.fn() } as never;
        });
      },
    });
    await screen.findByRole('article');
    const reads = (path: string) =>
      api.mock.calls.filter(
        ([call]) => call.method === 'GET' && call.path === path,
      ).length;
    await waitFor(() =>
      expect(watches.some((w) => w.topic === 'support:tickets')).toBe(true),
    );
    // Every view watching the topic is told, as the host client tells each of its watches.
    const tell = (ids: string[]) =>
      act(() => {
        for (const watch of watches)
          if (watch.topic === 'support:tickets')
            watch.onEvent?.({ payload: { ids } });
      });
    // Another ticket changed: the list reads again, this one does not.
    const before = { ticket: reads('tickets/t-1'), list: reads('tickets') };
    await tell(['t-9']);
    await waitFor(() => expect(reads('tickets')).toBeGreaterThan(before.list));
    expect(reads('tickets/t-1')).toBe(before.ticket);
    // This one changed, as when mail came in for it: it reads again by itself.
    await settle();
    const insightsBefore = getsOf('tickets/t-1/agentInsights');
    const translationsBefore = getsOf('tickets/t-1/translations');
    await tell(['t-1']);
    await waitFor(() => {
      expect(getsOf('tickets/t-1/agentInsights')).toBe(insightsBefore + 1);
      expect(getsOf('tickets/t-1/translations')).toBe(translationsBefore + 1);
    });
    await waitFor(() =>
      expect(reads('tickets/t-1')).toBeGreaterThan(before.ticket),
    );
  });

  it('keeps the list beside the tickets where it was when another of them opens', async () => {
    listAnswer = () =>
      page([
        summary,
        {
          ...summary,
          id: 't-2',
          number: 1025,
          title: 'Export times out',
        },
      ]);
    await render('/tickets/all/t-1');
    const queue = await screen.findByRole('navigation', {
      name: enUS.tickets.title,
    });
    const column = queue.parentElement!;
    column.scrollTop = 300;
    const other = await within(queue).findByRole('link', {
      name: /Export times out/u,
    });
    await userEvent.click(other);

    await waitFor(() => expect(other).toHaveAttribute('aria-current', 'page'));
    expect(queue).toBeInTheDocument();
    expect(column.scrollTop).toBe(300);
    expect(other).toHaveFocus();
  });

  it('changes a row’s owner in place, without opening that row', async () => {
    patchTicket = () => ({ data: detail });
    await render('/tickets/all/t-1', {
      'composite:support.tickets': ['view', 'handle', 'assign'],
    });
    const queue = await screen.findByRole('navigation', {
      name: enUS.tickets.title,
    });
    await userEvent.click(
      await within(queue).findByRole('button', {
        name: enUS.tickets.queue.changeOwner.replace(
          '{{name}}',
          summary.owner.name,
        ),
      }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.tickets.unassigned }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          path: 'tickets/t-1',
          json: { version: detail.version, ownerId: null },
        }),
      ),
    );
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/tickets/all/t-1',
    );
  });

  it('only shows a row’s owner to whoever may not assign', async () => {
    await render('/tickets/all/t-1', {
      'composite:support.tickets': ['view', 'handle'],
    });
    const queue = await screen.findByRole('navigation', {
      name: enUS.tickets.title,
    });
    await within(queue).findByRole('link', { name: /#1024/u });
    expect(
      within(queue).queryByRole('button', {
        name: enUS.tickets.queue.changeOwner.replace(
          '{{name}}',
          summary.owner.name,
        ),
      }),
    ).not.toBeInTheDocument();
  });

  it('shows a portal ticket’s impact over its opening words, not sure included, and none on a ticket entered by staff', async () => {
    const impactRow = () =>
      within(
        screen.getByRole('region', { name: enUS.tickets.cards.properties }),
      ).queryByText(enUS.tickets.fields.impact);
    const said = () => screen.queryByText(enUS.tickets.fields.impact);
    detailAnswer = () => ({
      data: { ...detail, source: 'portal', impact: 'business' },
    });
    const first = await render('/tickets/all/t-1');
    expect(
      await screen.findByText(enUS.tickets.impact.business),
    ).toBeInTheDocument();
    // Over the customer's words, where they said it, and not among the properties nobody changes it from.
    expect(said()?.closest('ol')).not.toBeNull();
    expect(impactRow()).not.toBeInTheDocument();
    first.unmount();

    detailAnswer = () => ({
      data: { ...detail, source: 'portal', impact: null },
    });
    const second = await render('/tickets/all/t-1');
    expect(
      await screen.findByText(enUS.portal.new.impactNone),
    ).toBeInTheDocument();
    second.unmount();

    detailAnswer = () => ({ data: { ...detail, source: 'manual' } });
    await render('/tickets/all/t-1');
    await screen.findByRole('heading', { name: summary.title });
    expect(said()).not.toBeInTheDocument();
  });

  describe('the queue beside a ticket', () => {
    const listCalls = () =>
      api.mock.calls
        .map(([call]) => call)
        .filter((call) => call.method === 'GET' && call.path === 'tickets');
    const lastQuery = () => listCalls().at(-1)!.query as Record<string, string>;
    const queueOf = () =>
      screen.findByRole('navigation', { name: enUS.tickets.title });

    it('changes view and order in place, the ticket staying open', async () => {
      await render('/tickets/all/t-1');
      const queue = await queueOf();
      expect(lastQuery().view).toBe('all');

      await userEvent.click(
        within(queue).getByRole('button', {
          name: enUS.tickets.queue.view,
        }),
      );
      await userEvent.click(
        await screen.findByRole('menuitemradio', {
          name: enUS.tickets.views.unassigned,
        }),
      );
      await waitFor(() => expect(lastQuery().view).toBe('unassigned'));
      expect(
        screen.getByRole('heading', { name: summary.title }),
      ).toBeInTheDocument();

      await userEvent.click(
        within(await queueOf()).getByRole('button', {
          name: enUS.tickets.queue.sort,
        }),
      );
      await userEvent.click(
        await screen.findByRole('menuitemradio', {
          name: enUS.tickets.queue.sorts['slaDueAt:asc'],
        }),
      );
      await waitFor(() => expect(lastQuery().sort).toBe('slaDueAt'));
      expect(lastQuery().order).toBe('asc');
      expect(
        screen.getByRole('heading', { name: summary.title }),
      ).toBeInTheDocument();
    });

    it('shows an applied filter, which can be removed there', async () => {
      await render('/tickets/everything/t-1?priority=urgent');
      const queue = await queueOf();
      const remove = await within(queue).findByRole('button', {
        name: enUS.listToolbar.removeFilter.replace(
          '{{name}}',
          enUS.tickets.fields.priority,
        ),
      });
      await userEvent.click(remove);
      await waitFor(() => expect(lastQuery().priority).toBeUndefined());
    });

    it('reads the next tickets on demand, and again after a failure', async () => {
      const second = { ...summary, id: 't-2', number: 1025, title: 'Second' };
      let fail = true;
      listAnswer = (call) => {
        const asked = Number((call.query as Record<string, string>).page);
        if (asked === 1) return page([summary], 21);
        if (fail) return apiError(500);
        return page([second], 21);
      };
      await render('/tickets/all/t-1');
      const queue = await queueOf();
      const more = await within(queue).findByRole('button', {
        name: enUS.tickets.queue.more,
      });

      await userEvent.click(more);
      expect(
        await within(queue).findByText(enUS.tickets.queue.moreFailed),
      ).toBeVisible();

      fail = false;
      await userEvent.click(
        within(queue).getByRole('button', { name: enUS.tickets.queue.more }),
      );
      expect(
        await within(queue).findByRole('link', { name: /Second/u }),
      ).toBeVisible();
      expect(
        within(queue).queryByRole('button', { name: enUS.tickets.queue.more }),
      ).toBeNull();
    });
  });

  it('says how far overdue in days, hours and minutes, the minutes left out past a day', async () => {
    const overdue = (minutes: number) => () => ({
      data: {
        ...detail,
        sla: {
          ...detail.sla,
          status: 'breached',
          timers: {
            ...detail.sla.timers,
            firstResponse: {
              state: 'breached',
              target: 60,
              dueAt: new Date(Date.now() - minutes * 60_000).toISOString(),
              at: null,
              remainingMinutes: -minutes,
            },
          },
        },
      },
    });
    detailAnswer = overdue(47);
    const first = await render('/tickets/all/t-1');
    expect(
      await screen.findAllByText(
        enUS.tickets.sla.overdue.replace('{{duration}}', '47m'),
      ),
    ).not.toHaveLength(0);
    first.unmount();

    detailAnswer = overdue(99);
    await render('/tickets/all/t-1');
    expect(
      await screen.findAllByText(
        enUS.tickets.sla.overdue.replace('{{duration}}', '1h 39m'),
      ),
    ).not.toHaveLength(0);
    cleanup();

    detailAnswer = overdue(1500 + 7);
    await render('/tickets/all/t-1');
    expect(
      await screen.findAllByText(
        enUS.tickets.sla.overdue.replace('{{duration}}', '1d 1h'),
      ),
    ).not.toHaveLength(0);
  });

  it('lists every ticket on All, done ones too, and only what is left on Open', async () => {
    const lastQuery = () =>
      api.mock.calls
        .map(([call]) => call)
        .filter((call) => call.method === 'GET' && call.path === 'tickets')
        .at(-1)!.query as Record<string, string>;
    const open = await render('/tickets/all');
    await screen.findByRole('link', { name: /#1024/u });
    expect(lastQuery().view).toBe('all');
    expect(lastQuery().status).toBe('unfinished');
    open.unmount();

    await render('/tickets/everything');
    await screen.findByRole('link', { name: /#1024/u });
    expect(lastQuery().view).toBe('all');
    expect(lastQuery().status).toBeUndefined();
    expect(
      screen.getByRole('button', { name: enUS.tickets.queue.view }),
    ).toHaveTextContent(enUS.tickets.views.everything);
  });

  it('marks a service only when its term is not in force', async () => {
    const withTerm = (termStatus: string) => () => ({
      data: { ...detail, service: { ...detail.service, termStatus } },
    });
    detailAnswer = withTerm('active');
    const first = await render('/tickets/all/t-1');
    await screen.findByRole('heading', { name: summary.title });
    expect(screen.queryByText(enUS.companyServices.status.active)).toBeNull();
    first.unmount();

    for (const status of ['notStarted', 'expired'] as const) {
      detailAnswer = withTerm(status);
      const page = await render('/tickets/all/t-1');
      expect(
        await screen.findByText(enUS.companyServices.status[status]),
      ).toBeInTheDocument();
      page.unmount();
    }

    // One about to end says how long it has, as the company list does.
    const inTenDays = new Date();
    inTenDays.setDate(inTenDays.getDate() + 10);
    const endDate = [
      inTenDays.getFullYear(),
      String(inTenDays.getMonth() + 1).padStart(2, '0'),
      String(inTenDays.getDate()).padStart(2, '0'),
    ].join('-');
    detailAnswer = () => ({
      data: {
        ...detail,
        service: { ...detail.service, termStatus: 'expiring', endDate },
      },
    });
    await render('/tickets/all/t-1');
    expect(
      await screen.findByText(
        enUS.companies.card.service.expiresIn_other.replace('{{count}}', '10'),
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(enUS.companyServices.status.expiring)).toBeNull();
  });

  it('shows each channel by its icon alone after the number, saying which on hover', async () => {
    const named = (source: 'portal' | 'manual') =>
      enUS.tickets.sourceHint.replace('{{name}}', enUS.tickets.source[source]);
    const header = async () =>
      within(
        barOf(await screen.findByRole('heading', { name: summary.title })),
      );
    const icon = async (name: string) =>
      (await header())
        .getByRole('img', { name })
        .querySelector('svg')
        ?.getAttribute('class');
    detailAnswer = () => ({ data: { ...detail, source: 'portal' } });
    const first = await render('/tickets/all/t-1');
    const channel = await (
      await header()
    ).findByRole('img', { name: named('portal') });
    const portal = await icon(named('portal'));
    expect(portal).toBeTruthy();
    expect(channel.previousElementSibling).toHaveClass('tabular-nums');
    expect((await header()).queryByText(enUS.tickets.fields.source)).toBeNull();
    // Only its icon stands there: its name comes on hover. (The opening message says its channel in words, below.)
    expect((await header()).queryByText(enUS.tickets.source.portal)).toBeNull();
    await userEvent.hover(channel);
    expect(await screen.findByText(named('portal'))).toBeInTheDocument();
    await userEvent.unhover(channel);
    first.unmount();

    detailAnswer = () => ({ data: { ...detail, source: 'manual' } });
    await render('/tickets/all/t-1');
    await (await header()).findByRole('img', { name: named('manual') });
    const manual = await icon(named('manual'));
    expect(manual).toBeTruthy();
    // Lucide names its icons in the class; the portal's is the brand mark instead.
    expect(manual).toContain('lucide');
    expect(portal).not.toContain('lucide');
  });

  it('marks the channel alone at a ticket’s top, naming a mail ticket’s mailbox on hover, and writes it out in the properties', async () => {
    const header = async () =>
      within(
        barOf(await screen.findByRole('heading', { name: summary.title })),
      );
    const channel = (source: 'email' | 'form' | 'portal') =>
      enUS.tickets.sourceHint.replace('{{name}}', enUS.tickets.source[source]);
    const hint = (source: 'email' | 'form') =>
      `${channel(source)} · help@acme.test`;
    mailRecipientsAnswer = () => ({
      data: {
        mailbox: { name: 'Support', address: 'help@acme.test', enabled: true },
        to: null,
        cc: [],
        fromLatestMail: false,
        options: [],
      },
    });
    // A web form's ticket is answered by mail too, and a portal ticket has a mail thread once a mail ticket was merged
    // into it, but the customer wrote to no mailbox: none is named for either.
    for (const source of ['form', 'portal'] as const) {
      detailAnswer = () => ({
        data: { ...detail, source, hasMailThread: true },
      });
      const view = await render('/tickets/all/t-1');
      await (await header()).findByRole('img', { name: channel(source) });
      expect(
        (await screen.findAllByText(enUS.tickets.source[source])).length,
      ).toBeGreaterThan(0);
      expect(screen.queryByText('help@acme.test')).toBeNull();
      view.unmount();
    }
    for (const source of ['email'] as const) {
      detailAnswer = () => ({
        data: { ...detail, source, hasMailThread: true },
      });
      const view = await render('/tickets/all/t-1');
      // At the top, the mark alone, the mailbox said under the pointer and to a screen reader.
      await (await header()).findByRole('img', { name: hint(source) });
      expect((await header()).queryByText(/help@acme\.test/u)).toBeNull();
      // In the properties, written out on one line: the mark, the channel by name, then the mailbox, cut off where
      // the row ends.
      const place = await screen.findByText('help@acme.test');
      expect(place).toHaveClass('truncate');
      expect(place.previousElementSibling).toHaveTextContent(
        enUS.tickets.source[source],
      );
      expect(place.parentElement?.querySelector(':scope > svg')).not.toBeNull();
      view.unmount();
    }
  });

  it('marks the tickets in the list beside it that need someone soon, and no others', async () => {
    const row = (
      id: string,
      title: string,
      status: string,
      slaStatus: string,
    ) => ({
      ...summary,
      id,
      title,
      status,
      sla: { status: slaStatus, dueAt: null },
    });
    listAnswer = () =>
      page([
        row('t-2', 'Soon', 'open', 'warning'),
        {
          ...row('t-3', 'Late', 'paused', 'breached'),
          channelPlace: 'help@acme.test',
        },
        row('t-4', 'Fine', 'open', 'ok'),
        row('t-5', 'Over', 'done', 'breached'),
      ]);
    await render('/tickets/all/t-1');

    const queue = await screen.findByRole('navigation', {
      name: enUS.tickets.title,
    });
    const link = async (name: RegExp) =>
      within(queue).findByRole('link', { name });
    expect(await link(/Soon/u)).toHaveTextContent(
      enUS.tickets.sla.status.warning,
    );
    expect(await link(/Late/u)).toHaveTextContent(
      enUS.tickets.sla.status.breached,
    );
    expect(await link(/Fine/u)).not.toHaveTextContent(
      enUS.tickets.sla.status.ok,
    );
    // Each says its channel by its icon, the link keeping the one tab stop.
    const channel = within(await link(/Soon/u)).getByRole('img', {
      name: enUS.tickets.sourceHint.replace(
        '{{name}}',
        enUS.tickets.source.manual,
      ),
    });
    expect(channel).not.toHaveAttribute('tabindex');
    // And where in it the ticket came from, when its row says so.
    expect(
      within(await link(/Late/u)).getByRole('img', {
        name: `${enUS.tickets.sourceHint.replace('{{name}}', enUS.tickets.source.manual)} · help@acme.test`,
      }),
    ).toBeInTheDocument();
    // A ticket that is over says its result, of the SLA by name.
    expect(await link(/Over/u)).toHaveTextContent(
      enUS.tickets.sla.headerMissed,
    );
  });

  it('says in its header how long the next SLA timer has left', async () => {
    const stopped = {
      state: 'none',
      target: null,
      dueAt: null,
      at: null,
      remainingMinutes: null,
    };
    const running = (state: string, remainingMinutes: number) => ({
      ...stopped,
      state,
      target: 240,
      dueAt: '2099-01-01T00:00:00.000Z',
      remainingMinutes,
    });
    const show = async (
      status: string,
      timers: Record<string, unknown>,
      overrides: object = {},
    ) => {
      detailAnswer = () => ({
        data: {
          ...detail,
          ...overrides,
          sla: {
            ...detail.sla,
            status,
            timers: {
              firstResponse: stopped,
              nextResponse: stopped,
              resolution: stopped,
              ...timers,
            },
          },
        },
      });
      return render('/tickets/all/t-1');
    };
    const header = async () =>
      barOf(await screen.findByRole('heading', { name: summary.title }));

    // The timer that comes due first, not the others.
    let view = await show('ok', {
      firstResponse: running('ok', 45),
      resolution: running('ok', 200),
    });
    expect(
      await within(await header()).findByText(
        enUS.tickets.sla.remaining.replace('{{duration}}', '45m'),
      ),
    ).toBeInTheDocument();
    view.unmount();

    view = await show('breached', {
      resolution: running('breached', -120),
    });
    expect(
      await within(await header()).findByText(
        enUS.tickets.sla.overdue.replace('{{duration}}', '2h'),
      ),
    ).toBeInTheDocument();
    view.unmount();

    view = await show('ok', { resolution: { ...stopped, state: 'paused' } });
    expect(
      await within(await header()).findByText(enUS.tickets.sla.headerPaused),
    ).toBeInTheDocument();
    view.unmount();

    // A reply given late is over: the tag says what is still owed, and only that timer's own row says it was late.
    const answeredLate = {
      ...running('breached', 0),
      at: '2026-10-29T09:00:00.000Z',
      remainingMinutes: null,
    };
    view = await show('ok', {
      firstResponse: answeredLate,
      resolution: running('ok', 200),
    });
    expect(
      await within(await header()).findByText(
        enUS.tickets.sla.remaining.replace('{{duration}}', '3h 20m'),
      ),
    ).toBeInTheDocument();
    expect(
      within(await header()).queryByText(enUS.tickets.sla.status.breached),
    ).not.toBeInTheDocument();
    view.unmount();

    view = await show('ok', {
      firstResponse: answeredLate,
      resolution: { ...stopped, state: 'paused' },
    });
    expect(
      await within(await header()).findByText(enUS.tickets.sla.headerPaused),
    ).toBeInTheDocument();
    expect(
      within(await header()).queryByText(enUS.tickets.sla.status.breached),
    ).not.toBeInTheDocument();
    // Its own row says so, marked as a met one is.
    expect(screen.getAllByText(enUS.tickets.sla.headerPaused)).toHaveLength(1);
    const lateRow = await screen.findByText(enUS.tickets.sla.respondedLate);
    expect(lateRow).toHaveClass('text-destructive');
    expect(lateRow.querySelector('svg')).not.toBeNull();
    view.unmount();

    // Nothing running and nothing wrong: it says only that, with nothing on hover. An open ticket has no result yet, so
    // the card's heading has no tag.
    const metTimer = { ...answeredLate, state: 'met' };
    const tooltipContent = () =>
      document.querySelector<HTMLElement>('[data-slot="tooltip-content"]');
    const noTooltip = async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(tooltipContent()).toBeNull();
    };
    view = await show('ok', { firstResponse: metTimer, resolution: metTimer });
    await userEvent.hover(
      await within(await header()).findByText(enUS.tickets.sla.headerOk),
    );
    await noTooltip();
    expect(screen.queryByText(enUS.tickets.sla.status.ok)).toBeNull();
    view.unmount();

    // Done, both say the result. In English the tag by the card's heading says what the two rows say.
    view = await show(
      'ok',
      { firstResponse: metTimer, resolution: metTimer },
      { status: 'done' },
    );
    await userEvent.hover(
      await within(await header()).findByText(enUS.tickets.sla.headerMet),
    );
    await noTooltip();
    expect(screen.getAllByText(enUS.tickets.sla.met)).toHaveLength(3);
    view.unmount();

    await show(
      'breached',
      { firstResponse: answeredLate, resolution: metTimer },
      { status: 'done' },
    );
    expect(
      await within(await header()).findByText(enUS.tickets.sla.headerMissed),
    ).toBeInTheDocument();
    expect(
      screen.getByText(enUS.tickets.sla.result.missed),
    ).toBeInTheDocument();
    // On hover the timer's name and the word, where the row beside its name says more.
    await userEvent.hover(
      within(await header()).getByText(enUS.tickets.sla.headerMissed),
    );
    await waitFor(() => expect(tooltipContent()).not.toBeNull());
    const missed = tooltipContent()!;
    expect(missed).toHaveTextContent(enUS.services.kind.firstResponse);
    expect(missed).toHaveTextContent(enUS.tickets.sla.status.breached);
    expect(missed).not.toHaveTextContent(enUS.tickets.sla.respondedLate);
    expect(
      screen.getAllByText(enUS.tickets.sla.respondedLate).length,
    ).toBeGreaterThan(0);
  });

  it('says under the service that it ended and that the SLA still follows it, as plain text', async () => {
    detailAnswer = () => ({
      data: {
        ...detail,
        service: {
          ...detail.service,
          termStatus: 'expired',
          endDate: '2026-10-21',
        },
      },
    });
    await render('/tickets/all/t-1');
    const notice = await screen.findByText(
      new RegExp(
        `^${enUS.tickets.customer.expired.replace('{{date}}', '.+')}$`,
        'u',
      ),
    );
    expect(notice.closest('[role="alert"]')).toBeNull();
    expect(notice.closest('p')).toHaveClass('text-muted-foreground');
  });

  it('marks the contact with their initial, outside the link to them', async () => {
    await render('/tickets/all/t-1');
    const names = await screen.findAllByText(detail.contact.name);
    const inCard = names
      .map((name) => name.closest('span.truncate'))
      .find(
        (name) =>
          name?.previousElementSibling?.getAttribute('data-slot') === 'avatar',
      );
    expect(inCard?.previousElementSibling).toHaveTextContent(
      Array.from(detail.contact.name)[0],
    );
  });

  it('says on hover only what the SLA tag by the title stands for, every timer once several are overdue', async () => {
    const met = {
      state: 'met',
      target: 60,
      at: '2026-10-29T09:00:00.000Z',
      dueAt: '2026-10-29T10:00:00.000Z',
      remainingMinutes: null,
      warnMinutes: null,
    };
    const running = (state: string, remainingMinutes: number) => ({
      ...met,
      state,
      target: 240,
      at: null,
      dueAt: '2099-01-01T00:00:00.000Z',
      remainingMinutes,
    });
    const hoverTag = async (status: string, timers: object, tag: string) => {
      detailAnswer = () => ({
        data: {
          ...detail,
          sla: {
            ...detail.sla,
            status,
            timers: {
              firstResponse: { ...met, state: 'none', at: null },
              nextResponse: { ...met, state: 'none', at: null },
              resolution: { ...met, state: 'none', at: null },
              ...timers,
            },
          },
        },
      });
      const view = await render('/tickets/all/t-1');
      const heading = await screen.findByRole('heading', {
        name: summary.title,
      });
      await userEvent.hover(within(barOf(heading)).getByText(tag));
      const tip = await waitFor(() => {
        const found = document.querySelector<HTMLElement>(
          '[data-slot="tooltip-content"]',
        );
        expect(found).not.toBeNull();
        return found!;
      });
      const kinds = [
        enUS.services.kind.firstResponse,
        enUS.services.kind.nextResponse,
        enUS.services.kind.resolution,
      ].filter((kind) => within(tip).queryByText(kind) !== null);
      view.unmount();
      return kinds;
    };

    // One overdue, one met: the overdue one alone.
    expect(
      await hoverTag(
        'breached',
        { firstResponse: met, resolution: running('breached', -120) },
        enUS.tickets.sla.overdue.replace('{{duration}}', '2h'),
      ),
    ).toEqual([enUS.services.kind.resolution]);
    // Still running: the one that comes due first, not the later one.
    expect(
      await hoverTag(
        'ok',
        {
          firstResponse: running('ok', 45),
          resolution: running('ok', 200),
        },
        enUS.tickets.sla.remaining.replace('{{duration}}', '45m'),
      ),
    ).toEqual([enUS.services.kind.firstResponse]);
    // Two overdue: both.
    expect(
      await hoverTag(
        'breached',
        {
          firstResponse: running('breached', -120),
          resolution: running('breached', -30),
        },
        enUS.tickets.sla.overdue.replace('{{duration}}', '2h'),
      ),
    ).toEqual([
      enUS.services.kind.firstResponse,
      enUS.services.kind.resolution,
    ]);
  });

  it('says the same time left by the title and in the SLA card, whatever the second', async () => {
    const seconds = 16 * 60 + 10;
    detailAnswer = () => ({
      data: {
        ...detail,
        sla: {
          ...detail.sla,
          status: 'ok',
          timers: {
            // The server rounds 16:10 down; both read it by the same clock.
            firstResponse: {
              state: 'ok',
              target: 240,
              dueAt: new Date(Date.now() + seconds * 1000).toISOString(),
              at: null,
              remainingMinutes: 16,
              warnMinutes: 6,
            },
            nextResponse: { state: 'none', at: null, remainingMinutes: null },
            resolution: { state: 'none', at: null, remainingMinutes: null },
          },
        },
      },
    });
    await render('/tickets/all/t-1');
    // By the title and in the card's row: its heading has a tag only for a result.
    expect(
      await screen.findAllByText(
        enUS.tickets.sla.remaining.replace('{{duration}}', '17m'),
      ),
    ).toHaveLength(2);
  });

  it('counts down at risk in the list beside a ticket, and turns to it without reading again', async () => {
    const row = (id: string, number: number, sla: object) => ({
      ...summary,
      id,
      number,
      title: `Ticket ${number}`,
      sla,
    });
    const inMinutes = (minutes: number) =>
      new Date(Date.now() + minutes * 60_000).toISOString();
    listAnswer = () => ({
      data: [
        summary,
        row('t-at-risk', 11, {
          status: 'warning',
          dueAt: inMinutes(4),
          warnAt: inMinutes(-1),
          remainingMinutes: 4,
        }),
        // At risk with hours to go, in words: the seconds only count in the last hour.
        row('t-long', 15, {
          status: 'warning',
          dueAt: inMinutes(210),
          warnAt: inMinutes(-1),
          remainingMinutes: 210,
        }),
        // Overdue past a day, the days alone.
        row('t-long-overdue', 16, {
          status: 'breached',
          dueAt: inMinutes(-1500),
          warnAt: inMinutes(-1600),
          remainingMinutes: -1500,
        }),
        // With a day and more left, the days and the time.
        row('t-days-left', 17, {
          status: 'ok',
          dueAt: inMinutes(2000),
          warnAt: inMinutes(1000),
          remainingMinutes: 2000,
        }),
        // Read as all being well, its warning has already started.
        row('t-turned', 12, {
          status: 'ok',
          dueAt: inMinutes(9),
          warnAt: inMinutes(-1),
          remainingMinutes: 9,
        }),
        // Due after non-working time: the minutes, not the wall clock.
        row('t-overnight', 13, {
          status: 'warning',
          dueAt: inMinutes(16 * 60),
          warnAt: inMinutes(-1),
          remainingMinutes: 30,
        }),
        row('t-quiet', 14, {
          status: 'ok',
          dueAt: inMinutes(120),
          warnAt: inMinutes(60),
          remainingMinutes: 120,
        }),
      ],
      meta: { count: 5, page: 1, pageSize: 20 },
    });
    await render('/tickets/all/t-1');
    const queue = await screen.findByRole('navigation', {
      name: enUS.tickets.title,
    });
    const line = async (title: string) =>
      within(
        await within(queue).findByRole('link', {
          name: new RegExp(title, 'u'),
        }),
      );
    const left = (duration: string) =>
      new RegExp(
        `^${enUS.tickets.sla.remaining.replace('{{duration}}', duration)}$`,
        'u',
      );
    expect(
      (await line('Ticket 11')).getByText(left('0[34]:[0-9]{2}')),
    ).toBeInTheDocument();
    // Beyond the last hour, only the largest unit: the row has little room, and the tag's details say it exactly.
    expect((await line('Ticket 15')).getByText(left('3h'))).toBeInTheDocument();
    expect(
      (await line('Ticket 16')).getByText(
        enUS.tickets.sla.overdue.replace('{{duration}}', '1d'),
      ),
    ).toBeInTheDocument();
    expect(
      (await line('Ticket 17')).queryByText(left('.*')),
    ).not.toBeInTheDocument();
    expect(
      (await line('Ticket 12')).getByText(left('0[89]:[0-9]{2}')),
    ).toBeInTheDocument();
    expect(
      (await line('Ticket 13')).getByText(left('30m')),
    ).toBeInTheDocument();
    expect(
      (await line('Ticket 14')).queryByText(left('.*')),
    ).not.toBeInTheDocument();
  });

  it("narrows a ticket's tags by what is typed, and says it can", async () => {
    await render('/tickets/all/t-1');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.support.property.edit.replace(
          '{label}',
          enUS.tickets.fields.tags,
        ),
      }),
    );
    const search = await screen.findByPlaceholderText(
      enUS.support.property.search,
    );
    expect(search).toHaveFocus();
    expect(
      await screen.findByRole('option', { name: 'Outage' }),
    ).toBeInTheDocument();

    await userEvent.type(search, 'zz');
    expect(
      await screen.findByText(enUS.support.property.noOptions),
    ).toBeInTheDocument();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.type(search, 'out');
    expect(
      await screen.findByRole('option', { name: 'Outage' }),
    ).toBeInTheDocument();
  });

  it('keeps the next response on the SLA card from the first reply on, while it can still run', async () => {
    const waiting = enUS.tickets.sla.startsOnCustomerReply;
    const show = (
      overrides: object,
      firstResponse: object = {
        state: 'met',
        target: 240,
        dueAt: '2099-01-01T00:00:00.000Z',
        at: '2026-10-29T09:00:00.000Z',
        remainingMinutes: null,
      },
      nextResponse: object = {
        state: 'none',
        target: 480,
        dueAt: null,
        at: null,
        remainingMinutes: null,
      },
    ) => {
      detailAnswer = () => ({
        data: {
          ...detail,
          ...overrides,
          sla: {
            ...detail.sla,
            status: 'ok',
            timers: {
              ...detail.sla.timers,
              firstResponse,
              nextResponse,
            },
          },
        },
      });
      return render('/tickets/all/t-1');
    };

    let page = await show({});
    expect(await screen.findByText(waiting)).toBeInTheDocument();
    // The card's rows state how it stands: nothing there is worth copying.
    expect(screen.getByText(waiting).closest('[data-copyable]')).toBeNull();
    // A met timer says only that: when is on the timeline.
    expect(
      screen.getByText(enUS.tickets.sla.met).parentElement,
    ).toHaveTextContent(new RegExp(`^${enUS.tickets.sla.met}$`, 'u'));
    page.unmount();

    // It comes round many times: the row says how the rounds went, on a finished ticket too, and around one running.
    const ended = {
      target: 480,
      dueAt: null,
      at: '2026-10-29T12:00:00.000Z',
      remainingMinutes: null,
    };
    page = await show({ status: 'done' }, undefined, {
      ...ended,
      state: 'met',
      rounds: { total: 3, late: 0 },
    });
    expect(
      await screen.findByText(
        enUS.tickets.sla.metRounds_other.replace('{{count}}', '3'),
      ),
    ).toBeInTheDocument();
    page.unmount();
    page = await show({}, undefined, {
      ...ended,
      state: 'breached',
      rounds: { total: 3, late: 1 },
    });
    expect(
      await screen.findByText(
        enUS.tickets.sla.lateRounds
          .replace('{{late}}', '1')
          .replace('{{total}}', '3'),
      ),
    ).toHaveClass('text-destructive');
    page.unmount();
    page = await show({}, undefined, {
      target: 480,
      dueAt: new Date(Date.now() + 3_600_000).toISOString(),
      at: null,
      remainingMinutes: 60,
      state: 'ok',
      rounds: { total: 3, late: 1 },
    });
    expect(
      await screen.findByText(
        enUS.tickets.sla.earlierRounds
          .replace('{{late}}', '1')
          .replace('{{total}}', '3'),
      ),
    ).toBeInTheDocument();
    page.unmount();

    // Before the first reply, on a finished ticket, or with no such target: nothing to say.
    for (const hidden of [
      () =>
        show(
          {},
          {
            state: 'ok',
            target: 240,
            dueAt: new Date(Date.now() + 3_600_000).toISOString(),
            at: null,
            remainingMinutes: 60,
          },
        ),
      () => show({ status: 'done' }),
      () =>
        show({}, undefined, {
          state: 'none',
          target: null,
          dueAt: null,
          at: null,
          remainingMinutes: null,
        }),
    ]) {
      page = await hidden();
      await screen.findByRole('heading', { name: summary.title });
      expect(await screen.findAllByText(enUS.tickets.sla.title)).not.toEqual(
        [],
      );
      expect(screen.queryByText(waiting)).not.toBeInTheDocument();
      page.unmount();
    }
  });

  it('says more when the SLA tag is hovered: every timer by the title, the next one in the list', async () => {
    const dueAt = new Date(Date.now() + 90 * 60_000).toISOString();
    const resolutionDue = new Date(Date.now() + 600 * 60_000).toISOString();
    detailAnswer = () => ({
      data: {
        ...detail,
        sla: {
          ...detail.sla,
          status: 'ok',
          timers: {
            firstResponse: {
              state: 'ok',
              target: 240,
              dueAt,
              at: null,
              remainingMinutes: 90,
              warnMinutes: 6,
            },
            nextResponse: { state: 'none', at: null, remainingMinutes: null },
            resolution: {
              state: 'ok',
              target: 1440,
              dueAt: resolutionDue,
              at: null,
              remainingMinutes: 600,
              warnMinutes: null,
            },
          },
        },
      },
    });
    listAnswer = () =>
      page([
        summary,
        {
          ...summary,
          id: 't-other',
          title: 'Another ticket',
          sla: {
            status: 'breached',
            dueAt: '2026-10-29T08:00:00.000Z',
            warnAt: null,
            kind: 'resolution',
            remainingMinutes: -1505,
          },
        },
      ]);
    await render('/tickets/all/t-1');

    // The tag and its details say the time in the same words.
    const left = new RegExp(
      `^${enUS.tickets.sla.remaining.replace('{{duration}}', '1h 3[01]m')}$`,
      'u',
    );
    const heading = await screen.findByRole('heading', { name: summary.title });
    await userEvent.hover(await within(barOf(heading)).findByText(left));
    const tooltip = () =>
      document.querySelector<HTMLElement>('[data-slot="tooltip-content"]')!;
    await waitFor(() => expect(tooltip()).toBeInTheDocument());
    const details = tooltip();
    // Either side of the minute, as the clock has moved on since the ticket was read.
    expect(details).toHaveTextContent(
      new RegExp(
        enUS.tickets.sla.remaining.replace('{{duration}}', '1h 3[01]m'),
        'u',
      ),
    );
    expect(
      within(details).getByText(enUS.services.kind.firstResponse),
    ).toBeInTheDocument();
    expect(
      within(details).queryByText(enUS.services.kind.resolution),
    ).not.toBeInTheDocument();
    expect(
      within(details).queryByText(enUS.services.kind.nextResponse),
    ).not.toBeInTheDocument();
    await userEvent.unhover(await within(barOf(heading)).findByText(left));

    const queue = await screen.findByRole('navigation', {
      name: enUS.tickets.title,
    });
    await userEvent.hover(
      within(
        await within(queue).findByRole('link', { name: /Another ticket/u }),
      ).getByText(enUS.tickets.sla.overdue.replace('{{duration}}', '1d')),
    );
    await waitFor(() =>
      expect(tooltip()).toHaveTextContent(enUS.services.kind.resolution),
    );
    // How far overdue exactly, which the queue's tag rounds down to its largest unit, and when it was due.
    expect(tooltip()).toHaveTextContent(
      new RegExp(
        `${enUS.tickets.sla.overdue.replace('{{duration}}', '1d 1h')}(?! \\d)`,
        'u',
      ),
    );
    // The day it was due; its year only when that is not this year.
    expect(tooltip()).toHaveTextContent(/Oct 29/u);
  });

  it('counts down and turns to at risk only once the warning starts', async () => {
    const running = (warnMinutes: number | null) => ({
      data: {
        ...detail,
        sla: {
          ...detail.sla,
          status: 'ok',
          timers: {
            firstResponse: {
              state: 'ok',
              target: 240,
              dueAt: new Date(Date.now() + 30 * 60_000).toISOString(),
              at: null,
              remainingMinutes: 30,
              warnMinutes,
            },
            nextResponse: { state: 'none', at: null, remainingMinutes: null },
            resolution: { state: 'none', at: null, remainingMinutes: null },
          },
        },
      },
    });
    const header = async () =>
      within(
        barOf(await screen.findByRole('heading', { name: summary.title })),
      );
    // Before its warning, and with none set: the minutes, as all being well.
    for (const warnMinutes of [6, null]) {
      detailAnswer = () => running(warnMinutes);
      const view = await render('/tickets/all/t-1');
      const left = await (
        await header()
      ).findByText(enUS.tickets.sla.remaining.replace('{{duration}}', '30m'));
      expect(left.className).toContain('success');
      view.unmount();
    }
    // Inside it: by the second, as at risk, though the ticket was read as all being well.
    detailAnswer = () => running(31);
    await render('/tickets/all/t-1');
    const clock = await (
      await header()
    ).findByText(
      new RegExp(
        `^${enUS.tickets.sla.remaining.replace('{{duration}}', '(29:[0-9]{2}|30:0[01])')}$`,
        'u',
      ),
    );
    expect(clock.className).toContain('warning');
  });

  it('counts down by the second when at risk, unless non-working time lies before the due time', async () => {
    const lastHour = (dueInMinutes: number) => ({
      data: {
        ...detail,
        sla: {
          ...detail.sla,
          status: 'warning',
          timers: {
            firstResponse: {
              state: 'warning',
              target: 240,
              dueAt: new Date(Date.now() + dueInMinutes * 60_000).toISOString(),
              at: null,
              remainingMinutes: 30,
            },
            nextResponse: { state: 'none', at: null, remainingMinutes: null },
            resolution: { state: 'none', at: null, remainingMinutes: null },
          },
        },
      },
    });
    detailAnswer = () => lastHour(30);
    const view = await render('/tickets/all/t-1');
    // By the title and in the card's row, the same.
    expect(
      await screen.findAllByText(
        new RegExp(
          `^${enUS.tickets.sla.remaining.replace('{{duration}}', '(29:[0-9]{2}|30:0[01])')}$`,
          'u',
        ),
      ),
    ).toHaveLength(2);
    view.unmount();

    // Due tomorrow morning, with 30 working minutes left: the wall clock is not the SLA's.
    detailAnswer = () => lastHour(16 * 60);
    await render('/tickets/all/t-1');
    expect(
      await within(
        barOf(await screen.findByRole('heading', { name: summary.title })),
      ).findByText(enUS.tickets.sla.remaining.replace('{{duration}}', '30m')),
    ).toBeInTheDocument();
  });

  it('disables a status a person may not move the ticket to, and says why', async () => {
    detailAnswer = () => ({
      data: {
        ...detail,
        status: 'done',
        substatus: substatus('s-resolved', 'resolved', 'done'),
        reopenUntil: null,
        available: [
          {
            name: 'reopen',
            title: 'Reopen',
            to: ['open'],
            allowed: false,
            blockers: [
              {
                source: 'guard',
                kind: 'precondition',
                code: 'TICKET_HANDLE_DENIED',
                message: 'x',
              },
            ],
          },
        ],
      },
    });
    await render('/tickets/all/t-1');

    await userEvent.click(
      await screen.findByRole('combobox', {
        // The status beside the title names the status it is at: "Status: New".
        name: new RegExp(`^${enUS.tickets.fields.status}: `, 'u'),
      }),
    );
    expect(
      await screen.findByRole('option', {
        name: new RegExp(enUS.tickets.substatus.new, 'u'),
      }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      (
        await screen.findAllByText(
          enUS.tickets.lifecycle.blockers.TICKET_HANDLE_DENIED,
        )
      )[0],
    ).toBeInTheDocument();
  });

  it('takes only notes on a ticket whose mailbox is turned off, saying why', async () => {
    detailAnswer = () => ({ data: { ...detail, hasMailThread: true } });
    mailRecipientsAnswer = () => ({
      data: {
        mailbox: { name: 'Support', enabled: false },
        to: null,
        cc: [],
        fromLatestMail: false,
        options: [],
      },
    });
    await render('/tickets/all/t-1');
    const composer = await screen.findByRole('region', {
      name: enUS.tickets.composer.label,
    });
    await waitFor(() =>
      expect(
        within(composer).getByRole('tab', {
          name: enUS.tickets.composer.modes.reply,
        }),
      ).toBeDisabled(),
    );
    expect(
      within(composer).getByRole('tab', {
        name: enUS.tickets.composer.modes.note,
      }),
    ).toBeEnabled();
  });

  it('takes only notes on a ticket whose channel is turned off, saying why', async () => {
    const user = userEvent.setup();
    detailAnswer = () => ({
      data: { ...detail, source: 'portal', replyChannelOff: 'portal' },
    });
    await render('/tickets/all/t-1');
    const composer = await screen.findByRole('region', {
      name: enUS.tickets.composer.label,
    });
    const reply = await within(composer).findByRole('tab', {
      name: enUS.tickets.composer.modes.reply,
    });
    await waitFor(() => expect(reply).toBeDisabled());
    await user.hover(reply.parentElement!);
    expect(
      await screen.findByText(
        /This ticket’s channel, Customer portal, is turned off/,
      ),
    ).toBeInTheDocument();
    expect(
      within(composer).getByRole('tab', {
        name: enUS.tickets.composer.modes.note,
      }),
    ).toBeEnabled();
  });

  it('replies and waits for the customer in one request', async () => {
    // A ticket with an email thread: its mail is read again once the reply is in, for how that went.
    detailAnswer = () => ({ data: { ...detail, hasMailThread: true } });
    postEntry = vi.fn((call: ApiCall) => ({
      data: {
        entries: [
          {
            id: 'e-2',
            ticketId: 't-1',
            at: '2026-10-29T09:30:00.000Z',
            type: 'reply',
            actorType: 'person',
            actorId: agent.id,
            actor: agent,
            content: (call.json as { content: string }).content,
            action: null,
            changes: null,
            customerVisible: true,
          },
        ],
        ticket: {
          ...detail,
          hasMailThread: true,
          status: 'paused',
          version: 5,
        },
      },
    }));
    const view = await render('/tickets/all/t-1');

    const composer = await openComposer();
    await userEvent.type(
      within(composer).getByRole('textbox'),
      'Please send us a screenshot.',
    );
    // The send button does what was chosen from its menu, and goes on doing it.
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.tickets.composer.send.more,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: 'Reply & Waiting on customer',
      }),
    );
    await userEvent.click(
      within(composer).getByRole('button', {
        name: 'Reply & Waiting on customer',
      }),
    );

    await waitFor(() =>
      expect(postEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          json: {
            type: 'reply',
            content: 'Please send us a screenshot.',
            then: { transition: 'pause', substatusId: 's-wait' },
          },
        }),
      ),
    );
    expect(
      await screen.findByText('Please send us a screenshot.'),
    ).toBeInTheDocument();
    expect(postEntry).toHaveBeenCalledTimes(1);
    expect(postEntry).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'tickets/t-1/entries' }),
    );
    // Sent, the box closes, leaving the actions.
    await waitFor(() =>
      expect(within(composer).queryByRole('textbox')).not.toBeInTheDocument(),
    );
    expect(
      within(composer).getByRole('tab', {
        name: enUS.tickets.composer.modes.note,
      }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        api.mock.calls.filter(([call]) => call.path === 'tickets/t-1/mail')
          .length,
      ).toBeGreaterThan(1),
    );
    expect(view.toasts()).toEqual([
      expect.objectContaining({
        type: 'success',
        title: 'Replied; ticket set to "Waiting on customer"',
      }),
    ]);
  });

  it('replies and completes in one request, by the menu or by ⌘⇧↵', async () => {
    detailAnswer = () => ({
      data: {
        ...detail,
        available: [
          ...detail.available,
          { name: 'complete', to: ['done'], allowed: true, blockers: [] },
        ],
      },
    });
    postEntry = vi.fn(() => ({
      data: { entries: [], ticket: { ...detail, version: 5 } },
    }));
    await render('/tickets/all/t-1');
    const composer = await openComposer();
    const box = within(composer).getByRole('textbox');
    await userEvent.type(box, 'Fixed.');
    await userEvent.keyboard('{Meta>}{Shift>}{Enter}{/Shift}{/Meta}');
    await waitFor(() =>
      expect(postEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          json: {
            type: 'reply',
            content: 'Fixed.',
            then: { transition: 'complete' },
          },
        }),
      ),
    );
  });

  it('deletes a ticket from its menu after asking, for who may, and goes back to the list', async () => {
    detailAnswer = () => ({
      data: {
        ...detail,
        can: { ...detail.can, delete: true },
      },
    });
    deleteTicket = vi.fn(() => undefined);
    await render('/tickets/all/t-1');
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
    const dialog = await screen.findByRole('alertdialog', {
      name: enUS.tickets.delete.title.replace('{{name}}', detail.title),
    });
    expect(deleteTicket).not.toHaveBeenCalled();
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.support.actions.delete }),
    );
    await waitFor(() => expect(deleteTicket).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/tickets\/all/u,
      ),
    );
    expect(screen.getByTestId('location')).not.toHaveTextContent('t-1/');
  });

  it('copies the ticket’s own link from its menu, for anyone who sees it, without a drawer opened over it', async () => {
    const user = userEvent.setup();
    detailAnswer = () => ({
      data: { ...detail, can: { ...detail.can, handle: false } },
    });
    await render('/tickets/all/t-1');
    await user.click(
      await screen.findByRole('button', {
        name: enUS.support.actions.moreActions,
      }),
    );
    await user.click(
      await screen.findByRole('menuitem', { name: enUS.tickets.copyLink }),
    );
    await waitFor(async () =>
      expect(await navigator.clipboard.readText()).toMatch(
        /\/tickets\/all\/t-1$/u,
      ),
    );
  });

  it('offers no Delete to who may not, or on a ticket the customer submitted', async () => {
    await render('/tickets/all/t-1');
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.support.actions.moreActions,
      }),
    );
    expect(
      await screen.findByRole('menuitem', { name: enUS.support.actions.edit }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: enUS.support.actions.delete }),
    ).not.toBeInTheDocument();
  });

  it('offers Merge in the menu only on a ticket with mail, to whoever may merge', async () => {
    const withMerge: Grants = {
      ...handler,
      'settings:support.mailOperations': ['merge'],
    };
    const openMenu = async () => {
      await userEvent.click(
        await screen.findByRole('button', {
          name: enUS.support.actions.moreActions,
        }),
      );
      await screen.findByRole('menuitem', { name: enUS.support.actions.edit });
    };
    // No mail on it: nothing to merge, and no mail card in the side column either.
    await render('/tickets/all/t-1', withMerge);
    await openMenu();
    expect(
      screen.queryByRole('menuitem', { name: enUS.mail.merge }),
    ).not.toBeInTheDocument();
    cleanup();
    // With an email thread, it is offered.
    detailAnswer = () => ({ data: { ...detail, hasMailThread: true } });
    await render('/tickets/all/t-1', withMerge);
    await openMenu();
    expect(
      await screen.findByRole('menuitem', { name: enUS.mail.merge }),
    ).toBeInTheDocument();
  });

  it('replies and closes in one request, from the send menu', async () => {
    detailAnswer = () => ({
      data: {
        ...detail,
        available: [
          ...detail.available,
          { name: 'complete', to: ['done'], allowed: true, blockers: [] },
        ],
      },
    });
    postEntry = vi.fn(() => ({
      data: { entries: [], ticket: { ...detail, version: 5 } },
    }));
    await render('/tickets/all/t-1');
    const composer = await openComposer();
    await userEvent.type(within(composer).getByRole('textbox'), 'Duplicate.');
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.tickets.composer.send.more,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.tickets.composer.send.replyAndClose,
      }),
    );
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.tickets.composer.send.replyAndClose,
      }),
    );
    await waitFor(() =>
      expect(postEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          json: {
            type: 'reply',
            content: 'Duplicate.',
            then: { transition: 'complete', substatusId: 's-closed' },
          },
        }),
      ),
    );
  });

  it('asks when and why a ticket is postponed, the reason optional', async () => {
    detailAnswer = () => ({
      data: {
        ...detail,
        available: [
          ...detail.available,
          { name: 'pause', to: ['paused'], allowed: true, blockers: [] },
        ],
      },
    });
    await render('/tickets/all/t-1');
    await userEvent.click(
      await screen.findByRole('combobox', {
        // The status beside the title names the status it is at: "Status: New".
        name: new RegExp(`^${enUS.tickets.fields.status}: `, 'u'),
      }),
    );
    await userEvent.click(
      await screen.findByRole('option', {
        name: enUS.tickets.substatus.scheduled,
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: enUS.tickets.lifecycle.pausedUntilTitle,
    });
    expect(
      within(dialog).getByRole('textbox', {
        name: enUS.tickets.lifecycle.pausedReason,
      }),
    ).toBeInTheDocument();
    // The time is required; the reason is not.
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.tickets.lifecycle.pauseConfirm,
      }),
    );
    expect(
      await within(dialog).findByText(
        enUS.tickets.lifecycle.pausedUntilRequired,
      ),
    ).toBeInTheDocument();
  });

  it('marks Reply while the automatic reply has a draft waiting and the box is closed', async () => {
    const answer = api.getMockImplementation()!;
    api.mockImplementation((call: ApiCall) => {
      if (call.path === 'tickets/t-1/agentInsights')
        return {
          data: {
            enabled: true,
            summary: { state: 'none', text: null, at: null },
            triagePending: false,
            customerReply: { runId: 'r-1', waiting: true },
            suggestions: [],
          },
        };
      return answer(call);
    });
    try {
      await render('/tickets/all/t-1');
      const composer = await screen.findByRole('region', {
        name: enUS.tickets.composer.label,
      });
      const reply = await within(composer).findByRole('tab', {
        name: `${enUS.tickets.composer.modes.reply}, ${enUS.tickets.composer.draftWaiting}`,
      });
      expect(reply.querySelector('[data-draft-waiting]')).not.toBeNull();
      // Note carries none.
      expect(
        within(composer)
          .getByRole('tab', { name: enUS.tickets.composer.modes.note })
          .querySelector('[data-draft-waiting]'),
      ).toBeNull();
      // Open, the draft is in front of the colleague: Reply carries no mark.
      await userEvent.click(reply);
      await waitFor(() =>
        expect(
          within(composer).getByRole('tab', {
            name: enUS.tickets.composer.modes.reply,
          }),
        ).toBeInTheDocument(),
      );
      expect(composer.querySelector('[data-draft-waiting]')).toBeNull();
    } finally {
      api.mockImplementation(answer);
    }
  });

  it('takes the mark off Reply once the waiting draft is sent, from its card or from the box it was edited in', async () => {
    const answer = api.getMockImplementation()!;
    let sent = false;
    api.mockImplementation((call: ApiCall) => {
      if (call.path === 'tickets/t-1/agentInsights')
        return {
          data: {
            enabled: true,
            summary: { state: 'none', text: null, at: null },
            triagePending: false,
            customerReply: { runId: 'r-1', waiting: !sent, sent: false },
            suggestions: [],
          },
        };
      if (call.path === 'tickets/t-1/agentDrafts/r-1')
        return {
          data: {
            id: 'r-1',
            kind: 'reply',
            level: 'suggest',
            taskTitle: null,
            approval: null,
            status: 'succeeded',
            stale: false,
            draft: {
              text: 'Clear the cache and try again.',
              answerable: true,
              gap: null,
              citations: [],
            },
          },
        };
      if (call.method === 'POST' && call.path === 'tickets/t-1/entries') {
        const json = call.json as { content: string; agentDraftRunId?: string };
        sent = json.agentDraftRunId === 'r-1';
        return {
          data: {
            entries: [
              {
                id: 'e-sent',
                ticketId: 't-1',
                at: '2026-10-29T09:30:00.000Z',
                type: 'reply',
                actorType: 'person',
                actorId: agent.id,
                actor: agent,
                content: json.content,
                action: null,
                changes: null,
                customerVisible: true,
              },
            ],
            ticket: { ...detail, version: 5 },
          },
        };
      }
      return answer(call);
    });
    try {
      await render('/tickets/all/t-1');
      const composer = await screen.findByRole('region', {
        name: enUS.tickets.composer.label,
      });
      await userEvent.click(
        await within(composer).findByRole('tab', {
          name: `${enUS.tickets.composer.modes.reply}, ${enUS.tickets.composer.draftWaiting}`,
        }),
      );
      // Taken into the box and sent from there, as Edit then Reply does.
      await userEvent.click(
        await within(composer).findByRole('button', {
          name: enUS.ticketAgent.draftUse,
        }),
      );
      await waitFor(() =>
        expect(
          within(composer).getByRole('textbox', {
            name: enUS.tickets.composer.modes.reply,
          }).textContent,
        ).toContain('Clear the cache and try again.'),
      );
      await userEvent.click(
        within(composer).getByRole('button', {
          name: enUS.tickets.composer.send.reply,
        }),
      );
      await waitFor(() => expect(sent).toBe(true));
      // Closed again, Reply waits for nothing: the mark went with the draft, not at the next visit.
      await waitFor(() =>
        expect(
          within(composer).getByRole('tab', {
            name: new RegExp(`^${enUS.tickets.composer.modes.reply}`, 'u'),
          }),
        ).toHaveAttribute('aria-selected', 'false'),
      );
      await waitFor(() =>
        expect(composer.querySelector('[data-draft-waiting]')).toBeNull(),
      );
    } finally {
      api.mockImplementation(answer);
    }
  });

  it('marks Reply too while the automatic reply has handed the ticket to a person', async () => {
    const answer = api.getMockImplementation()!;
    api.mockImplementation((call: ApiCall) => {
      if (call.path === 'tickets/t-1/agentInsights')
        return {
          data: {
            enabled: true,
            summary: { state: 'none', text: null, at: null },
            triagePending: false,
            customerReply: {
              runId: 'r-1',
              waiting: false,
              handoff: { reason: 'noKnowledge', note: '' },
            },
            suggestions: [],
          },
        };
      return answer(call);
    });
    try {
      await render('/tickets/all/t-1');
      const composer = await screen.findByRole('region', {
        name: enUS.tickets.composer.label,
      });
      const reply = await within(composer).findByRole('tab', {
        name: `${enUS.tickets.composer.modes.reply}, ${enUS.tickets.composer.handoffWaiting}`,
      });
      expect(reply.querySelector('[data-draft-waiting]')).not.toBeNull();
    } finally {
      api.mockImplementation(answer);
    }
  });

  it('sets a draft taken into the box aside on closing, its card offering it again on reopening', async () => {
    const answer = api.getMockImplementation()!;
    api.mockImplementation((call: ApiCall) => {
      if (call.path === 'tickets/t-1/agentInsights')
        return {
          data: {
            enabled: true,
            summary: { state: 'none', text: null, at: null },
            triagePending: false,
            customerReply: { runId: 'r-1', waiting: true },
            suggestions: [],
          },
        };
      if (call.path === 'tickets/t-1/agentDrafts/r-1')
        return {
          data: {
            id: 'r-1',
            kind: 'reply',
            level: 'suggest',
            taskTitle: null,
            approval: null,
            status: 'succeeded',
            stale: false,
            draft: {
              text: 'Clear the cache and try again.',
              answerable: true,
              gap: null,
              citations: [],
            },
          },
        };
      return answer(call);
    });
    try {
      await render('/tickets/all/t-1');
      const composer = await screen.findByRole('region', {
        name: enUS.tickets.composer.label,
      });
      const openReply = async () =>
        userEvent.click(
          await within(composer).findByRole('tab', {
            name: new RegExp(`^${enUS.tickets.composer.modes.reply}`),
          }),
        );
      await openReply();
      await userEvent.click(
        await within(composer).findByRole('button', {
          name: enUS.ticketAgent.draftUse,
        }),
      );
      const editor = () =>
        within(composer).getByRole('textbox', {
          name: enUS.tickets.composer.modes.reply,
        });
      await waitFor(() =>
        expect(editor().textContent).toContain(
          'Clear the cache and try again.',
        ),
      );
      await userEvent.click(
        within(composer).getByRole('button', {
          name: enUS.tickets.composer.close,
        }),
      );
      await openReply();
      // Back as it was before Edit: the box empty, the draft on its card.
      expect(
        await within(composer).findByRole('button', {
          name: enUS.ticketAgent.draftUse,
        }),
      ).toBeInTheDocument();
      expect(editor().textContent).not.toContain(
        'Clear the cache and try again.',
      );
    } finally {
      api.mockImplementation(answer);
    }
  });

  it('asks for a draft from the foot of the reply box, apart from what the automatic reply prepared', async () => {
    const answer = api.getMockImplementation()!;
    api.mockImplementation((call: ApiCall) => {
      if (call.path === 'tickets/t-1/agentInsights')
        return {
          data: {
            enabled: true,
            summary: { state: 'none', text: null, at: null },
            triagePending: false,
            customerReply: null,
            suggestions: [],
          },
        };
      if (call.path === 'tickets/t-1/agentDrafts' && call.method === 'POST')
        return { data: { id: 'run-7' } };
      if (call.path.startsWith('tickets/t-1/agentDrafts/'))
        return { data: { id: 'run-7', status: 'running' } };
      return answer(call);
    });
    try {
      await render('/tickets/all/t-1');
      const composer = await screen.findByRole('region', {
        name: enUS.tickets.composer.label,
      });
      await userEvent.click(
        await within(composer).findByRole('tab', {
          name: enUS.tickets.composer.modes.reply,
        }),
      );
      await userEvent.click(
        await within(composer).findByRole('button', {
          name: enUS.ticketAgent.draft,
        }),
      );
      await waitFor(() =>
        expect(
          api.mock.calls.some(
            ([call]) =>
              call.path === 'tickets/t-1/agentDrafts' && call.method === 'POST',
          ),
        ).toBe(true),
      );
      expect(
        await within(composer).findByRole('button', {
          name: new RegExp(enUS.ticketAgent.drafting),
        }),
      ).toBeDisabled();
    } finally {
      api.mockImplementation(answer);
    }
  });

  it('offers no draft while drafting is turned off in Agent settings', async () => {
    const answer = api.getMockImplementation()!;
    api.mockImplementation((call: ApiCall) => {
      if (call.path === 'tickets/t-1/agentInsights')
        return {
          data: {
            enabled: true,
            draft: false,
            summary: { state: 'none', text: null, at: null },
            triagePending: false,
            customerReply: null,
            suggestions: [],
          },
        };
      return answer(call);
    });
    try {
      await render('/tickets/all/t-1');
      const composer = await screen.findByRole('region', {
        name: enUS.tickets.composer.label,
      });
      await userEvent.click(
        await within(composer).findByRole('tab', {
          name: enUS.tickets.composer.modes.reply,
        }),
      );
      await waitFor(() =>
        expect(
          api.mock.calls.some(
            ([call]) => call.path === 'tickets/t-1/agentInsights',
          ),
        ).toBe(true),
      );
      expect(
        within(composer).queryByRole('button', {
          name: enUS.ticketAgent.draft,
        }),
      ).toBeNull();
    } finally {
      api.mockImplementation(answer);
    }
  });

  it('asks the assistant beside Reply and Note, not in the side panel', async () => {
    const answer = api.getMockImplementation()!;
    api.mockImplementation((call: ApiCall) => {
      if (call.path === 'tickets/t-1/agentInsights')
        return {
          data: {
            enabled: true,
            summary: { state: 'none', text: null, at: null },
            triagePending: false,
            customerReply: null,
            suggestions: [],
          },
        };
      if (call.path === 'tickets/t-1/assistant')
        return { data: { enabled: true, running: false, messages: [] } };
      if (call.path === 'tickets/t-1/agentDrafts' && call.method === 'POST')
        return { data: { id: 'd-1', status: 'queued' } };
      if (call.path === 'tickets/t-1/agentDrafts/d-1')
        return {
          data: {
            id: 'd-1',
            kind: 'draft',
            status: 'queued',
            stale: false,
            draft: null,
            taskTitle: null,
            approval: null,
          },
        };
      return answer(call);
    });
    try {
      await render('/tickets/all/t-1');
      const panel = await screen.findByRole('region', {
        name: enUS.ticketAgent.summary,
      });
      const composer = await screen.findByRole('region', {
        name: enUS.tickets.composer.label,
      });
      // The conversation is at the conversation's foot, beside Reply and Note, not in the side panel.
      expect(
        within(panel).queryByRole('textbox', {
          name: enUS.ticketAgent.assistantPlaceholder,
        }),
      ).not.toBeInTheDocument();
      await userEvent.click(
        await within(composer).findByRole('button', {
          name: enUS.ticketAgent.ask,
        }),
      );
      expect(
        await within(composer).findByRole('textbox', {
          name: enUS.ticketAgent.assistantPlaceholder,
        }),
      ).toHaveFocus();
    } finally {
      api.mockImplementation(answer);
    }
  });

  it('drops the assistant button\u2019s words first when the row is too narrow, and takes them back when it widens', async () => {
    const answer = api.getMockImplementation()!;
    api.mockImplementation((call: ApiCall) => {
      if (call.path === 'tickets/t-1/agentInsights')
        return {
          data: {
            enabled: true,
            summary: { state: 'none', text: null, at: null },
            triagePending: false,
            customerReply: null,
            suggestions: [],
          },
        };
      if (call.path === 'tickets/t-1/assistant')
        return { data: { enabled: true, running: false, messages: [] } };
      return answer(call);
    });
    // The DOM here lays nothing out: each label reports itself cut short (40 of its 80) until the row is widened.
    let narrow = true;
    const observers: Array<() => void> = [];
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(private readonly callback: () => void) {
        observers.push(() => this.callback());
      }
      observe(): void {}
      disconnect(): void {}
    } as unknown as typeof ResizeObserver;
    const label = (element: HTMLElement) =>
      element.hasAttribute('data-row-label');
    const clientWidth = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        if (label(this)) return narrow ? 40 : 80;
        return narrow ? 300 : 500;
      });
    const scrollWidth = vi
      .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return label(this) ? 80 : 0;
      });
    try {
      await render('/tickets/all/t-1');
      const composer = await screen.findByRole('region', {
        name: enUS.tickets.composer.label,
      });
      // Narrow: the assistant's icon alone, still named, its name on hover; Reply and Note keep their words.
      const ask = await within(composer).findByRole('button', {
        name: enUS.ticketAgent.ask,
      });
      await vi.waitFor(() =>
        expect(ask).toHaveAttribute('title', enUS.ticketAgent.ask),
      );
      expect(ask).not.toHaveTextContent(enUS.ticketAgent.ask);
      expect(
        within(composer).getByRole('tab', {
          name: enUS.tickets.composer.modes.reply,
        }),
      ).toHaveTextContent(enUS.tickets.composer.modes.reply);
      // Wide enough for every label again: the words come back.
      narrow = false;
      act(() => observers.forEach((notify) => notify()));
      await vi.waitFor(() =>
        expect(
          within(composer).getByRole('button', { name: enUS.ticketAgent.ask }),
        ).toHaveTextContent(enUS.ticketAgent.ask),
      );
    } finally {
      clientWidth.mockRestore();
      scrollWidth.mockRestore();
      globalThis.ResizeObserver = original;
      api.mockImplementation(answer);
    }
  });

  it('puts the number and the actions in a bar across the page from lg up, once', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === '(min-width: 1024px)',
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      await render('/tickets/all/t-1');
      const heading = await screen.findByRole('heading', { level: 1 });
      const status = await screen.findAllByRole('combobox', {
        name: new RegExp(`^${enUS.tickets.fields.status}: `, 'u'),
      });
      expect(status).toHaveLength(1);
      // The bar is no part of the header: the number and the status stand outside it.
      const header = heading.closest('header')!;
      expect(header).not.toContainElement(status[0]!);
      expect(within(header).queryByText('#1024')).not.toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });

  it('shows the timeline or the side column, one at a time, below lg, by the Details button', async () => {
    await render('/tickets/all/t-1');
    const details = await screen.findByRole('button', {
      name: enUS.tickets.detail.panes.details,
    });
    expect(details).toHaveAttribute('aria-pressed', 'false');
    const aside = document.querySelector('aside');
    expect(aside).toHaveClass('max-lg:hidden');

    await userEvent.click(details);
    expect(details).toHaveAttribute('aria-pressed', 'true');
    expect(aside).not.toHaveClass('max-lg:hidden');
    expect(
      screen.getByRole('region', { name: enUS.tickets.composer.label })
        .parentElement,
    ).toHaveClass('max-lg:hidden');

    // Pressed again, the timeline is back.
    await userEvent.click(details);
    expect(aside).toHaveClass('max-lg:hidden');
  });

  it('keeps its two actions, opening the box of the one chosen and switching it, words kept', async () => {
    await render('/tickets/all/t-1');
    const composer = await screen.findByRole('region', {
      name: enUS.tickets.composer.label,
    });
    const tab = (mode: 'reply' | 'note') =>
      within(composer).getByRole('tab', {
        name: enUS.tickets.composer.modes[mode],
      });
    expect(tab('reply')).toBeInTheDocument();
    // A customer writes their own messages: nobody records one for them.
    expect(within(composer).getAllByRole('tab')).toHaveLength(2);
    expect(within(composer).queryByRole('textbox')).not.toBeInTheDocument();

    await userEvent.click(tab('note'));
    const box = within(composer).getByRole('textbox', {
      name: enUS.tickets.composer.modes.note,
    });
    await waitFor(() => expect(box).toHaveFocus());
    expect(tab('note')).toHaveAttribute('aria-selected', 'true');

    // Switching keeps the words, and replying says to whom.
    await userEvent.type(box, 'Called back');
    await userEvent.click(tab('reply'));
    const again = within(composer).getByRole('textbox', {
      name: enUS.tickets.composer.modes.reply,
    });
    expect(again).toHaveValue('Called back');
    expect(tab('reply')).toHaveAttribute('aria-selected', 'true');
    expect(
      within(composer).getByText(
        enUS.tickets.composer.heading.reply.replace(
          '{{name}}',
          detail.contact.name,
        ),
      ),
    ).toBeInTheDocument();

    // Closing keeps them too, by its button or by Escape, focus going to the row of actions and no one of them.
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.tickets.composer.close,
      }),
    );
    expect(within(composer).queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(tab('reply'));
    // The box takes the caret in an effect: Escape is pressed in it, not before it has it.
    await waitFor(() =>
      expect(within(composer).getByRole('textbox')).toHaveFocus(),
    );
    await userEvent.keyboard('{Escape}');
    expect(within(composer).queryByRole('textbox')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(within(composer).getByRole('tablist')).toHaveFocus(),
    );
    await userEvent.click(tab('reply'));
    expect(within(composer).getByRole('textbox')).toHaveValue('Called back');
    // Drafts outlive the page: not left for the next test.
    await userEvent.clear(within(composer).getByRole('textbox'));
  });

  it('asks before a reply goes untranslated to a customer who reads another language, and sends a translation with what was written', async () => {
    translationsAnswer = () => ({
      data: [],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'ja',
        customerLanguageSource: 'detected',
      },
    });
    replyTranslation = vi.fn(() => ({
      data: { runId: 'run-1', text: '修正しました。' },
    }));
    postEntry = vi.fn((call: ApiCall) => ({
      data: {
        entries: [
          {
            id: 'e-2',
            ticketId: 't-1',
            at: '2026-10-29T09:30:00.000Z',
            type: 'reply',
            actorType: 'person',
            actorId: agent.id,
            actor: agent,
            content: (call.json as { content: string }).content,
            action: null,
            changes: null,
            customerVisible: true,
          },
        ],
        ticket: detail,
      },
    }));
    await render('/tickets/all/t-1');
    const composer = await openComposer();
    const box = within(composer).getByRole('textbox');
    await userEvent.click(box);
    await userEvent.type(box, 'Fixed');
    const send = () =>
      within(composer).getByRole('button', {
        name: enUS.tickets.composer.send.reply,
      });
    await waitFor(() =>
      expect(
        within(composer).getByRole('button', { name: /Japanese/u }),
      ).toBeInTheDocument(),
    );
    // Forgotten: asked first, and nothing goes.
    await userEvent.click(send());
    const question = await screen.findByRole('alertdialog');
    expect(postEntry).not.toHaveBeenCalled();
    // Translated from the question: the box holds the translation, what was written in view beside it.
    await userEvent.click(
      within(question).getByRole('button', { name: /Japanese/u }),
    );
    await waitFor(() =>
      expect(within(composer).getByRole('textbox')).toHaveTextContent(
        '修正しました。',
      ),
    );
    expect(within(composer).getByText('Fixed')).toBeInTheDocument();
    // Translated: sent without asking, with what was written kept for the team.
    await userEvent.click(send());
    await waitFor(() =>
      expect(postEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          json: expect.objectContaining({
            content: '修正しました。',
            // Too short for its words to tell their language: none is said, rather than a guess.
            original: { content: 'Fixed', language: null },
          }),
        }),
      ),
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('sends a reply written in the customer’s language without asking to translate it', async () => {
    translationsAnswer = () => ({
      data: [],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'ja',
        customerLanguageSource: 'detected',
      },
    });
    postEntry = vi.fn((call: ApiCall) => ({
      data: {
        entries: [
          {
            id: 'e-2',
            ticketId: 't-1',
            at: '2026-10-29T09:30:00.000Z',
            type: 'reply',
            actorType: 'person',
            actorId: agent.id,
            actor: agent,
            content: (call.json as { content: string }).content,
            action: null,
            changes: null,
            customerVisible: true,
          },
        ],
        ticket: detail,
      },
    }));
    await render('/tickets/all/t-1');
    const composer = await openComposer();
    const box = within(composer).getByRole('textbox');
    await userEvent.click(box);
    // Japanese by its kana: written for the customer already.
    await userEvent.type(box, '調査しております。');
    // Nothing due: the translate icon is not tinted as the step to take.
    await waitFor(() =>
      expect(
        within(composer).getByRole('button', {
          name: enUS.tickets.translation.translate,
        }),
      ).toBeInTheDocument(),
    );
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.tickets.composer.send.reply,
      }),
    );
    await waitFor(() =>
      expect(postEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          json: expect.objectContaining({ content: '調査しております。' }),
        }),
      ),
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('translates the reply into a language chosen from its translate icon, the customer’s first, and says when it is in that one already', async () => {
    translationsAnswer = () => ({
      data: [],
      meta: {
        enabled: true,
        teamLanguage: 'zh-CN',
        customerLanguage: 'ja',
        customerLanguageSource: 'detected',
      },
    });
    const putLanguage = vi.fn(() => ({ data: {} }));
    const answer = api.getMockImplementation();
    api.mockImplementation((call: ApiCall) =>
      call.method === 'PUT' && call.path === 'tickets/t-1/customerLanguage'
        ? putLanguage()
        : answer?.(call),
    );
    replyTranslation = vi.fn((call: ApiCall) => ({
      data: {
        runId: 'run-1',
        text: (call.json as { language: string }).language.startsWith('ja')
          ? '修正しました。'
          : 'Fixed it.',
      },
    }));
    await render('/tickets/all/t-1');
    const composer = await openComposer();
    const box = within(composer).getByRole('textbox');
    await userEvent.click(box);
    await userEvent.type(box, '已修复');
    // The icon names the step due, into the customer's language; its menu lists theirs first, marked as theirs.
    const choose = async (language: RegExp) => {
      await userEvent.click(
        await within(composer).findByRole('button', {
          name: /^Translate/u,
        }),
      );
      const items = await screen.findAllByRole('menuitem');
      expect(items[0]).toHaveTextContent(
        `Japanese${enUS.tickets.replyLanguage.customerLanguage}`,
      );
      await userEvent.click(
        items.find((item) => language.test(item.textContent ?? ''))!,
      );
    };
    expect(
      await within(composer).findByRole('button', {
        name: 'Translate into Japanese',
      }),
    ).toBeInTheDocument();
    await choose(/^Japanese/u);
    await waitFor(() =>
      expect(within(composer).getByRole('textbox')).toHaveTextContent(
        '修正しました。',
      ),
    );
    // Inside the box: that it holds a translation, into which language, and the way back.
    expect(
      within(composer).getByText(
        enUS.tickets.replyLanguage.translated.replace(
          '{{language}}',
          'Japanese',
        ),
      ),
    ).toBeInTheDocument();
    expect(
      within(composer).getByRole('button', {
        name: enUS.tickets.replyLanguage.restore,
      }),
    ).toBeInTheDocument();
    // Into English: from what was written, not from the translation.
    await choose(/^English/u);
    await waitFor(() =>
      expect(within(composer).getByRole('textbox')).toHaveTextContent(
        'Fixed it.',
      ),
    );
    expect(replyTranslation).toHaveBeenLastCalledWith(
      expect.objectContaining({
        json: { text: '已修复', language: 'en-US' },
      }),
    );
    // This reply's language only: nothing is kept on the ticket for the next.
    expect(putLanguage).not.toHaveBeenCalled();
    // English again: it is in English already, said in passing, with no model asked.
    await choose(/^English/u);
    expect(
      await screen.findByText(
        enUS.tickets.replyLanguage.alreadyIn.replace('{{language}}', 'English'),
      ),
    ).toBeInTheDocument();
    expect(replyTranslation).toHaveBeenCalledTimes(2);
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.tickets.replyLanguage.restore,
      }),
    );
    await userEvent.clear(within(composer).getByRole('textbox'));
  });

  it('keeps the send button grey while nothing is written, and sends nothing', async () => {
    await render('/tickets/all/t-1');
    const composer = await openComposer();
    const send = within(composer).getByRole('button', {
      name: enUS.tickets.composer.send.reply,
    });
    expect(send).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(send);
    // ⌘/Ctrl Enter neither.
    within(composer).getByRole('textbox').focus();
    await userEvent.keyboard('{Meta>}{Enter}{/Meta}');
    expect(
      within(composer).queryByText(enUS.attachments.contentOrFiles),
    ).not.toBeInTheDocument();
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: 'POST', path: 'tickets/t-1/entries' }),
    );
  });

  it('is read-only for who does not handle the ticket', async () => {
    detailAnswer = () => ({
      data: { ...detail, can: { handle: false, assign: false } },
    });
    await render('/tickets/all/t-1');

    expect(
      await screen.findByText(enUS.tickets.detail.readOnly),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: enUS.tickets.composer.label }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: enUS.tickets.transitions.pause }),
    ).not.toBeInTheDocument();
  });

  it.each([false, true])(
    'can show only customer messages with mail association %s',
    async (hasMailThread) => {
      if (hasMailThread)
        detailAnswer = () => ({
          data: {
            ...detail,
            source: 'manual',
            portalVisible: false,
            hasMailThread: true,
          },
        });
      const entry = (id: string, type: string, content: string) => ({
        ...entries.data[0],
        id,
        type,
        content,
        action: null,
        changes: null,
      });
      entriesAnswer = () => ({
        ...entries,
        data: [
          ...entries.data,
          entry('e-reply', 'reply', 'We are on it'),
          entry('e-note', 'note', 'Looks like the certificate'),
        ],
      });
      await render('/tickets/all/t-1');
      await screen.findByText('Looks like the certificate');
      // A toggle beside the ticket's menu where there is room (a check in that menu on a phone).
      const toggle = screen.getByRole('button', {
        name: enUS.tickets.timeline.customerOnly,
      });
      await userEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText('We are on it')).toBeInTheDocument();
      expect(screen.queryByText('Looks like the certificate')).toBeNull();
      expect(
        within(
          screen.getByRole('region', { name: enUS.tickets.timeline.label }),
        ).queryByText(/Agent One changed/u),
      ).toBeNull();

      // The timeline says it shows the customer's words alone, with the way back to everything.
      await userEvent.click(
        screen.getByRole('button', { name: enUS.tickets.timeline.showAll }),
      );
      expect(
        screen.getByText('Looks like the certificate'),
      ).toBeInTheDocument();
    },
  );

  it('closes the ticket menu on a phone once its customer-only check is chosen', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === '(max-width: 767px)',
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      await render('/tickets/all/t-1');
      await screen.findByRole('heading', { level: 1 });
      await userEvent.click(
        screen.getAllByRole('button', {
          name: enUS.support.actions.moreActions,
        })[0]!,
      );
      await userEvent.click(
        await screen.findByRole('menuitemcheckbox', {
          name: enUS.tickets.timeline.customerOnly,
        }),
      );
      // The timeline changed under it: the menu is gone, and the timeline says what it shows.
      await waitFor(() =>
        expect(screen.queryByRole('menuitemcheckbox')).toBeNull(),
      );
      expect(
        screen.getByRole('button', { name: enUS.tickets.timeline.showAll }),
      ).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });

  it('reads the ticket and its messages again every minute, with no Refresh', async () => {
    const setInterval = vi.spyOn(window, 'setInterval');
    await render('/tickets/all/t-1');
    const heading = await screen.findByRole('heading', { name: summary.title });
    const page = await screen.findByRole('region', {
      name: enUS.tickets.timeline.label,
    });
    expect(
      within(heading.closest('header')!).queryByRole('button', {
        name: enUS.actions.refresh,
      }),
    ).toBeNull();
    entriesAnswer = () => ({
      ...entries,
      data: [
        ...entries.data,
        {
          ...entries.data[0],
          id: 'e-later',
          type: 'customerMessage',
          actorType: 'customer',
          content: 'Any news?',
          action: null,
          changes: null,
        },
      ],
    });
    act(() => {
      for (const [tick, delay] of setInterval.mock.calls)
        if (delay === 60_000) (tick as () => void)();
    });
    expect(await within(page).findByText('Any news?')).toBeInTheDocument();
    setInterval.mockRestore();
  });

  describe('editing an internal note', () => {
    const note = (actorId: string) => ({
      id: 'e-note',
      ticketId: 't-1',
      at: '2026-10-29T09:30:00.000Z',
      type: 'note',
      actorType: 'person',
      actorId,
      actor: { id: actorId, name: 'Agent One' },
      content: 'Looks like the certificate',
      action: null,
      changes: null,
      customerVisible: false,
      editedAt: null,
      files: [],
    });

    const openMenu = async (): Promise<void> => {
      const message = (
        await screen.findByText('Looks like the certificate')
      ).closest('article')!;
      await userEvent.click(
        within(message).getByRole('button', {
          name: enUS.tickets.timeline.more,
        }),
      );
    };

    it('lets its author correct it, and says it was edited', async () => {
      entriesAnswer = () => ({ ...entries, data: [note(agent.id)] });
      const patched = vi.fn();
      const original = api.getMockImplementation()!;
      api.mockImplementation((call: ApiCall) => {
        if (
          call.method === 'PATCH' &&
          call.path === 'tickets/t-1/entries/e-note'
        ) {
          patched(call);
          return {
            data: {
              ...note(agent.id),
              content: 'It was the certificate',
              editedAt: '2026-10-29T10:00:00.000Z',
            },
          };
        }
        return original(call);
      });
      try {
        await render('/tickets/all/t-1');
        await openMenu();
        await userEvent.click(
          await screen.findByRole('menuitem', {
            name: enUS.tickets.noteEdit.action,
          }),
        );
        const box = await screen.findByRole('textbox', {
          name: enUS.tickets.noteEdit.label,
        });
        await userEvent.clear(box);
        await userEvent.type(box, 'It was the certificate');
        await userEvent.click(
          screen.getByRole('button', { name: enUS.tickets.noteEdit.save }),
        );

        expect(await screen.findByText('It was the certificate')).toBeVisible();
        expect(screen.getByText(enUS.tickets.noteEdit.edited)).toBeVisible();
        expect(patched).toHaveBeenCalledOnce();
        expect(patched.mock.calls[0]?.[0].json).toEqual({
          content: 'It was the certificate',
        });
      } finally {
        api.mockImplementation(original);
      }
    });

    it('offers a colleague’s note its link and words, not editing', async () => {
      entriesAnswer = () => ({ ...entries, data: [note('someone-else')] });
      await render('/tickets/all/t-1');
      await openMenu();

      expect(
        await screen.findByRole('menuitem', {
          name: enUS.tickets.timeline.copyLink,
        }),
      ).toBeVisible();
      expect(
        screen.getByRole('menuitem', {
          name: enUS.tickets.timeline.copyMessage,
        }),
      ).toBeVisible();
      expect(
        screen.queryByRole('menuitem', { name: enUS.tickets.noteEdit.action }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('menuitem', {
          name: enUS.tickets.noteDelete.action,
        }),
      ).not.toBeInTheDocument();
    });

    it('deletes its author’s note once confirmed, leaving a line that says who deleted it', async () => {
      entriesAnswer = () => ({ ...entries, data: [note(agent.id)] });
      const deleted = vi.fn();
      const original = api.getMockImplementation()!;
      api.mockImplementation((call: ApiCall) => {
        if (
          call.method === 'DELETE' &&
          call.path === 'tickets/t-1/entries/e-note'
        ) {
          deleted(call);
          return { data: { ...note(agent.id), content: null } };
        }
        return original(call);
      });
      try {
        await render('/tickets/all/t-1');
        await openMenu();
        await userEvent.click(
          await screen.findByRole('menuitem', {
            name: enUS.tickets.noteDelete.action,
          }),
        );
        const dialog = await screen.findByRole('alertdialog', {
          name: enUS.tickets.noteDelete.title,
        });
        // Nothing goes before it is confirmed.
        expect(deleted).not.toHaveBeenCalled();
        await userEvent.click(
          within(dialog).getByRole('button', {
            name: enUS.support.actions.delete,
          }),
        );
        await waitFor(() => expect(deleted).toHaveBeenCalledOnce());
        expect(
          await screen.findByText(
            enUS.tickets.noteDelete.line.replace('{{name}}', agent.name),
            { exact: false },
          ),
        ).toBeVisible();
        expect(
          screen.queryByText('Looks like the certificate'),
        ).not.toBeInTheDocument();
      } finally {
        api.mockImplementation(original);
      }
    });

    it('offers an agent’s note for deletion to whoever handles the ticket, not editing', async () => {
      entriesAnswer = () => ({
        ...entries,
        data: [
          {
            ...note('x'),
            actorType: 'agent',
            actorId: null,
            actor: null,
            agentCapability: 'investigation',
          },
        ],
      });
      await render('/tickets/all/t-1');
      await openMenu();
      expect(
        await screen.findByRole('menuitem', {
          name: enUS.tickets.noteDelete.action,
        }),
      ).toBeVisible();
      expect(
        screen.queryByRole('menuitem', { name: enUS.tickets.noteEdit.action }),
      ).not.toBeInTheDocument();
    });

    it('opens an agent’s process from its name, not its time: an investigation’s note and what triage set', async () => {
      entriesAnswer = () => ({
        ...entries,
        data: [
          {
            ...note('x'),
            actorType: 'agent',
            actorId: null,
            actor: null,
            agentCapability: 'investigation',
            agentRunId: 'run-look',
          },
          {
            ...note('x'),
            id: 'e-triage',
            type: 'activity',
            content: null,
            actorType: 'agent',
            actorId: null,
            actor: null,
            agentCapability: 'triage',
            agentRunId: 'run-triage',
            changes: [{ field: 'priority', from: 'normal', to: 'low' }],
          },
        ],
      });
      await render('/tickets/all/t-1');
      const article = (
        await screen.findByText('Looks like the certificate')
      ).closest('article')!;
      const header = article.querySelector('header')!;
      const name = within(header).getByRole('link', {
        name: new RegExp(`^${enUS.agentSource.view}: `, 'u'),
      });
      expect(name.getAttribute('href')).toContain('run-look');
      expect(name.querySelector('time')).toBeNull();
      expect(header.querySelector('time')?.closest('a')).toBeNull();
      const triage = screen.getByRole('link', {
        name: `${enUS.agentSource.view}: ${enUS.tickets.timeline.agents.triage}`,
      });
      expect(triage.getAttribute('href')).toContain('run-triage');
      expect(
        triage.closest('p')?.querySelector('time')?.closest('a'),
      ).toBeNull();
    });

    it('shows a deleted note as the line saying who deleted it', async () => {
      entriesAnswer = () => ({
        ...entries,
        data: [
          {
            ...note('someone-else'),
            content: null,
            deletedAt: '2026-10-29T10:00:00.000Z',
            deletedBy: { id: 'u-2', name: 'Lee' },
          },
        ],
      });
      await render('/tickets/all/t-1');
      expect(
        await screen.findByText(
          enUS.tickets.noteDelete.line.replace('{{name}}', 'Lee'),
          { exact: false },
        ),
      ).toBeVisible();
    });

    it('goes to the message a link names', async () => {
      entriesAnswer = () => ({ ...entries, data: [note(agent.id)] });
      await render('/tickets/all/t-1#entry-e-note');
      await screen.findByText('Looks like the certificate');

      await waitFor(() =>
        expect(document.activeElement).toHaveAttribute(
          'data-entry-id',
          'e-note',
        ),
      );
    });
  });

  it('says a ticket that is gone does not exist, without Retry', async () => {
    detailAnswer = () => apiError(404, 'TICKET_NOT_FOUND');
    await render('/tickets/all/t-1');

    expect(
      await screen.findByText(enUS.tickets.error.notFound),
    ).toBeInTheDocument();
    // The list stays beside it, with another ticket a click away.
    expect(
      await screen.findByRole('navigation', { name: enUS.tickets.title }),
    ).toHaveTextContent(summary.title);
    expect(
      screen.queryByRole('button', { name: 'Retry' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: enUS.navigation.back }),
    ).toBeInTheDocument();
  });

  it('edits the title from the latest ticket', async () => {
    const patch = vi.fn((call: ApiCall) => ({
      data: {
        ...detail,
        title: (call.json as { title: string }).title,
        version: 4,
      },
    }));
    patchTicket = patch;
    const view = await render('/tickets/all/t-1/edit');

    const dialog = await screen.findByRole('dialog', {
      name: enUS.tickets.edit.title,
    });
    const title = await within(dialog).findByRole('textbox', {
      name: new RegExp(enUS.tickets.fields.title, 'u'),
    });
    await userEvent.clear(title);
    await userEvent.type(title, 'Console blank after login');
    fireEvent.submit(title.closest('form')!);

    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith(
        expect.objectContaining({
          json: { version: 3, title: 'Console blank after login' },
        }),
      ),
    );
    await waitFor(() =>
      expect(view.toasts()).toEqual([
        expect.objectContaining({ title: 'Saved ticket #1024' }),
      ]),
    );
  });

  it('offers to change the service only when there is another of the company’s to follow', async () => {
    const option = (id: string, companyServiceId: string | null) => ({
      id,
      name: id,
      isDefault: companyServiceId === null,
      companyServiceId,
      startDate: null,
      endDate: null,
      termStatus: null,
    });
    const current = (
      detail as unknown as { readonly service: { readonly id: string } }
    ).service.id;
    const changeable = async (): Promise<boolean> => {
      await render('/tickets/all/t-1');
      await (await customerCard()).findByText(detail.company.name);
      await waitFor(() => expect(servicesAsked()).toBe(true));
      // The row turns editable once the options have answered.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      const row = screen.queryByRole('button', {
        name: enUS.tickets.fields.service,
      });
      cleanup();
      api.mockClear();
      return row !== null;
    };

    try {
      // The one it holds, with the catalog default as the fallback: nothing to choose.
      serviceOptions = [option(current, 'cs-1'), option('default', null)];
      expect(await changeable()).toBe(false);
      // Only the default.
      serviceOptions = [option(current, null)];
      expect(await changeable()).toBe(false);
      // Several held.
      serviceOptions = [option(current, 'cs-1'), option('other', 'cs-2')];
      expect(await changeable()).toBe(true);
      // One held, which the ticket is not on.
      serviceOptions = [option('other', 'cs-2')];
      expect(await changeable()).toBe(true);
    } finally {
      serviceOptions = [];
    }
  });

  it('shows the actual time of a message on a click, keeping the relative one in the line', async () => {
    await render('/tickets/all/t-1');
    const article = await screen.findByRole('article', {
      name: enUS.tickets.timeline.description,
    });
    const time = article.querySelector('time')!;
    expect(time.textContent).toMatch(/ago|now|yesterday|in |next|last/u);
    expect(time).not.toHaveAttribute('title');

    await userEvent.click(time);
    expect(
      await screen.findByText(
        new Intl.DateTimeFormat('en-US', {
          dateStyle: 'full',
          timeStyle: 'medium',
        }).format(new Date(time.dateTime)),
      ),
    ).toBeInTheDocument();
  });

  it.each([null, 'destination-1'])(
    'enables email replies only on an unmerged ticket (%s)',
    async (mergedIntoId) => {
      detailAnswer = () => ({
        data: {
          ...detail,
          source: 'email',
          hasMailThread: true,
          portalVisible: false,
          mergedIntoId,
        },
      });
      await render('/tickets/all/t-1');
      const composer = await screen.findByRole('region', {
        name: enUS.tickets.composer.label,
      });
      const reply = within(composer).getByRole('tab', {
        name: enUS.tickets.composer.modes.reply,
      });
      if (mergedIntoId) expect(reply).toBeDisabled();
      else expect(reply).toBeEnabled();
    },
  );

  it.each([
    ['manual', true],
    ['email', false],
  ] as const)(
    'uses the actual mail association for %s source replies',
    async (source, hasMailThread) => {
      detailAnswer = () => ({
        data: { ...detail, source, portalVisible: false, hasMailThread },
      });
      await render('/tickets/all/t-1');
      const composer = await screen.findByRole('region', {
        name: enUS.tickets.composer.label,
      });
      const reply = within(composer).getByRole('tab', {
        name: enUS.tickets.composer.modes.reply,
      });
      if (hasMailThread) expect(reply).toBeEnabled();
      else expect(reply).toBeDisabled();
    },
  );

  it('cannot reply on a ticket the portal does not show, and writes a note', async () => {
    detailAnswer = () => ({ data: { ...detail, portalVisible: false } });
    await render('/tickets/all/t-1');
    const composer = await screen.findByRole('region', {
      name: enUS.tickets.composer.label,
    });
    expect(
      within(composer).getByRole('tab', {
        name: enUS.tickets.composer.modes.reply,
      }),
    ).toBeDisabled();
    await userEvent.click(
      within(composer).getByRole('tab', {
        name: enUS.tickets.composer.modes.note,
      }),
    );
    expect(
      await within(composer).findByRole('button', {
        name: enUS.tickets.composer.send.note,
      }),
    ).toBeInTheDocument();
  });

  it('shows participants by name and avatar, leaving out the owner', async () => {
    const other = { id: 'u-other', name: 'Other Person' };
    detailAnswer = () => ({
      data: {
        ...detail,
        ownerId: other.id,
        owner: other,
        participants: [other, agent],
      },
    });
    await render('/tickets/all/t-1');
    const label = await screen.findByText(enUS.tickets.fields.participants);
    // The smallest box holding both the label and the person is the row.
    await screen.findByText(other.name);
    await waitFor(() => {
      let row: HTMLElement = label;
      while (row.parentElement && !row.textContent?.includes(agent.name))
        row = row.parentElement;
      expect(row).toHaveTextContent(agent.name);
      expect(row).not.toHaveTextContent(other.name);
    });
  });

  it('marks each person in the owner menu with their avatar', async () => {
    detailAnswer = () => ({
      data: { ...detail, can: { ...detail.can, assign: true } },
    });
    await render('/tickets/all/t-1', {
      'composite:support.tickets': ['view', 'handle', 'assign'],
    });
    // The card shows the owner as a value: a double click edits it, opening the menu.
    await userEvent.dblClick(
      await screen.findByRole('button', { name: enUS.tickets.fields.owner }),
    );
    // Nobody's choice carries the lists' dashed circle; each person their avatar.
    const nobody = await screen.findByRole('option', {
      name: enUS.tickets.unassigned,
    });
    expect(nobody.querySelector('.border-dashed')).not.toBeNull();
    const option = await screen.findByRole('option', { name: agent.name });
    expect(
      option.querySelector('[data-slot="avatar-fallback"]'),
    ).toHaveTextContent(avatarInitials(agent.name));
  });

  it('offers Claim on a ticket nobody owns, in place of the read-only note, and is then the owner', async () => {
    const unowned = {
      ...detail,
      ownerId: null,
      owner: null,
      can: { handle: false, assign: false, claim: true },
    };
    detailAnswer = () => ({ data: unowned });
    const claim = vi.fn(() => ({
      data: {
        ...detail,
        can: { handle: true, assign: false, claim: false },
      },
    }));
    claimAnswer = claim;
    await render('/tickets/all/t-1');

    expect(
      await screen.findByText(enUS.tickets.claim.readOnly),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: enUS.tickets.composer.label }),
    ).not.toBeInTheDocument();
    const [button] = screen.getAllByRole('button', {
      name: enUS.tickets.claim.action,
    });
    await userEvent.click(button!);
    await waitFor(() =>
      expect(claim).toHaveBeenCalledWith(
        expect.objectContaining({ json: { version: detail.version } }),
      ),
    );
    // It can be handled now: the composer takes the note's place.
    expect(
      await screen.findByRole('region', { name: enUS.tickets.composer.label }),
    ).toBeInTheDocument();
  });

  it('shows one company row: its logo and short name, the full name only on hover', async () => {
    detailAnswer = () => ({
      data: { ...detail, company: { ...detail.company, shortName: 'Acme' } },
    });
    await render('/tickets/all/t-1');
    const card = await screen.findByRole('region', {
      name: enUS.tickets.cards.customer,
    });
    const shortName = await within(card).findByText('Acme');
    const logoLine = shortName.closest('span.flex');
    expect(
      logoLine?.querySelector('[data-slot="company-logo"]'),
    ).not.toBeNull();
    // On one line, the full name only in its tooltip, as a pointer over it or a tap opens it.
    expect(within(card).queryByText(detail.company.name)).toBeNull();
    expect(shortName).toHaveClass('truncate');
    await userEvent.hover(shortName);
    expect(
      await screen.findByText(detail.company.name, {
        selector: '[data-slot="tooltip-content"]',
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(enUS.companies.fields.shortName),
    ).not.toBeInTheDocument();
  });

  it('shows a company without a short name once, beside its logo', async () => {
    detailAnswer = () => ({
      data: { ...detail, company: { ...detail.company, shortName: null } },
    });
    await render('/tickets/all/t-1');
    const card = await screen.findByRole('region', {
      name: enUS.tickets.cards.customer,
    });
    const name = await within(card).findByText(detail.company.name);
    expect(name).not.toHaveClass('text-muted-foreground');
    expect(within(card).getAllByText(detail.company.name)).toHaveLength(1);
  });

  it('opens the company and the contact in drawers, for who may view them, from a ticket list only', async () => {
    await render('/with-drawers/t-1', {
      ...handler,
      'composite:support.companies': ['view'],
      'composite:support.contacts': ['view'],
    });
    expect(
      await (
        await customerCard()
      ).findByRole('link', { name: detail.company.name }),
    ).toHaveAttribute('href', '/with-drawers/t-1/companies/c-1');
    expect(
      screen.getByRole('link', { name: detail.contact.name }),
    ).toHaveAttribute('href', '/with-drawers/t-1/contacts/p-1');
    cleanup();

    // No right to view them: their names as text.
    await render('/with-drawers/t-1');
    expect(
      await (await customerCard()).findByText(detail.company.name),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: detail.company.name }),
    ).not.toBeInTheDocument();
    cleanup();

    // Under another page, no drawer is mounted to open.
    await render('/tickets/all/t-1', {
      ...handler,
      'composite:support.companies': ['view'],
    });
    expect(
      await (await customerCard()).findByText(detail.company.name),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: detail.company.name }),
    ).not.toBeInTheDocument();
  });
});

describe('ticket dialogs and filters', () => {
  it('shows a ticket gone on save inside the edit dialog, with Close', async () => {
    patchTicket = () => apiError(404, 'TICKET_NOT_FOUND');
    await render('/tickets/all/t-1/edit');

    const dialog = await screen.findByRole('dialog', {
      name: enUS.tickets.edit.title,
    });
    const title = await within(dialog).findByRole('textbox', {
      name: new RegExp(enUS.tickets.fields.title, 'u'),
    });
    await userEvent.type(title, '!');
    fireEvent.submit(title.closest('form')!);

    expect(
      await within(dialog).findByText(enUS.tickets.error.notFound),
    ).toBeInTheDocument();
    // The footer's Close, beside the dialog's own × button (the footer can settle a render after the message).
    await waitFor(() =>
      expect(
        within(dialog).getAllByRole('button', { name: enUS.actions.close }),
      ).toHaveLength(2),
    );
    expect(
      within(dialog).queryByRole('button', { name: enUS.actions.save }),
    ).not.toBeInTheDocument();
  });

  it('names an owner filter from the people list when no row carries it', async () => {
    listAnswer = () => page([]);
    await render('/tickets/all?ownerId=agent-1');

    // The Filters button counts the owner filter, and its chip names the owner.
    expect(
      await screen.findByRole('button', {
        name: enUS.listToolbar.filtersApplied.replace('{{count}}', '1'),
      }),
    ).toBeInTheDocument();
    expect(await screen.findByText(agent.name)).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: enUS.listToolbar.removeFilter.replace(
          '{{name}}',
          enUS.tickets.fields.owner,
        ),
      }),
    ).toBeInTheDocument();
  });
});

describe('my tickets', () => {
  it('asks for the urgency order and says when nothing needs the viewer', async () => {
    listAnswer = () => page([]);
    await render('/my-tickets', {
      'page:support.myTickets': ['access'],
      'composite:support.tickets': ['view', 'handle'],
    });

    expect(
      await screen.findByText(enUS.myTickets.empty.title),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'tickets',
        query: expect.objectContaining({ view: 'mine', sort: 'attention' }),
      }),
    );
  });

  it('lists the tickets as any view does, under its own title', async () => {
    await render('/my-tickets');
    expect(
      await screen.findByRole('heading', { name: enUS.myTickets.title }),
    ).toBeInTheDocument();
    const queue = await screen.findByRole('navigation', {
      name: enUS.tickets.title,
    });
    expect(
      await within(queue).findByRole('link', { name: /#1024/u }),
    ).toHaveAttribute('href', '/my-tickets/t-1');
  });

  it('opens the first ticket beside them where they fit', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    try {
      await render('/my-tickets');
      await screen.findByRole('heading', { name: summary.title });
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/my-tickets/t-1',
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('narrows only its own tickets from the menu, staying on the page', async () => {
    await render('/my-tickets');
    const queue = await screen.findByRole('navigation', {
      name: enUS.tickets.title,
    });
    const menu = await within(queue).findByRole('button', {
      name: enUS.tickets.queue.view,
    });
    await userEvent.click(menu);
    const items = (await screen.findAllByRole('menuitemradio')).map(
      (item) => item.textContent,
    );
    expect(items.slice(0, 4)).toEqual([
      enUS.myTickets.scopes.unfinished,
      enUS.tickets.views.awaitingReply,
      enUS.myTickets.scopes.done,
      enUS.myTickets.scopes.all,
    ]);
    expect(items).not.toContain(enUS.tickets.views.mine);
    expect(items).not.toContain(enUS.tickets.views.everything);
    expect(items).not.toContain(enUS.tickets.views.unassigned);

    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.tickets.views.breached,
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/my-tickets?view=breached',
      ),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'tickets',
          query: expect.objectContaining({ view: 'breached', mine: 'true' }),
        }),
      ),
    );

    await userEvent.click(menu);
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.tickets.substatus.waitingCustomer,
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/my-tickets?status=waiting',
      ),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'tickets',
          query: expect.objectContaining({
            view: 'mine',
            includeDone: 'true',
            substatusId: 'substatus-waitingCustomer',
          }),
        }),
      ),
    );
  });

  it('shows the unfinished, the done or all of its tickets from the menu', async () => {
    const lastQuery = () =>
      (
        api.mock.calls
          .map(([call]) => call)
          .filter((call) => call.path === 'tickets')
          .at(-1) as { query: Record<string, unknown> }
      ).query;
    await render('/my-tickets');
    const queue = await screen.findByRole('navigation', {
      name: enUS.tickets.title,
    });
    const menu = await within(queue).findByRole('button', {
      name: enUS.tickets.queue.view,
    });
    expect(menu).toHaveTextContent(enUS.myTickets.scopes.unfinished);
    expect(lastQuery().view).toBe('mine');
    expect(lastQuery()).not.toHaveProperty('includeDone');
    expect(lastQuery()).not.toHaveProperty('status');

    const choose = async (name: string) => {
      await userEvent.click(menu);
      await userEvent.click(await screen.findByRole('menuitemradio', { name }));
    };
    await choose(enUS.myTickets.scopes.done);
    await waitFor(() => expect(lastQuery().status).toBe('done'));
    expect(lastQuery().view).toBe('mine');
    expect(lastQuery().sort).toBe('updatedAt');
    expect(menu).toHaveTextContent(enUS.myTickets.scopes.done);
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/my-tickets?status=done',
    );

    await choose(enUS.myTickets.scopes.all);
    await waitFor(() => expect(lastQuery().includeDone).toBe('true'));
    expect(lastQuery()).not.toHaveProperty('status');
    expect(menu).toHaveTextContent(enUS.myTickets.scopes.all);
    // How much to show is the menu's: no filter says it too.
    expect(
      within(queue).queryByRole('button', {
        name: new RegExp(enUS.tickets.filters.allStatuses, 'u'),
      }),
    ).not.toBeInTheDocument();

    await choose(enUS.myTickets.scopes.unfinished);
    await waitFor(() => expect(lastQuery()).not.toHaveProperty('includeDone'));
    expect(screen.getByTestId('location')).toHaveTextContent(/\/my-tickets$/u);
  });

  it('filters by role through the header menu, with no text search', async () => {
    await render('/my-tickets');
    await screen.findByRole('link', { name: /#1024/u });

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: enUS.myTickets.column.me }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.myTickets.role.participant,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'tickets',
          query: expect.objectContaining({
            view: 'mine',
            role: 'participant',
          }),
        }),
      ),
    );
  });
});

describe('an unknown result (5xx) in the ticket composer', () => {
  const entryOf = (json: { type: string; content: string }, id: string) => ({
    id,
    ticketId: 't-1',
    at: new Date().toISOString(),
    type: json.type,
    actorType: 'person',
    actorId: agent.id,
    actor: agent,
    content: json.content,
    action: null,
    changes: null,
    customerVisible: json.type === 'reply',
  });
  const entryKeys = () =>
    keys.filter((item) => item.path === 'tickets/t-1/entries');

  async function failOnce() {
    let calls = 0;
    const saved: ReturnType<typeof entryOf>[] = [];
    entriesAnswer = () => ({ ...entries, data: [...entries.data, ...saved] });
    postEntry = (call) => {
      calls += 1;
      if (calls === 1) return apiError(503);
      const entry = entryOf(
        call.json as { type: string; content: string },
        `e-${calls}`,
      );
      saved.push(entry);
      return { data: { entries: [entry], ticket: detail } };
    };
    await render('/tickets/all/t-1');
    const composer = await openComposer();
    const box = within(composer).getByRole('textbox');
    await userEvent.clear(box);
    await userEvent.type(box, 'We are on it.');
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.tickets.composer.send.reply,
      }),
    );
    expect(
      await within(composer).findByText(enUS.support.unknownOutcome.message),
    ).toBeInTheDocument();
    expect(
      within(composer).queryByText(enUS.tickets.composer.failed),
    ).not.toBeInTheDocument();
    return { composer, box, saved };
  }

  it('sends the same reply again with the same key', async () => {
    const { composer, box } = await failOnce();
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.support.unknownOutcome.resend,
      }),
    );
    expect(await screen.findByText('We are on it.')).toBeInTheDocument();
    await waitFor(() => expect(box).not.toBeInTheDocument());
    expect(entryKeys()).toHaveLength(2);
    expect(entryKeys()[1]?.key).toBe(entryKeys()[0]?.key);
  });

  it('explains a changed entry, then finds the first one sent and lets the change go', async () => {
    const { composer, box, saved } = await failOnce();
    // Other words are another request: refused while the first is unknown, and said so.
    await userEvent.clear(box);
    await userEvent.type(box, 'Customer called back.');
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.tickets.composer.send.reply,
      }),
    );
    expect(
      await within(composer).findByText(
        new RegExp(enUS.support.unknownOutcome.blocked, 'u'),
      ),
    ).toBeInTheDocument();
    expect(entryKeys()).toHaveLength(1);

    // The first reply did reach the server.
    saved.push(entryOf({ type: 'reply', content: 'We are on it.' }, 'e-1x'));
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.support.unknownOutcome.check,
      }),
    );
    await waitFor(() =>
      expect(
        within(composer).queryByText(
          new RegExp(enUS.support.unknownOutcome.message, 'u'),
        ),
      ).not.toBeInTheDocument(),
    );
    // The changed words stay for their own send.
    expect(box).toHaveValue('Customer called back.');
    await userEvent.click(
      within(composer).getByRole('button', {
        name: enUS.tickets.composer.send.reply,
      }),
    );
    expect(
      await screen.findByText('Customer called back.'),
    ).toBeInTheDocument();
    expect(entryKeys()).toHaveLength(2);
    expect(entryKeys()[1]?.key).not.toBe(entryKeys()[0]?.key);
  });
});
