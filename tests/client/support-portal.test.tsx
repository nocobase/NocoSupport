import type { ApiCall } from '@nocobase/app-testing/client';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import {
  PortalContext,
  type PortalContextValue,
  type PortalMe,
} from '../../client/layouts/portal-me.js';
import { PortalLayout } from '../../client/layouts/portal-layout.js';
import { AppThemeProvider } from '../../client/theme/index.js';
import { retryWithAttachment } from '../helpers/retry-with-attachment.js';
import enUS from '../../client/locales/en-US.js';
import PortalIndexPage from '../../client/pages/portal/index.js';
import PortalTicketPage from '../../client/pages/portal/tickets/detail.js';
import PortalTicketListPage from '../../client/pages/portal/tickets/list.js';
import PortalNewTicketPage from '../../client/pages/portal/tickets/new.js';
import {
  PortalIdentityProvider,
  StaffOnly,
} from '../../client/routing/portal-identity.js';
import {
  PortalIdentityContext,
  type PortalIdentityState,
} from '../../client/routing/portal-identity-context.js';
import { invalidateUploadPolicy } from '../../client/pages/support/attachments/policy.js';
import {
  writeDraft,
  writeDraftExtras,
} from '../../client/pages/support/tickets/drafts.js';
import { draftFile, editorDraft } from '../helpers/legacy-draft.js';
import { apiError, renderSupport } from '../helpers/support-client.js';

// The customer portal against its contract (server/routes/support/portal.ts): the shell guard, the list, the create
// dialog and the ticket conversation, with `/portal/me` supplied as the portal layout supplies it.

// A browser's editing does not run in jsdom: the description is typed into a stand-in for the rich text area.
vi.mock('#components/rich-text-editor', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  RichTextEditor: (await import('../helpers/rich-text-stand-in.js'))
    .RichTextStandIn,
}));

const me: PortalMe = {
  contact: { id: 'p-1', name: 'Li Lei', email: 'lilei@acme.test' },
  company: { id: 'c-1', name: 'Acme Robotics', shareTickets: true },
};
const row = {
  id: 't-1',
  number: 1024,
  title: 'Export fails',
  customerStatus: 'waitingForYou',
  contact: { name: 'Li Lei' },
  fromMe: true,
  createdAt: '2026-10-29T08:00:00.000Z',
  lastActivityAt: '2026-10-29T09:00:00.000Z',
  lastSupportReplyAt: '2026-10-29T09:00:00.000Z',
  preview: 'Still broken after the update',
};
const ticket = {
  id: 't-1',
  number: 1024,
  title: 'Export fails',
  description: 'The export says **permission denied**.',
  customerStatus: 'waitingForYou',
  contact: { name: 'Li Lei' },
  fromMe: true,
  createdAt: '2026-10-29T08:00:00.000Z',
  lastActivityAt: '2026-10-29T09:00:00.000Z',
  canReply: true,
  canResolve: true,
  reopenWithinDays: 30,
  reopensUntil: null,
};
const messages = {
  data: [
    {
      id: 'm-1',
      at: '2026-10-29T09:00:00.000Z',
      kind: 'support',
      fromMe: false,
      author: { name: 'Agent One' },
      content: 'Please send a screenshot.',
    },
  ],
  meta: { hasMore: false, cursor: null },
};

let listAnswer: (call: ApiCall) => unknown;
let messagesAnswer: () => unknown;
let ticketAnswer: () => unknown;
let postMessage: (call: ApiCall) => unknown;
let resolveAnswer: () => unknown;
let createAnswer: (call: ApiCall) => unknown;
const overview = {
  services: [
    {
      id: 'cs-1',
      name: 'Premium',
      status: 'expiring',
      startDate: '2026-01-01',
      endDate: '2026-12-31',
    },
  ],
  submitters: [{ id: 'contact-2', name: 'Han Mei', ticketCount: 4 }],
  counts: { inProgress: 2, waitingForYou: 1, resolved: 3, closed: 0 },
};
let overviewAnswer: () => unknown = () => ({ data: overview });
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'portal/me') return { data: me };
  if (call.method === 'GET' && call.path === 'portal/uploadPolicy')
    return {
      data: {
        maxFileSize: 20 * 1024 * 1024,
        maxFiles: 3,
        blockedExtensions: ['exe'],
        unattachedRetentionHours: 24,
      },
    };
  if (call.method === 'GET' && call.path === 'portal/overview')
    return overviewAnswer();
  if (call.method === 'GET' && call.path === 'portal/tickets')
    return listAnswer(call);
  if (call.method === 'POST' && call.path === 'portal/tickets')
    return createAnswer(call);
  if (call.method === 'GET' && call.path === 'portal/tickets/t-1')
    return ticketAnswer();
  if (call.method === 'GET' && call.path === 'portal/tickets/t-1/messages')
    return messagesAnswer();
  if (call.method === 'POST' && call.path === 'portal/tickets/t-1/messages')
    return postMessage(call);
  if (call.method === 'POST' && call.path === 'portal/tickets/t-1/resolve')
    return resolveAnswer();
  return apiError(404, 'NOT_HANDLED');
});

function page(rows: unknown[], total = rows.length) {
  return { data: rows, meta: { page: 1, pageSize: 20, total } };
}

const accessEnded = vi.fn();
function Portal({
  children,
  value = me,
}: {
  readonly children: ReactNode;
  readonly value?: PortalMe;
}): ReactElement {
  const context: PortalContextValue = {
    me: value,
    meError: undefined,
    reloadMe: () => undefined,
    accessEnded,
  };
  return (
    <PortalContext.Provider value={context}>{children}</PortalContext.Provider>
  );
}

function Pages({ value }: { readonly value?: PortalMe }): ReactElement {
  return (
    <Portal value={value}>
      <Routes>
        <Route path='/portal' element={<PortalIndexPage />}>
          <Route path='tickets' element={<PortalIndexPage />}>
            <Route path=':scope' element={<PortalTicketListPage />}>
              <Route path='new' element={<PortalNewTicketPage />} />
              <Route path=':ticketId' element={<PortalTicketPage />}>
                <Route path='new' element={<PortalNewTicketPage />} />
              </Route>
            </Route>
          </Route>
        </Route>
      </Routes>
    </Portal>
  );
}

/** The `Idempotency-Key` of every write, in order, by path. */
let keys: { readonly path: string; readonly key: string | null }[] = [];
function render(route: string, value?: PortalMe) {
  return renderSupport(<Pages value={value} />, {
    route,
    grants: {},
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
  invalidateUploadPolicy();
  api.mockClear();
  accessEnded.mockClear();
  keys = [];
  listAnswer = () => page([row]);
  messagesAnswer = () => messages;
  ticketAnswer = () => ({ data: ticket });
  postMessage = () => apiError(500);
  resolveAnswer = () => apiError(500);
  createAnswer = () => apiError(500);
  overviewAnswer = () => ({ data: overview });
});

describe('portal shell', () => {
  function Guarded({ identity }: { readonly identity: PortalIdentityState }) {
    return (
      <PortalIdentityContext.Provider value={identity}>
        <Routes>
          <Route element={<StaffOnly />}>
            <Route path='/' element={<p>Staff home</p>} />
          </Route>
          <Route path='/portal/tickets/mine' element={<p>Portal home</p>} />
        </Routes>
      </PortalIdentityContext.Provider>
    );
  }

  it('heads the portal with the whole NocoSupport logo, its name and the company', async () => {
    // The header's appearance menu reads the color-scheme media query.
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    await renderSupport(
      <Routes>
        <Route
          path='/portal'
          element={
            <AppThemeProvider>
              <PortalLayout routes={[]} />
            </AppThemeProvider>
          }
        />
      </Routes>,
      { route: '/portal', grants: {}, api },
    );

    const brand = await screen.findByRole('link', {
      name: 'NocoSupport home',
    });
    expect(brand).toHaveAttribute('href', '/portal');
    // The lockup, not the compact mark alone.
    expect(brand.querySelector('img')).toHaveAttribute(
      'src',
      expect.stringMatching(/\/assets\/nocosupport-logo\.svg$/u),
    );
    expect(screen.getByText(enUS.portal.header.title)).toBeInTheDocument();
    expect(await screen.findByText(me.company.name)).toBeInTheDocument();
  });

  it('sends a customer away from staff routes, and lets staff through', async () => {
    await renderSupport(<Guarded identity={{ status: 'portal' }} />, {
      route: '/',
      grants: {},
      api,
    });
    expect(await screen.findByText('Portal home')).toBeInTheDocument();
    expect(screen.queryByText('Staff home')).not.toBeInTheDocument();
  });

  describe('the web form', () => {
    function Form({ identity }: { readonly identity: PortalIdentityState }) {
      return (
        <PortalIdentityContext.Provider value={identity}>
          <Routes>
            <Route element={<StaffOnly />}>
              <Route path='/support-request' element={<p>Web form</p>} />
            </Route>
            <Route path='/portal/tickets/mine' element={<p>Portal home</p>} />
          </Routes>
        </PortalIdentityContext.Provider>
      );
    }
    /** Shows the page inside another site's frame, whose window cannot be read from here. */
    function framedByAnotherSite(): void {
      const top = Object.getOwnPropertyDescriptor(window, 'top');
      Object.defineProperty(window, 'top', {
        configurable: true,
        get: () => {
          throw new DOMException(
            'Blocked a cross-origin frame.',
            'SecurityError',
          );
        },
      });
      onTestFinished(() => {
        if (top) Object.defineProperty(window, 'top', top);
      });
    }

    it.each(['/support-request', '/support-request/'])(
      'stays the form at %s for a signed-in customer when another site embeds it',
      async (route) => {
        framedByAnotherSite();
        await renderSupport(<Form identity={{ status: 'portal' }} />, {
          route,
          grants: {},
          api,
        });
        expect(await screen.findByText('Web form')).toBeInTheDocument();
        expect(screen.queryByText('Portal home')).not.toBeInTheDocument();
      },
    );

    it('stays the form while the identity is still being checked inside a frame', async () => {
      framedByAnotherSite();
      await renderSupport(<Form identity={{ status: 'loading' }} />, {
        route: '/support-request',
        grants: {},
        api,
      });
      expect(await screen.findByText('Web form')).toBeInTheDocument();
    });

    it('sends a signed-in customer opening it directly to the portal', async () => {
      await renderSupport(<Form identity={{ status: 'portal' }} />, {
        route: '/support-request',
        grants: {},
        api,
      });
      expect(await screen.findByText('Portal home')).toBeInTheDocument();
      expect(screen.queryByText('Web form')).not.toBeInTheDocument();
    });

    it('still sends a framed customer away from any other staff route', async () => {
      framedByAnotherSite();
      await renderSupport(<Guarded identity={{ status: 'portal' }} />, {
        route: '/',
        grants: {},
        api,
      });
      expect(await screen.findByText('Portal home')).toBeInTheDocument();
    });
  });

  it('says the identity check failed, with retry and sign out, then retries', async () => {
    let session: () => unknown = () => apiError(500);
    const identityApi = vi.fn((call: ApiCall) =>
      call.method === 'GET' && call.path === 'portal/session'
        ? session()
        : api(call),
    );
    await renderSupport(
      <PortalIdentityProvider>
        <Routes>
          <Route element={<StaffOnly />}>
            <Route path='/' element={<p>Staff home</p>} />
          </Route>
          <Route path='/portal/tickets/mine' element={<p>Portal home</p>} />
        </Routes>
      </PortalIdentityProvider>,
      { route: '/', grants: {}, api: identityApi },
    );
    expect(
      await screen.findByRole('heading', { name: enUS['auth.identityFailed'] }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(enUS['auth.identityFailedDescription']),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign out/iu })).toBeEnabled();
    expect(screen.queryByText('Staff home')).not.toBeInTheDocument();

    session = () => ({ data: { portal: true } });
    await userEvent.click(screen.getByRole('button', { name: /retry/iu }));
    expect(await screen.findByText('Portal home')).toBeInTheDocument();
  });

  it('shows staff their own pages', async () => {
    await renderSupport(<Guarded identity={{ status: 'staff' }} />, {
      route: '/',
      grants: {},
      api,
    });
    expect(await screen.findByText('Staff home')).toBeInTheDocument();
  });
});

describe('portal list', () => {
  it('opens on 我的, lists rows as links with their status, and offers 公司的 when shared', async () => {
    await render('/portal');

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/portal/tickets/mine',
      ),
    );
    const link = await screen.findByRole('link', { name: /Export fails/u });
    expect(link).toHaveAttribute('href', '/portal/tickets/mine/t-1');
    // Each row says its status, and what waits for the customer stands out.
    expect(link).toHaveTextContent(enUS.portal.status.waitingForYou);
    expect(link.className).toContain('--status-warning-background');
    // The number leads the title.
    expect(link).toHaveTextContent(/^#\d+Export fails/u);
    // What was last said, and whose it is.
    expect(link).toHaveTextContent('Still broken after the update');
    expect(link).toHaveTextContent(row.contact.name);
    expect(
      screen.getByRole('link', { name: enUS.portal.list.tabs.company }),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'portal/tickets',
        query: expect.objectContaining({
          scope: 'mine',
          sort: 'lastActivityAt',
          order: 'desc',
        }),
      }),
    );
  });

  it('keeps the company submitter, search, page and order when opening a ticket', async () => {
    listAnswer = () => page([row], 30);
    const search = '?contact=p-1&q=Export&page=2&sort=createdAt&order=desc';
    await render('/portal/tickets/company' + search);
    expect(
      await screen.findByRole('link', { name: /Export fails/u }),
    ).toHaveAttribute('href', '/portal/tickets/company/t-1' + search);
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'portal/tickets',
        query: expect.objectContaining({
          scope: 'company',
          contactId: 'p-1',
          q: 'Export',
          page: '2',
          sort: 'createdAt',
          order: 'desc',
          group: 'status',
        }),
      }),
    );
  });

  it('searches from a box in the header, with no filter menu beside it', async () => {
    await render('/portal/tickets/mine');
    await screen.findByRole('link', { name: /Export fails/u });

    expect(
      screen.queryByRole('button', { name: enUS.listToolbar.filters }),
    ).toBeNull();
    await userEvent.type(
      screen.getByRole('textbox', { name: enUS.listToolbar.searchIn.tickets }),
      'export',
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'portal/tickets',
          query: expect.objectContaining({ scope: 'mine', q: 'export' }),
        }),
      ),
    );
  });

  it('says it sorts, and orders the list by what is chosen', async () => {
    await render('/portal/tickets/mine');
    await screen.findByRole('link', { name: /Export fails/u });

    const sort = screen.getByRole('button', {
      name: enUS.portal.list.sort.label,
    });
    expect(sort).toHaveTextContent(enUS.portal.list.sort.activity);
    await userEvent.click(sort);
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.portal.list.sort.created,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'portal/tickets',
          query: expect.objectContaining({ sort: 'createdAt' }),
        }),
      ),
    );
    expect(sort).toHaveTextContent(enUS.portal.list.sort.created);
  });

  it('sends 公司的 back to 我的 when the company does not share tickets', async () => {
    await render('/portal/tickets/company', {
      ...me,
      company: { ...me.company, shareTickets: false },
    });

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/portal/tickets/mine',
      ),
    );
    expect(
      screen.queryByRole('navigation', { name: enUS.portal.list.tabs.label }),
    ).not.toBeInTheDocument();
  });

  it('puts 新建工单 only in the empty state while the customer has no ticket at all', async () => {
    listAnswer = () => page([]);
    overviewAnswer = () => ({
      data: {
        services: [],
        counts: { inProgress: 0, waitingForYou: 0, resolved: 0, closed: 0 },
      },
    });
    await render('/portal/tickets/mine');

    expect(
      await screen.findByText(enUS.portal.list.empty.title),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: enUS.portal.list.new }),
    ).toHaveLength(1);
  });

  it("lists every status by default, and among the company's filters by submitter", async () => {
    listAnswer = () =>
      page([
        {
          ...row,
          id: 't-2',
          number: 2,
          title: 'Second',
          customerStatus: 'waitingForYou',
        },
        {
          ...row,
          id: 't-3',
          number: 3,
          title: 'Third',
          customerStatus: 'closed',
        },
      ]);
    await render('/portal/tickets/mine');
    await screen.findByRole('link', { name: /Second/u });
    const lists = api.mock.calls
      .map(([call]) => call)
      .filter((call) => call.path === 'portal/tickets');
    expect(lists.at(-1)?.query).toMatchObject({
      scope: 'mine',
      group: 'status',
    });
    expect(lists.at(-1)?.query).not.toHaveProperty('status');
    expect(screen.getByRole('link', { name: /Second/u })).toHaveTextContent(
      enUS.portal.status.waitingForYou,
    );
    expect(screen.getByRole('link', { name: /Third/u })).toHaveTextContent(
      enUS.portal.status.closed,
    );
    // One's own are all one's own.
    expect(
      screen.queryByRole('region', { name: enUS.portal.list.submitter.label }),
    ).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('link', { name: enUS.portal.list.tabs.company }),
    );
    const submitters = await screen.findByRole('region', {
      name: enUS.portal.list.submitter.label,
    });
    expect(submitters).toHaveTextContent('Han Mei4');
    // Few enough to see at a glance.
    expect(within(submitters).queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(
      within(submitters).getByRole('link', { name: /Han Mei/u }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'portal/tickets',
          query: expect.objectContaining({
            scope: 'company',
            contactId: 'contact-2',
          }),
        }),
      ),
    );
    // The card beside the list counts what the list shows.
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'portal/overview',
        query: expect.objectContaining({ contactId: 'contact-2' }),
      }),
    );
    // Leaving for one's own takes the filter off.
    await userEvent.click(
      screen.getByRole('link', { name: enUS.portal.list.tabs.mine }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).not.toHaveTextContent('contact='),
    );
  });

  it('shows the access-ended page when the portal refuses the person', async () => {
    listAnswer = () => apiError(403, 'PORTAL_ACCESS_DENIED');
    await render('/portal/tickets/mine');

    await waitFor(() => expect(accessEnded).toHaveBeenCalled());
  });
});

describe('the portal switched off', () => {
  it('says so in place of the pages, and comes back on a retry', async () => {
    let closed = true;
    await renderSupport(
      <Routes>
        <Route
          path='/portal'
          element={
            <AppThemeProvider>
              <PortalLayout routes={[]} />
            </AppThemeProvider>
          }
        >
          <Route index element={<p>The pages</p>} />
        </Route>
      </Routes>,
      {
        route: '/portal',
        grants: {},
        api: (call: ApiCall) =>
          call.path === 'portal/me' && closed
            ? apiError(403, 'PORTAL_CLOSED')
            : call.path === 'portal/me'
              ? { data: me }
              : new Response(null, { status: 404 }),
      },
    );
    expect(
      await screen.findByRole('heading', { name: enUS.portal.closed.title }),
    ).toBeInTheDocument();
    expect(screen.queryByText('The pages')).toBeNull();
    // Not the page for a person whose own access ended.
    expect(screen.queryByText(enUS.portal.denied.title)).toBeNull();

    closed = false;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('The pages')).toBeInTheDocument();
  });
});

describe('new portal ticket', () => {
  it('validates on submit, then opens the new ticket over the list', async () => {
    createAnswer = (call) => ({
      data: { ...ticket, title: (call.json as { title: string }).title },
    });
    await render('/portal/tickets/mine/new');

    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.portal.new.create }),
    );
    expect(
      await within(dialog).findByText(enUS.portal.new.titleRequired),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(enUS.portal.new.descriptionRequired),
    ).toBeInTheDocument();
    const title = within(dialog).getByLabelText(/Subject/u);
    expect(title).toHaveFocus();
    await userEvent.type(title, 'Export fails');
    expect(
      within(dialog).queryByText(enUS.portal.new.titleRequired),
    ).not.toBeInTheDocument();
    // Within its limit the subject shows no counter: one shows only past it.
    expect(within(dialog).queryByText(/ \/ 80$/u)).not.toBeInTheDocument();
    await userEvent.type(
      await within(dialog).findByLabelText(/How can we help/u),
      'It says permission denied.',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.portal.new.create }),
    );

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/portal/tickets/mine/t-1',
      ),
    );
  });
});

describe('new portal ticket, impact', () => {
  const submit = async (choose?: string) => {
    createAnswer = () => ({ data: ticket });
    await render('/portal/tickets/mine/new');
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Subject/u), 'Export');
    await userEvent.type(
      await within(dialog).findByLabelText(/How can we help/u),
      'It fails.',
    );
    if (choose) {
      await userEvent.click(
        within(dialog).getByLabelText(enUS.portal.new.fieldImpact),
      );
      await userEvent.click(
        await screen.findByRole('option', { name: choose }),
      );
    }
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.portal.new.create }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/portal/tickets/mine/t-1',
      ),
    );
  };
  const sent = () =>
    api.mock.calls
      .map(([call]) => call)
      .find((call) => call.method === 'POST' && call.path === 'portal/tickets')
      ?.json as Record<string, unknown>;

  it('sends the impact the customer chose', async () => {
    await submit(enUS.tickets.impact.business);
    expect(sent().impact).toBe('business');
  });

  it('is optional: without a choice nothing is sent', async () => {
    await submit();
    expect(sent()).not.toHaveProperty('impact');
  });
});

describe('new portal ticket, refused fields', () => {
  it('ends portal access when creation is refused without losing the entered subject', async () => {
    createAnswer = () => apiError(403, 'PORTAL_ACCESS_DENIED');
    await render('/portal/tickets/mine/new');
    const dialog = within(await screen.findByRole('dialog'));
    const subject = dialog.getByLabelText(/Subject/u);
    await userEvent.type(subject, 'Export');
    await userEvent.type(
      await dialog.findByLabelText(/How can we help/u),
      'It fails.',
    );
    await userEvent.click(
      dialog.getByRole('button', { name: enUS.portal.new.create }),
    );
    await waitFor(() => expect(accessEnded).toHaveBeenCalled());
    expect(subject).toHaveValue('Export');
    expect(dialog.queryByText(enUS.portal.new.failed)).toBeNull();
  });

  it('says the ticket was not created when the server refuses a field the form finds valid', async () => {
    createAnswer = () =>
      apiError(400, 'INVALID_INPUT', {
        fieldViolations: [{ field: 'json.title', description: 'blank' }],
      });
    await render('/portal/tickets/mine/new');

    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Subject/u), 'Export');
    await userEvent.type(
      await within(dialog).findByLabelText(/How can we help/u),
      'It fails.',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.portal.new.create }),
    );
    // Not "enter a title" under a filled title: the plain failure, the input kept.
    expect(
      await within(dialog).findByText(enUS.portal.new.failed),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText(enUS.portal.new.titleRequired),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Subject/u)).toHaveValue('Export');
  });

  it('tells the customer whom to contact when the provider has no service set up', async () => {
    createAnswer = () => apiError(400, 'DEFAULT_SERVICE_REQUIRED');
    await render('/portal/tickets/mine/new');

    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Subject/u), 'Export');
    await userEvent.type(
      await within(dialog).findByLabelText(/How can we help/u),
      'It fails.',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.portal.new.create }),
    );
    expect(
      await within(dialog).findByText(enUS.portal.new.noService),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText(enUS.portal.new.failed),
    ).not.toBeInTheDocument();
  });
});

describe('portal ticket page', () => {
  it.each([true, false])(
    'links a merged ticket only when its destination is visible (%s)',
    async (visible) => {
      ticketAnswer = () => ({
        data: {
          ...ticket,
          customerStatus: 'closed',
          canResolve: false,
          canReply: false,
          mergedInto: { id: 't-2', number: 1025, visible },
        },
      });
      await render('/portal/tickets/mine/t-1');
      if (visible)
        expect(
          await screen.findByRole('link', { name: '#1025' }),
        ).toHaveAttribute('href', '/portal/tickets/mine/t-2');
      else {
        expect(
          await screen.findByText(/Support continues there/u),
        ).toBeVisible();
        expect(screen.queryByRole('link', { name: '#1025' })).toBeNull();
      }
      expect(screen.queryByText(enUS.portal.ticket.newTicket)).toBeNull();
    },
  );

  it('says a reply reopens a resolved ticket, offering a new one only once it cannot', async () => {
    ticketAnswer = () => ({
      data: {
        ...ticket,
        customerStatus: 'resolved',
        canResolve: false,
        reopensOnReply: true,
        // A minute over, so the time passing during the test still reads as three days and five hours.
        reopensUntil: new Date(
          Date.now() + 3 * 86_400_000 + 5 * 3_600_000 + 60_000,
        ).toISOString(),
      },
    });
    const page = await render('/portal/tickets/mine/t-1');
    expect(
      await screen.findByText(
        enUS.portal.ticket.reopensOnReplyNote.replace(
          '{{remaining}}',
          '3 days 5 hours',
        ),
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(enUS.portal.ticket.newTicket),
    ).not.toBeInTheDocument();
    page.unmount();

    ticketAnswer = () => ({
      data: {
        ...ticket,
        customerStatus: 'resolved',
        canResolve: false,
        canReply: false,
        reopensOnReply: false,
      },
    });
    await render('/portal/tickets/mine/t-1');
    expect(
      await screen.findByText(enUS.portal.ticket.closedNote),
    ).toBeInTheDocument();
    expect(screen.getByText(enUS.portal.ticket.newTicket)).toBeInTheDocument();
  });

  it('keeps the reply box open at the foot, with no action to open it', async () => {
    await render('/portal/tickets/mine/t-1');
    expect(
      await screen.findByRole('textbox', { name: enUS.portal.composer.label }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: enUS.tickets.composer.close }),
    ).not.toBeInTheDocument();
  });

  it('reads as the staff page does: number and status above the title, particulars beside the conversation', async () => {
    await render('/portal/tickets/mine/t-1');

    const heading = await screen.findByRole('heading', { name: ticket.title });
    const header = within(heading.closest('header')!);
    expect(header.getByText('#1024')).toBeInTheDocument();
    expect(
      header.getByText(enUS.portal.status.waitingForYou),
    ).toBeInTheDocument();

    const details = within(await screen.findByRole('complementary'));
    expect(details.getByText(enUS.portal.ticket.details)).toBeInTheDocument();
    expect(
      details.getByText(enUS.portal.ticket.submittedBy),
    ).toBeInTheDocument();
    expect(details.getByText('Li Lei')).toBeInTheDocument();
  });

  it('shows the description first, support by name, and posts a reply that keeps focus', async () => {
    postMessage = (call) => ({
      data: {
        message: {
          id: 'm-2',
          at: '2026-10-29T10:00:00.000Z',
          kind: 'customer',
          fromMe: true,
          author: { name: 'Li Lei' },
          content: (call.json as { content: string }).content,
        },
        ticket: { ...ticket, customerStatus: 'inProgress' },
      },
    });
    await render('/portal/tickets/mine/t-1');

    expect(
      await screen.findByRole('heading', { name: ticket.title }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        enUS.portal.ticket.support.replace('{{name}}', 'Agent One'),
      ),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByText(/permission denied/u).closest('article')!,
      ).getByText('Li Lei'),
    ).toBeInTheDocument();

    const box = screen.getByRole('textbox', {
      name: enUS.portal.composer.label,
    });
    await userEvent.type(box, 'Here it is.');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.portal.composer.send }),
    );
    expect(await screen.findByText('Here it is.')).toBeInTheDocument();
    await waitFor(() => expect(box).toHaveValue(''));
    await waitFor(() => expect(box).toHaveFocus());
    expect(
      screen.getAllByText(enUS.portal.status.inProgress).length,
    ).toBeGreaterThan(0);
  });

  it("shows a ticket made from a mail once, as the customer's message", async () => {
    const body = 'The export says permission denied.';
    ticketAnswer = () => ({ data: { ...ticket, description: body } });
    messagesAnswer = () => ({
      ...messages,
      data: [
        {
          id: 'm-mail',
          at: '2026-10-29T08:00:00.000Z',
          kind: 'customer',
          fromMe: true,
          author: { name: 'Li Lei' },
          content: body,
        },
        ...messages.data,
      ],
    });
    await render('/portal/tickets/mine/t-1');

    expect(await screen.findByText(body)).toBeInTheDocument();
    expect(screen.getAllByText(body)).toHaveLength(1);
  });

  it('keeps the text and says why when the ticket closed meanwhile', async () => {
    postMessage = () => apiError(409, 'STATE_CHANGED');
    await render('/portal/tickets/mine/t-1');

    const box = await screen.findByRole('textbox', {
      name: enUS.portal.composer.label,
    });
    await userEvent.type(box, 'One more thing');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.portal.composer.send }),
    );
    expect(
      await screen.findByText(enUS.portal.composer.closedMeanwhile),
    ).toBeInTheDocument();
    expect(box).toHaveValue('One more thing');
  });

  it('asks before marking it resolved, and says so after', async () => {
    resolveAnswer = () => ({
      data: {
        ...ticket,
        customerStatus: 'resolved',
        canResolve: false,
      },
    });
    const view = await render('/portal/tickets/mine/t-1');

    await userEvent.click(
      await screen.findByRole('button', { name: enUS.portal.resolve.action }),
    );
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent(
      enUS.portal.resolve.title.replace('{{title}}', ticket.title),
    );
    expect(confirm).toHaveTextContent(
      enUS.portal.resolve.description_other.replace('{{count}}', '30'),
    );
    await userEvent.click(
      within(confirm).getByRole('button', {
        name: enUS.portal.resolve.confirm,
      }),
    );
    await waitFor(() =>
      expect(view.toasts()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            title: enUS.portal.resolve.done
              .replace('{{number}}', '#1024')
              .replace('{{title}}', ticket.title),
          }),
        ]),
      ),
    );
    expect(
      await screen.findByText(enUS.portal.ticket.closedNote),
    ).toBeInTheDocument();
  });

  it('says a missing ticket is gone, without a retry', async () => {
    ticketAnswer = () => apiError(404, 'TICKET_NOT_FOUND');
    await render('/portal/tickets/mine/t-1');

    expect(
      await screen.findByText(enUS.portal.ticket.notFound),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: enUS.portal.retry }),
    ).not.toBeInTheDocument();
  });
});

describe('searching the list', () => {
  beforeEach(() => {
    overviewAnswer = () => ({ data: overview });
  });

  it('looks through tickets of every status', async () => {
    await render('/portal/tickets/mine?q=export');
    await screen.findByRole('link', { name: /Export fails/u });
    const lists = api.mock.calls
      .map(([call]) => call)
      .filter((call) => call.path === 'portal/tickets');
    expect(lists.at(-1)?.query).toMatchObject({ q: 'export' });
    expect(lists.at(-1)?.query).not.toHaveProperty('status');
  });
});

describe('what stands around the list', () => {
  beforeEach(() => {
    overviewAnswer = () => ({ data: overview });
  });

  it('welcomes the customer, says what waits for them, and shows the services and their tickets', async () => {
    await render('/portal/tickets/mine');

    expect(
      await screen.findByRole('heading', { level: 1, name: /Li Lei/u }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        enUS.portal.list.waitingCount.replace('{{count}}', '1'),
      ),
    ).toBeInTheDocument();
    const services = screen.getByRole('region', {
      name: enUS.portal.list.services.title,
    });
    expect(services).toHaveTextContent('Premium');
    expect(services).toHaveTextContent(enUS.companyServices.status.expiring);
    expect(services).toHaveTextContent(/Until .*2026/u);
    const tickets = screen.getByRole('region', {
      name: enUS.portal.list.overview,
    });
    expect(tickets).toHaveTextContent(`${enUS.portal.status.resolved}3`);
    expect(tickets).toHaveTextContent(`${enUS.portal.list.status.all}6`);
  });

  it('narrows the list to a status from its count, and a second click takes it off', async () => {
    await render('/portal/tickets/mine');
    const tickets = await screen.findByRole('region', {
      name: enUS.portal.list.overview,
    });
    const resolved = within(tickets).getByRole('link', {
      name: new RegExp(enUS.portal.status.resolved, 'u'),
    });

    await userEvent.click(resolved);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'portal/tickets',
          query: expect.objectContaining({ status: 'resolved' }),
        }),
      ),
    );
    expect(screen.getByTestId('location')).toHaveTextContent('status=resolved');
    await waitFor(() =>
      expect(resolved).toHaveAttribute('aria-current', 'true'),
    );

    await userEvent.click(resolved);
    await waitFor(() =>
      expect(screen.getByTestId('location')).not.toHaveTextContent('status='),
    );
  });

  it('stands on All unless a status is chosen, and comes back to it', async () => {
    await render('/portal/tickets/mine');
    const tickets = await screen.findByRole('region', {
      name: enUS.portal.list.overview,
    });
    const all = within(tickets).getByRole('link', {
      name: new RegExp(enUS.portal.list.status.all, 'u'),
    });
    expect(all).toHaveAttribute('aria-current', 'true');

    await userEvent.click(
      within(tickets).getByRole('link', {
        name: new RegExp(enUS.portal.status.closed, 'u'),
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('status=closed'),
    );
    await waitFor(() => expect(all).not.toHaveAttribute('aria-current'));

    await userEvent.click(all);
    await waitFor(() =>
      expect(screen.getByTestId('location')).not.toHaveTextContent('status='),
    );
    await waitFor(() => expect(all).toHaveAttribute('aria-current', 'true'));
  });

  it('counts the company’s on the company tab, as All tickets, and its links stay there', async () => {
    await render('/portal/tickets/company');
    const tickets = await screen.findByRole('region', {
      name: enUS.portal.list.overviewAll,
    });
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'portal/overview',
        query: expect.objectContaining({ scope: 'company' }),
      }),
    );
    // What waits for the person is not the company's count.
    expect(
      screen.queryByText(
        enUS.portal.list.waitingCount.replace('{{count}}', '1'),
      ),
    ).toBeNull();

    await userEvent.click(
      within(tickets).getByRole('link', {
        name: new RegExp(enUS.portal.status.resolved, 'u'),
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/portal/tickets/company?status=resolved',
      ),
    );
  });

  it('offers a search once there are many submitters, and a second click takes one off', async () => {
    overviewAnswer = () => ({
      data: {
        ...overview,
        submitters: ['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Flo'].map((name) => ({
          id: `c-${name}`,
          name,
          ticketCount: 1,
        })),
      },
    });
    await render('/portal/tickets/company');
    const submitters = await screen.findByRole('region', {
      name: enUS.portal.list.submitter.label,
    });
    const search = within(submitters).getByRole('textbox', {
      name: enUS.portal.list.submitter.search,
    });
    await userEvent.type(search, 'nobody');
    expect(
      await within(submitters).findByText(enUS.portal.list.submitter.none),
    ).toBeInTheDocument();
    await userEvent.clear(search);
    await userEvent.type(search, 'flo');
    expect(within(submitters).queryByRole('link', { name: /Ann/u })).toBeNull();
    const flo = within(submitters).getByRole('link', { name: /Flo/u });

    await userEvent.click(flo);
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('contact=c-Flo'),
    );
    await waitFor(() => expect(flo).toHaveAttribute('aria-current', 'true'));
    await userEvent.click(flo);
    await waitFor(() =>
      expect(screen.getByTestId('location')).not.toHaveTextContent('contact='),
    );
  });

  it('says so when no service is in force, and leaves the list alone if the overview fails', async () => {
    overviewAnswer = () => ({
      data: {
        ...overview,
        services: [],
        counts: { ...overview.counts, waitingForYou: 0 },
      },
    });
    const first = await render('/portal/tickets/mine');
    expect(
      await screen.findByText(enUS.portal.list.services.none),
    ).toBeInTheDocument();
    expect(
      screen.getByText(enUS.portal.list.descriptionNoCompany),
    ).toBeInTheDocument();
    first.unmount();

    overviewAnswer = () => apiError(500);
    await render('/portal/tickets/mine');
    expect(
      await screen.findByRole('link', { name: /Export fails/u }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: enUS.portal.list.overview }),
    ).toBeNull();
  });
});

describe('what the customer has not read', () => {
  it('marks a row with a new reply, and marks a ticket read on opening it', async () => {
    listAnswer = () => page([{ ...row, unread: true }]);
    await render('/portal/tickets/mine');
    const link = await screen.findByRole('link', { name: /Export fails/u });
    expect(link).toHaveTextContent(enUS.portal.list.unread);

    listAnswer = () => page([{ ...row, unread: false }]);
    await userEvent.click(link);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'portal/tickets/t-1/read',
          method: 'POST',
        }),
      ),
    );
  });

  it('marks nothing on a row already read', async () => {
    listAnswer = () => page([{ ...row, unread: false }]);
    await render('/portal/tickets/mine');
    expect(
      await screen.findByRole('link', { name: /Export fails/u }),
    ).not.toHaveTextContent(enUS.portal.list.unread);
  });
});

describe('the list kept current', () => {
  it('reads again every minute, with no Refresh, and a read of its own that fails leaves the rows', async () => {
    const setInterval = vi.spyOn(window, 'setInterval');
    await render('/portal/tickets/mine');
    await screen.findByRole('link', { name: /Export fails/u });
    expect(
      screen.queryByRole('button', { name: enUS.actions.refresh }),
    ).toBeNull();
    const tick = () =>
      act(() => {
        const timers = setInterval.mock.calls.filter(
          ([, delay]) => delay === 60_000,
        );
        (timers.at(-1)![0] as () => void)();
      });

    listAnswer = () => page([{ ...row, title: 'Import fails' }]);
    tick();
    expect(
      await screen.findByRole('link', { name: /Import fails/u }),
    ).toBeInTheDocument();

    const reads = () =>
      api.mock.calls.filter(([call]) => call.path === 'portal/tickets').length;
    const before = reads();
    listAnswer = () => apiError(500);
    tick();
    await waitFor(() => expect(reads()).toBe(before + 1));
    expect(
      screen.getByRole('link', { name: /Import fails/u }),
    ).toBeInTheDocument();
    setInterval.mockRestore();
  });
});

describe('failures on a ticket already on screen', () => {
  it('says a failed refresh, keeping the ticket shown', async () => {
    await render('/portal/tickets/mine/t-1');
    expect(
      await screen.findByRole('heading', { name: ticket.title }),
    ).toBeInTheDocument();
    ticketAnswer = () => apiError(503);
    // Reads again by itself on coming back to the tab.
    fireEvent(document, new Event('visibilitychange'));
    expect(await screen.findByText(enUS.portal.loadFailed)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: ticket.title }),
    ).toBeInTheDocument();
    ticketAnswer = () => ({ data: ticket });
    await userEvent.click(
      screen.getByRole('button', { name: enUS.portal.retry }),
    );
    await waitFor(() =>
      expect(
        screen.queryByText(enUS.portal.loadFailed),
      ).not.toBeInTheDocument(),
    );
  });

  it('keeps a reply refused because the ticket really closed, with its text and the focus', async () => {
    postMessage = () => {
      ticketAnswer = () => ({
        data: {
          ...ticket,
          customerStatus: 'closed',
          canReply: false,
          canResolve: false,
        },
      });
      return apiError(409, 'STATE_CHANGED');
    };
    await render('/portal/tickets/mine/t-1');
    const box = await screen.findByRole('textbox', {
      name: enUS.portal.composer.label,
    });
    await userEvent.clear(box);
    await userEvent.type(box, 'One more detail.');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.portal.composer.send }),
    );
    expect(
      await screen.findByText(enUS.portal.ticket.closedNote),
    ).toBeInTheDocument();
    const alert = screen
      .getByText(enUS.portal.composer.closedMeanwhile)
      .closest('[role="alert"]') as HTMLElement;
    expect(within(alert).getByText('One more detail.')).toBeInTheDocument();
    expect(
      within(alert).getByRole('button', {
        name: enUS.portal.composer.copyUnsent,
      }),
    ).toBeInTheDocument();
    await waitFor(() => expect(alert).toHaveFocus());
    expect(
      screen.queryByRole('textbox', { name: enUS.portal.composer.label }),
    ).not.toBeInTheDocument();
  });
});

describe('whose message it is', () => {
  it("shows a support reply's avatar by the person, not the word before their name", async () => {
    await render('/portal/tickets/mine/t-1');
    const name = await screen.findByText(
      enUS.portal.ticket.support.replace('{{name}}', 'Agent One'),
    );
    // The bubble and the avatar beside it.
    const row = name.closest('article')!.parentElement!;
    expect(within(row).getByText('AO')).toBeInTheDocument();
    expect(within(row).queryByText('SA')).not.toBeInTheDocument();
  });

  it("names the customer in their own messages, as in a colleague's", async () => {
    messagesAnswer = () => ({
      ...messages,
      data: [
        {
          id: 'm-5',
          at: '2026-10-29T09:30:00.000Z',
          kind: 'customer',
          fromMe: false,
          author: { name: 'Han Meimei' },
          content: 'From a colleague.',
        },
        {
          id: 'm-6',
          at: '2026-10-29T09:40:00.000Z',
          kind: 'customer',
          fromMe: true,
          author: { name: 'Li Lei' },
          content: 'Mine.',
        },
      ],
    });
    await render('/portal/tickets/mine/t-1');
    const colleague = (await screen.findByText('From a colleague.')).closest(
      'article',
    );
    const mine = screen.getByText('Mine.').closest('article');
    const description = screen
      .getByText(/permission denied/u)
      .closest('article');
    expect(within(colleague!).getByText('Han Meimei')).toBeInTheDocument();
    expect(within(mine!).getByText('Li Lei')).toBeInTheDocument();
    expect(within(description!).getByText('Li Lei')).toBeInTheDocument();
  });
});

describe('an unknown result (5xx) on a portal write', () => {
  const sent = (content: string) => ({
    data: {
      message: {
        id: `m-${content.length}`,
        at: new Date().toISOString(),
        kind: 'customer',
        fromMe: true,
        author: { name: 'Li Lei' },
        content,
      },
      ticket,
    },
  });
  const replyKeys = () =>
    keys.filter((item) => item.path === 'portal/tickets/t-1/messages');

  /** What the server holds after the failed attempt and later sends, as the conversation answers it. */
  let thread: ReturnType<typeof sent>['data']['message'][] = [];
  async function failOnce(text: string) {
    let calls = 0;
    thread = [];
    messagesAnswer = () => ({
      ...messages,
      data: [...messages.data, ...thread],
    });
    postMessage = (call) => {
      calls += 1;
      if (calls === 1) return apiError(500);
      const answer = sent((call.json as { content: string }).content);
      thread.push(answer.data.message);
      return answer;
    };
    await render('/portal/tickets/mine/t-1');
    const box = await screen.findByRole('textbox', {
      name: enUS.portal.composer.label,
    });
    // A draft an earlier test left for this ticket is kept while the app runs.
    await userEvent.clear(box);
    await userEvent.type(box, text);
    await userEvent.click(
      screen.getByRole('button', { name: enUS.portal.composer.send }),
    );
    expect(
      await screen.findByText(enUS.support.unknownOutcome.message),
    ).toBeInTheDocument();
    expect(box).toHaveValue(text);
    // The explanation replaces the plain failure.
    expect(
      screen.queryByText(enUS.portal.composer.failed),
    ).not.toBeInTheDocument();
    return box;
  }

  it('sends the same reply again with the same key, and it goes through', async () => {
    const box = await failOnce('Here it is.');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.support.unknownOutcome.resend }),
    );
    expect(await screen.findByText('Here it is.')).toBeInTheDocument();
    await waitFor(() => expect(box).toHaveValue(''));
    expect(replyKeys()).toHaveLength(2);
    expect(replyKeys()[1]?.key).toBe(replyKeys()[0]?.key);
    expect(
      screen.queryByText(enUS.support.unknownOutcome.message),
    ).not.toBeInTheDocument();
  });

  it('checks the conversation, finds the reply, and releases the composer', async () => {
    const box = await failOnce('Here it is.');
    // The failed attempt did reach the server.
    thread.push(sent('Here it is.').data.message);
    await userEvent.click(
      screen.getByRole('button', { name: enUS.support.unknownOutcome.check }),
    );
    await waitFor(() =>
      expect(
        screen.queryByText(enUS.support.unknownOutcome.message),
      ).not.toBeInTheDocument(),
    );
    expect(box).toHaveValue('');

    await userEvent.type(box, 'One more thing.');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.portal.composer.send }),
    );
    expect(await screen.findByText('One more thing.')).toBeInTheDocument();
    expect(replyKeys()).toHaveLength(2);
    expect(replyKeys()[1]?.key).not.toBe(replyKeys()[0]?.key);
  });

  it('explains a changed reply instead of failing, and lets it go once the first is discarded', async () => {
    const box = await failOnce('Here it is.');
    await userEvent.type(box, ' Also the log.');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.portal.composer.send }),
    );
    expect(
      await screen.findByText(
        new RegExp(enUS.support.unknownOutcome.blocked, 'u'),
      ),
    ).toBeInTheDocument();
    // Refused before any request: the first attempt still holds the key.
    expect(replyKeys()).toHaveLength(1);
    expect(box).toHaveValue('Here it is. Also the log.');

    await userEvent.click(
      screen.getByRole('button', { name: enUS.support.unknownOutcome.check }),
    );
    expect(
      await screen.findByText(enUS.support.unknownOutcome.notFound),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: enUS.support.unknownOutcome.discard }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: enUS.portal.composer.send }),
    );
    expect(
      await screen.findByText('Here it is. Also the log.'),
    ).toBeInTheDocument();
    expect(replyKeys()).toHaveLength(2);
    expect(replyKeys()[1]?.key).not.toBe(replyKeys()[0]?.key);
  });

  it('after a reload, without the original, asks the person and lets them go on', async () => {
    // What a reload leaves: the controller's key and digest, not the reply.
    window.sessionStorage.setItem(
      'nocobase:submission:agent-1:portal:message:t-1',
      JSON.stringify({
        key: `${Date.now()}.00000000-0000-4000-8000-000000000000`,
        digest: 'x',
      }),
    );
    postMessage = (call) => sent((call.json as { content: string }).content);
    await render('/portal/tickets/mine/t-1');
    expect(
      await screen.findByText(enUS.support.unknownOutcome.message),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: enUS.support.unknownOutcome.resend,
      }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: enUS.support.unknownOutcome.check }),
    );
    expect(
      await screen.findByText(enUS.support.unknownOutcome.manual),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', {
        name: enUS.support.unknownOutcome.alreadyThere,
      }),
    );
    const box = screen.getByRole('textbox', {
      name: enUS.portal.composer.label,
    });
    await userEvent.clear(box);
    await userEvent.type(box, 'A new reply.');
    await userEvent.click(
      screen.getByRole('button', { name: enUS.portal.composer.send }),
    );
    expect(await screen.findByText('A new reply.')).toBeInTheDocument();
  });

  it('creates a ticket by sending the same request again, or finds it by checking', async () => {
    let calls = 0;
    createAnswer = (call) => {
      calls += 1;
      return calls === 1
        ? apiError(502)
        : {
            data: { ...ticket, title: (call.json as { title: string }).title },
          };
    };
    await render('/portal/tickets/mine/new');
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Subject/u), 'Export');
    await userEvent.type(
      await within(dialog).findByLabelText(/How can we help/u),
      'It fails.',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.portal.new.create }),
    );
    expect(
      await within(dialog).findByText(enUS.support.unknownOutcome.message),
    ).toBeInTheDocument();

    // Found by checking: the list has it, made since the attempt.
    listAnswer = () =>
      page([
        {
          ...row,
          id: 't-7',
          title: 'Export',
          createdAt: new Date().toISOString(),
        },
      ]);
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: enUS.support.unknownOutcome.check,
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/portal/tickets/mine/t-7',
      ),
    );
    expect(keys.filter((item) => item.path === 'portal/tickets')).toHaveLength(
      1,
    );
  });

  it('creates a ticket by sending the same request again with the same key', async () => {
    let calls = 0;
    createAnswer = () => {
      calls += 1;
      return calls === 1 ? apiError(500) : { data: ticket };
    };
    await render('/portal/tickets/mine/new');
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Subject/u), 'Export');
    await userEvent.type(
      await within(dialog).findByLabelText(/How can we help/u),
      'It fails.',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.portal.new.create }),
    );
    await userEvent.click(
      await within(dialog).findByRole('button', {
        name: enUS.support.unknownOutcome.resend,
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/portal/tickets/mine/t-1',
      ),
    );
    const creates = keys.filter((item) => item.path === 'portal/tickets');
    expect(creates).toHaveLength(2);
    expect(creates[1]?.key).toBe(creates[0]?.key);
  });
});

describe('portal reply files', () => {
  const posted = () =>
    api.mock.calls
      .map(([call]) => call)
      .filter(
        (call) =>
          call.method === 'POST' && call.path === 'portal/tickets/t-1/messages',
      )
      .map((call) => call.json as { content: string; fileIds?: string[] });
  const answer = (call: ApiCall) => ({
    data: {
      message: {
        id: 'm-sent',
        at: new Date().toISOString(),
        kind: 'customer',
        fromMe: true,
        author: { name: 'Li Lei' },
        content: (call.json as { content: string }).content,
      },
      ticket,
    },
  });
  const input = () =>
    screen.getByTestId('attach-files-input') as HTMLInputElement;
  const file = (name: string) => new File(['x'], name, { type: 'text/plain' });
  async function box() {
    const found = await screen.findByRole('textbox', {
      name: enUS.portal.composer.label,
    });
    // A draft an earlier test left for this ticket is kept while the app runs.
    await userEvent.clear(found);
    return found;
  }

  it('retries the same attachment and clears only this ticket’s draft', async () => {
    postMessage = () => apiError(400, 'TOO_MANY_ATTACHMENTS');
    await render('/portal/tickets/mine/t-1');
    const text = await box();
    await retryWithAttachment({
      text,
      current: 'portal:t-1',
      other: 't-1',
      sendLabel: enUS.portal.composer.send,
      allowRetry: () => {
        postMessage = answer;
      },
      requests: posted,
    });
  });

  it('lists the files under the words, removes one, and sends the rest without words', async () => {
    postMessage = answer;
    const user = userEvent.setup();
    await render('/portal/tickets/mine/t-1');
    const text = await box();
    await user.upload(input(), [file('log.txt'), file('trace.txt')]);
    expect(await screen.findByText('log.txt')).toBeVisible();
    expect(await screen.findByText('trace.txt')).toBeVisible();
    expect(text).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Remove "log.txt"' }));
    await waitFor(() =>
      expect(screen.queryByText('log.txt')).not.toBeInTheDocument(),
    );
    const send = screen.getByRole('button', {
      name: enUS.portal.composer.send,
    });
    await waitFor(() =>
      expect(send).not.toHaveAttribute('aria-disabled', 'true'),
    );
    await user.click(send);
    await waitFor(() => expect(posted()).toHaveLength(1));
    expect(posted()[0]).toEqual({
      content: '',
      fileIds: [expect.stringMatching(/^upload-/u)],
    });
    await waitFor(() =>
      expect(screen.queryByText('trace.txt')).not.toBeInTheDocument(),
    );
  });

  it('brings a draft’s files back under the words, taken out of the words the editor wrote, brackets in their names and all', async () => {
    postMessage = answer;
    const files = [
      draftFile('f-image', 'review [prod].png', 'image/png'),
      draftFile('f-log', 'trace [v2].log', 'text/plain'),
      draftFile('f-odd', 'a]b.png', 'image/png'),
    ];
    writeDraft('agent-1', 'portal:t-1', editorDraft(files));
    writeDraftExtras('agent-1', 'portal:t-1', { files });
    const user = userEvent.setup();
    await render('/portal/tickets/mine/t-1');
    const text = await screen.findByRole('textbox', {
      name: enUS.portal.composer.label,
    });
    expect(text).toHaveValue('See here and then');
    for (const file of files)
      expect(await screen.findByText(file.filename)).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'Remove "review [prod].png"' }),
    );
    await waitFor(() =>
      expect(screen.queryByText('review [prod].png')).not.toBeInTheDocument(),
    );
    await user.click(
      screen.getByRole('button', { name: enUS.portal.composer.send }),
    );
    await waitFor(() => expect(posted()).toHaveLength(1));
    expect(posted()[0]).toEqual({
      content: 'See here and then',
      fileIds: ['f-log', 'f-odd'],
    });
  });
});
