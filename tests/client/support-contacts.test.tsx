import type { ApiCall } from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { checkNameEdit } from '../helpers/record-detail.js';
import enUS from '../../client/locales/en-US.js';
import CompanyContactsTab from '../../client/pages/support/companies/detail/contacts.js';
import ContactCompanyDrawerPage from '../../client/pages/support/contacts/company-drawer.js';
import ContactTicketsTab from '../../client/pages/support/companies/detail/tickets.js';
import ContactPage from '../../client/pages/support/contacts/detail.js';
import ContactsPage from '../../client/pages/support/contacts/index.js';
import NewContactPage from '../../client/pages/support/contacts/new.js';
import {
  agent,
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

const acme = { id: 'c-1', name: 'Acme Robotics' };
const summary = {
  id: 'p-1',
  name: 'Li Lei',
  companyId: acme.id,
  company: acme,
  phone: '13800005217',
  email: 'lilei@acme.test',
  jobTitle: 'CTO',
  employed: true,
  primary: false,
  portalAccess: false,
  portal: { enabled: false, lastSignInAt: null },
  updatedAt: '2026-10-01T08:00:00.000Z',
};
const detail = {
  ...summary,
  gender: 'unknown',
  ownerId: agent.id,
  owner: agent,
  portalAccess: false,
  createdAt: '2026-09-01T08:00:00.000Z',
  version: 3,
  can: { edit: true, delete: true },
};
const all: Grants = {
  'composite:support.contacts': ['view', 'create', 'edit', 'delete'],
};

let createAnswer: (call: ApiCall) => unknown;
let patchAnswer: (call: ApiCall) => unknown;
let detailAnswer: () => unknown;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'contacts') return listAnswer();
  if (call.method === 'GET' && call.path === 'contacts/p-1')
    return detailAnswer();
  if (call.method === 'PATCH' && call.path === 'contacts/p-1')
    return patchAnswer(call);
  if (call.method === 'POST' && call.path === 'contacts')
    return createAnswer(call);
  if (call.method === 'GET' && call.path === 'companies/c-1')
    return {
      data: {
        id: 'c-1',
        name: acme.name,
        shortName: null,
        type: 'direct',
        industry: null,
        country: null,
        state: null,
        city: null,
        address: null,
        website: null,
        linkedin: null,
        employees: null,
        annualRevenue: null,
        currency: null,
        description: null,
        ownerId: agent.id,
        owner: agent,
        status: 'active',
        shareTickets: false,
        createdAt: '2026-09-01T08:00:00.000Z',
        updatedAt: '2026-10-01T08:00:00.000Z',
        version: 1,
        contactCount: 1,
        portalContactCount: 0,
        serviceCount: 0,
        can: { edit: false, delete: false },
      },
    };
  if (call.method === 'GET' && call.path === 'companyOptions')
    return { data: [{ ...acme, owner: agent }] };
  if (call.method === 'GET' && call.path === 'supportAssignees')
    return { data: [agent] };
  return apiError(404, 'NOT_HANDLED');
});

function Pages() {
  return (
    <Routes>
      <Route path='/contacts' element={<ContactsPage />}>
        <Route path='new' element={<NewContactPage />} />
        <Route
          path='companies/:companyId'
          element={<ContactCompanyDrawerPage />}
        >
          <Route path='contacts' element={<CompanyContactsTab />} />
        </Route>
        <Route path=':contactId' element={<ContactPage />}>
          <Route path='tickets' element={<ContactTicketsTab />}>
            <Route
              path='companies/:companyId'
              element={<ContactCompanyDrawerPage />}
            >
              <Route path='tickets' element={<ContactTicketsTab />} />
            </Route>
          </Route>
        </Route>
      </Route>
    </Routes>
  );
}

/** The contact's side column beside the tabs: its particulars and its customer portal group. */
async function findCard(): Promise<HTMLElement> {
  const details = await screen.findByRole('region', {
    name: enUS.contacts.detail.card,
  });
  expect(
    screen.getByRole('region', { name: enUS.contacts.detail.channels }),
  ).toBeInTheDocument();
  return details.closest('aside')!;
}

function render(route: string, grants: Grants = all) {
  return renderSupport(<Pages />, { route, grants, api });
}

beforeEach(() => {
  api.mockClear();
  listAnswer = () => ({
    data: [summary],
    meta: { page: 1, pageSize: 20, total: 1 },
  });
  detailAnswer = () => ({ data: detail });
  createAnswer = () => apiError(500);
  patchAnswer = () => apiError(500);
});

let listAnswer: () => unknown;

describe('contacts list, as the address book', () => {
  it('returns keyboard focus to Filters after clearing an empty search', async () => {
    listAnswer = () => ({
      data: [],
      meta: { page: 1, pageSize: 20, total: 0 },
    });
    await render('/contacts?q=missing');
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.support.filters.clear }),
    );
    expect(
      await screen.findByRole('button', { name: enUS.listToolbar.filters }),
    ).toHaveFocus();
  });
  it('marks who has left, not who can sign in to the portal, with their company by its short name', async () => {
    listAnswer = () => ({
      data: [
        summary,
        {
          ...summary,
          id: 'p-2',
          name: 'Han Mei',
          company: { ...acme, shortName: 'Acme' },
          employed: false,
          portalAccess: true,
          portal: { enabled: true, lastSignInAt: null },
        },
      ],
      meta: { page: 1, pageSize: 20, total: 2 },
    });
    await render('/contacts');

    // One row per contact, in the server's order: no table, no folded former contacts.
    const departed = (
      await screen.findByRole('link', { name: 'Han Mei' })
    ).closest('li')!;
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    // Portal access is the contact's page's to say, not the list's.
    expect(
      within(departed).queryByText(enUS.contacts.portalBadge.on),
    ).not.toBeInTheDocument();
    expect(
      within(departed).getByText(enUS.contacts.badge.left),
    ).toBeInTheDocument();
    // The short name, and the full name under it.
    expect(within(departed).getByText('Acme')).toBeInTheDocument();
    expect(within(departed).getByText(acme.name)).toBeInTheDocument();
    const other = screen.getByRole('link', { name: 'Li Lei' }).closest('li')!;
    // Without a short name, the full name.
    expect(within(other).getByText(acme.name)).toBeInTheDocument();
    expect(
      within(other).queryByText(enUS.contacts.portalBadge.on),
    ).not.toBeInTheDocument();
    expect(
      within(other).queryByText(enUS.contacts.badge.left),
    ).not.toBeInTheDocument();
  });

  it('shows the open tickets each contact raised, and nothing for one with none', async () => {
    listAnswer = () => ({
      data: [
        {
          ...summary,
          ticketStats: {
            openTickets: 3,
            breachedTickets: 1,
            atRiskTickets: 0,
            urgentTickets: 0,
            lastTicketActivityAt: '2026-10-01T08:00:00.000Z',
          },
        },
        {
          ...summary,
          id: 'p-2',
          name: 'Han Mei',
          ticketStats: {
            openTickets: 0,
            breachedTickets: 0,
            atRiskTickets: 0,
            urgentTickets: 0,
            lastTicketActivityAt: null,
          },
        },
      ],
      meta: { page: 1, pageSize: 20, total: 2 },
    });
    await render('/contacts');

    const busy = (await screen.findByRole('link', { name: 'Li Lei' })).closest(
      'li',
    )!;
    expect(within(busy).getByText('3')).toBeInTheDocument();
    expect(
      within(busy).getByText(enUS.companies.card.openTickets),
    ).toBeInTheDocument();
    const quiet = screen.getByRole('link', { name: 'Han Mei' }).closest('li')!;
    expect(
      within(quiet).queryByText(enUS.companies.card.openTickets),
    ).not.toBeInTheDocument();
    expect(
      within(quiet).queryByText(enUS.companies.card.noOpenTickets),
    ).not.toBeInTheDocument();
  });

  it('filters through a menu, as the company list does, and shows the applied filters as chips', async () => {
    await render('/contacts');
    await screen.findByRole('link', { name: 'Li Lei' });

    // No text search: the Filters menu alone sits in the header; New contact heads the list under it.
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    const filters = screen.getByRole('button', {
      name: enUS.listToolbar.filters,
    });
    const create = screen.getByRole('button', {
      name: enUS.contacts.create.action,
    });
    expect(filters.compareDocumentPosition(create)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(
      screen.getByRole('navigation', { name: enUS.navigation.customers })
        .parentElement,
    ).not.toContainElement(create);

    // Opened, the row asks for the name, the company, the email, the phone and the job title; without a company Enter
    // creates nothing.
    await userEvent.click(create);
    const group = await screen.findByRole('group', {
      name: enUS.contacts.create.title,
    });
    for (const field of [
      enUS.contacts.fields.email,
      enUS.contacts.fields.phone,
      enUS.contacts.fields.jobTitle,
    ])
      expect(within(group).getByPlaceholderText(field)).toBeInTheDocument();
    await userEvent.type(
      within(group).getByRole('textbox', { name: enUS.contacts.fields.name }),
      'Han Meimei{Enter}',
    );
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: 'POST', path: 'contacts' }),
    );
    await userEvent.click(
      within(group).getByRole('button', { name: enUS.actions.cancel }),
    );

    await userEvent.click(filters);
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.contacts.fields.employed,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.contacts.filters.leftOnly,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'contacts',
          query: expect.objectContaining({ employed: 'false' }),
        }),
      ),
    );
    // The applied filter follows the menu as a chip that removes it.
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.listToolbar.removeFilter.replace(
          '{{name}}',
          enUS.contacts.fields.employed,
        ),
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/contacts$/u),
    );
  });

  it('filters by portal sign-in, and searches the companies the company filter offers', async () => {
    await render('/contacts');
    await screen.findByRole('link', { name: 'Li Lei' });

    await userEvent.click(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.contacts.fields.portalAccess,
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', {
        name: enUS.contacts.filters.portalOn,
      }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'contacts',
          query: expect.objectContaining({ portalAccess: 'true' }),
        }),
      ),
    );

    // The menu stays open after a value is picked: the company filter is beside it.
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.contacts.fields.company,
      }),
    );
    const search = await screen.findByRole('textbox', {
      name: enUS.contacts.filters.searchCompany,
    });
    expect(
      await screen.findByRole('menuitemradio', { name: acme.name }),
    ).toBeInTheDocument();
    await userEvent.type(search, 'Acme');
    expect(search).toHaveValue('Acme');
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'companyOptions',
          query: expect.objectContaining({ q: 'Acme' }),
        }),
      ),
    );
  });

  it("pages through the server's results, as every list does", async () => {
    listAnswer = () => ({
      data: [summary],
      meta: { page: 1, pageSize: 20, total: 45 },
    });
    await render('/contacts');

    await screen.findByRole('link', { name: 'Li Lei' });
    await userEvent.click(screen.getByRole('button', { name: /next page/iu }));
    expect(screen.getByTestId('location')).toHaveTextContent('page=2');
  });

  it('copies a phone or an email from the row with a click', async () => {
    await render('/contacts');

    const row = (await screen.findByRole('link', { name: 'Li Lei' })).closest(
      'li',
    )!;
    const copy = (field: string) =>
      enUS.contacts.directory.copy.replace('{{field}}', field);
    expect(
      within(row).getByRole('button', {
        name: `${copy(enUS.contacts.fields.phone)} 13800005217`,
      }),
    ).toBeInTheDocument();
    expect(
      within(row).getByRole('button', {
        name: `${copy(enUS.contacts.fields.email)} lilei@acme.test`,
      }),
    ).toBeInTheDocument();
  });
});

describe("a contact's company", () => {
  it('opens in a drawer over the list, showing what the company page shows', async () => {
    await render('/contacts', {
      ...all,
      'composite:support.companies': ['view'],
    });

    const row = (await screen.findByRole('link', { name: 'Li Lei' })).closest(
      'li',
    )!;
    await userEvent.click(within(row).getByRole('link', { name: acme.name }));
    const drawer = await screen.findByRole('dialog', { name: acme.name });
    // The page's card and tabs, opening on the first tab the viewer may see.
    expect(
      await within(drawer).findByRole('region', {
        name: enUS.companies.detail.card,
      }),
    ).toBeInTheDocument();
    const tabs = within(drawer).getByRole('navigation', {
      name: enUS.companies.tabs.label,
    });
    expect(
      within(tabs).getByRole('link', {
        name: new RegExp(`^${enUS.companies.tabs.contacts}`, 'u'),
      }),
    ).toHaveAttribute('aria-current', 'page');
    expect(await within(drawer).findByText('Li Lei')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/contacts/companies/c-1/contacts',
    );
  });

  it('reads as text for who may not view companies', async () => {
    await render('/contacts');

    const row = (await screen.findByRole('link', { name: 'Li Lei' })).closest(
      'li',
    )!;
    expect(within(row).getByText(acme.name)).toBeInTheDocument();
    expect(
      within(row).queryByRole('link', { name: acme.name }),
    ).not.toBeInTheDocument();
  });
});

describe('contact page', () => {
  it("opens on the contact's tickets and opens its company in a drawer over the tab", async () => {
    await render('/contacts/p-1', {
      ...all,
      'composite:support.tickets': ['view'],
      'composite:support.tasks': ['view'],
      'composite:support.companies': ['view'],
    });

    await findCard();
    const heading = screen.getByRole('heading', { name: detail.name });
    expect(heading).toBeInTheDocument();
    const tabs = screen.getByRole('navigation', {
      name: enUS.contacts.tabs.label,
    });
    expect(
      within(tabs).getByRole('link', {
        name: new RegExp(`^${enUS.contacts.tabs.tickets}`, 'u'),
      }),
    ).toHaveAttribute('aria-current', 'page');
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'GET',
          path: 'tickets',
          query: expect.objectContaining({ contactId: 'p-1' }),
        }),
      ),
    );

    // The company's name, in the side column only (not under the contact's), opens the company over the tab.
    const links = screen.getAllByRole('link', { name: acme.name });
    expect(links).toHaveLength(1);
    await userEvent.click(links[0]);
    expect(
      await screen.findByRole('dialog', { name: acme.name }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(
      // On the company's first tab the viewer may see.
      '/contacts/p-1/tickets/companies/c-1/tickets',
    );
  });

  it('discards an inline name on Escape and keeps the detail editable after saving', async () => {
    patchAnswer = vi.fn(() => ({
      data: { id: detail.id, name: 'New name', version: detail.version + 1 },
    }));
    await render('/contacts/p-1');
    await checkNameEdit(enUS.contacts, detail.name, patchAnswer);
  });

  it('copies the phone with a click, and edits it only from its pencil', async () => {
    const user = userEvent.setup();
    const view = await render('/contacts/p-1?employed=true');

    const card = await findCard();
    const phone = within(card).getByRole('button', {
      name: enUS.contacts.fields.phone,
    });
    await user.click(phone);
    await waitFor(async () =>
      expect(await navigator.clipboard.readText()).toBe('13800005217'),
    );
    await waitFor(() =>
      expect(view.toasts()).toEqual([
        expect.objectContaining({ title: enUS.support.copied }),
      ]),
    );
    // A click leaves it as it reads; its pencil opens it.
    expect(
      within(card).queryByRole('textbox', { name: enUS.contacts.fields.phone }),
    ).toBeNull();
    await user.dblClick(phone);
    expect(
      within(card).queryByRole('textbox', { name: enUS.contacts.fields.phone }),
    ).toBeNull();
  });

  it('says who stopped being the primary contact when another one is made primary', async () => {
    patchAnswer = vi.fn(() => ({
      data: { ...detail, primary: true, version: 4 },
      previousPrimary: { id: 'p-2', name: 'Han Meimei' },
    }));
    const view = await render('/contacts/p-1?employed=true');

    const card = await findCard();
    // Yes or No from a list, as the other values are changed.
    await userEvent.dblClick(
      within(card).getByRole('button', {
        name: enUS.contacts.fields.primary,
      }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: enUS.support.yes }),
    );

    await waitFor(() =>
      expect(view.toasts()).toEqual([
        expect.objectContaining({
          type: 'success',
          title: enUS.contacts.primary.replaced
            .replace('{{name}}', detail.name)
            .replace('{{previous}}', 'Han Meimei'),
        }),
      ]),
    );
    expect(patchAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ json: { version: 3, primary: true } }),
    );
    expect(
      await within(card).findByRole('button', {
        name: enUS.contacts.fields.primary,
      }),
    ).toHaveTextContent(enUS.support.yes);
  });

  it('keeps a refused switch where it was and explains why under it', async () => {
    patchAnswer = () =>
      apiError(400, 'COMPANY_INACTIVE', {
        fieldViolations: [
          { field: 'portalAccess', reason: 'COMPANY_INACTIVE' },
        ],
      });
    await render('/contacts/p-1');

    const card = await findCard();
    const portal = within(card).getByRole('switch', {
      name: enUS.contacts.fields.portalAccess,
    });
    await userEvent.click(portal);

    expect(
      await within(card).findByText(enUS.contacts.portal.companyInactive),
    ).toBeInTheDocument();
    await waitFor(() => expect(portal).not.toBeChecked());
  });

  it('shows the one-time password once portal access is turned on, and keeps it out of the record', async () => {
    patchAnswer = vi.fn(() => ({
      data: {
        ...detail,
        portalAccess: true,
        version: 4,
        portal: {
          enabled: true,
          userId: 'u-9',
          lastSignInAt: null,
          initialPassword: 'Tr7-kq9-Lm2',
        },
      },
    }));
    await render('/contacts/p-1');

    const card = await findCard();
    await userEvent.click(
      within(card).getByRole('switch', {
        name: enUS.contacts.fields.portalAccess,
      }),
    );
    const issued = await screen.findByRole('dialog', {
      name: enUS.contacts.portal.created.title.replace('{{name}}', detail.name),
    });
    expect(within(issued).getByText('Tr7-kq9-Lm2')).toBeInTheDocument();
    expect(within(issued).getByText(detail.email)).toBeInTheDocument();
    expect(
      within(issued).getByRole('button', {
        name: enUS.contacts.portal.copyPassword,
      }),
    ).toBeInTheDocument();
    await userEvent.click(
      within(issued).getByRole('button', { name: enUS.contacts.portal.done }),
    );
    await waitFor(() => expect(screen.queryByText('Tr7-kq9-Lm2')).toBeNull());
    expect(
      within(card).getByRole('button', {
        name: enUS.contacts.portal.resetAction,
      }),
    ).toBeInTheDocument();
    // Under the row: how the contact signs in, and that they have not yet.
    expect(
      within(card).getByText(
        `${enUS.contacts.portal.signsInWithEmail} · ${enUS.contacts.portal.neverSignedIn}`,
      ),
    ).toBeInTheDocument();
  });

  it('asks before turning portal access off', async () => {
    detailAnswer = () => ({
      data: {
        ...detail,
        portalAccess: true,
        portal: { enabled: true, userId: 'u-9', lastSignInAt: null },
      },
    });
    patchAnswer = vi.fn(() => ({
      data: { ...detail, portalAccess: false, version: 4 },
    }));
    const view = await render('/contacts/p-1');

    const card = await findCard();
    await userEvent.click(
      within(card).getByRole('switch', {
        name: enUS.contacts.fields.portalAccess,
      }),
    );
    const confirm = await screen.findByRole('alertdialog');
    expect(patchAnswer).not.toHaveBeenCalled();
    await userEvent.click(
      within(confirm).getByRole('button', {
        name: enUS.contacts.portal.disable.confirm,
      }),
    );
    await waitFor(() =>
      expect(patchAnswer).toHaveBeenCalledWith(
        expect.objectContaining({
          json: { version: 3, portalAccess: false },
        }),
      ),
    );
    await waitFor(() =>
      expect(view.toasts()).toEqual([
        expect.objectContaining({
          title: enUS.contacts.portal.disable.done.replace(
            '{{name}}',
            detail.name,
          ),
        }),
      ]),
    );
  });

  it('keeps the switch off for a contact without an email, giving the reason only on hover', async () => {
    detailAnswer = () => ({ data: { ...detail, email: null } });
    await render('/contacts/p-1');

    const card = await findCard();
    expect(
      within(card).getByRole('switch', {
        name: enUS.contacts.fields.portalAccess,
      }),
    ).toHaveAttribute('data-disabled');
    expect(
      within(card).queryByText(enUS.contacts.portal.needsEmail),
    ).toBeNull();
  });

  it('shows the record as gone when it was deleted', async () => {
    detailAnswer = () => apiError(404, 'CONTACT_NOT_FOUND');
    await render('/contacts/p-1');

    expect(
      await screen.findByText(enUS.support.error.notFound),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: enUS['status.retry'] }),
    ).not.toBeInTheDocument();
  });

  it('reads as text, without Delete, for a viewer who may not change it', async () => {
    detailAnswer = () => ({
      data: { ...detail, can: { edit: false, delete: false } },
    });
    await render('/contacts/p-1', { 'composite:support.contacts': ['view'] });

    const card = await findCard();
    expect(within(card).getByText(detail.email)).toBeInTheDocument();
    expect(within(card).queryByRole('switch')).not.toBeInTheDocument();
    // Delete is the header's only extra action, so without it there is no menu.
    expect(
      screen.queryByRole('button', { name: enUS.support.actions.moreActions }),
    ).not.toBeInTheDocument();
  });
});

describe('new contact dialog', () => {
  async function fill(): Promise<HTMLElement> {
    const dialog = await screen.findByRole('dialog', {
      name: enUS.contacts.create.title,
    });
    await userEvent.type(within(dialog).getByLabelText(/^Name/u), 'Wang Fang');
    await userEvent.click(within(dialog).getByLabelText(/^Company/u));
    await userEvent.click(
      await screen.findByRole('option', { name: acme.name }),
    );
    return dialog;
  }

  it('takes the chosen company’s owner as the owner, the last field before portal sign-in', async () => {
    await render('/contacts/new');
    const dialog = await fill();
    const owner = within(dialog).getByLabelText(enUS.contacts.fields.owner);
    await waitFor(() => expect(owner).toHaveValue(agent.name));
    const labels = within(dialog)
      .getAllByText(
        (_, element) =>
          element?.getAttribute('data-slot') === 'field-label' ||
          element?.tagName === 'LABEL',
      )
      .map((label) => label.textContent ?? '');
    const at = (text: string) =>
      labels.findIndex((label) => label.startsWith(text));
    expect(at(enUS.contacts.fields.owner)).toBe(
      at(enUS.contacts.fields.portalAccess) - 1,
    );
  });

  it('checks the email format before sending', async () => {
    createAnswer = vi.fn(() => apiError(500));
    await render('/contacts/new');

    const dialog = await screen.findByRole('dialog', {
      name: enUS.contacts.create.title,
    });
    await userEvent.type(
      within(dialog).getByLabelText(enUS.contacts.fields.email),
      'not-an-email',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );

    expect(
      await within(dialog).findByText(enUS.contacts.form.emailInvalid),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(enUS.contacts.form.nameRequired),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(enUS.contacts.form.companyRequired),
    ).toBeInTheDocument();
    expect(createAnswer).not.toHaveBeenCalled();
  });

  it('shows EMAIL_TAKEN under the email', async () => {
    createAnswer = () =>
      apiError(409, 'EMAIL_TAKEN', {
        fieldViolations: [{ field: 'email', reason: 'EMAIL_TAKEN' }],
      });
    await render('/contacts/new');

    const dialog = await fill();
    await userEvent.type(
      within(dialog).getByLabelText(enUS.contacts.fields.email),
      'lilei@acme.test',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );

    expect(
      await within(dialog).findByText(enUS.contacts.form.emailTaken),
    ).toBeInTheDocument();
  });

  it('shows COMPANY_INACTIVE under the company', async () => {
    createAnswer = () =>
      apiError(400, 'COMPANY_INACTIVE', {
        fieldViolations: [{ field: 'companyId', reason: 'COMPANY_INACTIVE' }],
      });
    await render('/contacts/new');

    const dialog = await fill();
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );

    expect(
      await within(dialog).findByText(enUS.contacts.form.companyInactive),
    ).toBeInTheDocument();
  });

  it('creates and stays on the list it opened over', async () => {
    createAnswer = vi.fn((call: ApiCall) => ({
      data: {
        ...detail,
        id: 'p-9',
        name: (call.json as { name: string }).name,
      },
    }));
    const view = await render('/contacts/new?employed=true');

    const dialog = await fill();
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/contacts\?employed=true$/u,
      ),
    );
    expect(createAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        json: {
          name: 'Wang Fang',
          companyId: acme.id,
          phone: null,
          email: null,
          jobTitle: null,
          gender: 'unknown',
          primary: false,
          // The company's owner, filled in when the company was picked.
          ownerId: agent.id,
          portalAccess: false,
        },
      }),
    );
    expect(view.toasts()).toEqual([
      expect.objectContaining({
        type: 'success',
        title: enUS.contacts.create.success.replace('{{name}}', 'Wang Fang'),
      }),
    ]);
  });
  it('turns portal access on only with an email, and shows the password once before closing', async () => {
    createAnswer = vi.fn((call: ApiCall) => ({
      data: {
        ...detail,
        id: 'p-9',
        name: (call.json as { name: string }).name,
        email: 'wangfang@acme.test',
        portalAccess: true,
        portal: {
          enabled: true,
          userId: 'u-9',
          lastSignInAt: null,
          initialPassword: 'Tr7-kq9-Lm2',
        },
      },
      previousPrimary: null,
    }));
    await render('/contacts/new?employed=true');

    const dialog = await fill();
    const portal = within(dialog).getByRole('switch', {
      name: enUS.contacts.fields.portalAccess,
    });
    // Without an email the switch is off and says why.
    expect(portal).toHaveAttribute('data-disabled');
    expect(
      within(dialog).getByText(enUS.contacts.portal.needsEmail),
    ).toBeInTheDocument();
    await userEvent.type(
      within(dialog).getByLabelText(enUS.contacts.fields.email),
      'wangfang@acme.test',
    );
    expect(portal).not.toHaveAttribute('data-disabled');
    expect(
      within(dialog).getByText(enUS.contacts.portal.signInWithEmail),
    ).toBeInTheDocument();
    await userEvent.click(portal);
    // A generated password is filled in, and staff may choose their own.
    const password = within(dialog).getByLabelText(
      enUS.contacts.portal.password,
    );
    expect((password as HTMLInputElement).value).toMatch(/^[A-Za-z2-9]{16}$/u);
    await userEvent.clear(password);
    await userEvent.type(password, 'short');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );
    expect(
      await within(dialog).findByText(enUS.contacts.form.portalPasswordLength),
    ).toBeInTheDocument();
    expect(createAnswer).not.toHaveBeenCalled();
    await userEvent.clear(password);
    await userEvent.type(password, 'Chosen-pass-42');
    await userEvent.click(
      within(dialog).getByRole('combobox', {
        name: enUS.contacts.form.primary,
      }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: enUS.support.yes }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );

    expect(createAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        json: expect.objectContaining({
          email: 'wangfang@acme.test',
          primary: true,
          portalAccess: true,
          portalPassword: 'Chosen-pass-42',
        }),
      }),
    );
    const issued = await screen.findByRole('dialog', {
      name: enUS.contacts.portal.created.title.replace('{{name}}', 'Wang Fang'),
    });
    expect(within(issued).getByText('Tr7-kq9-Lm2')).toBeInTheDocument();
    // The new-contact dialog waits behind the password until Done.
    expect(screen.getByTestId('location')).toHaveTextContent('/contacts/new');
    await userEvent.click(
      within(issued).getByRole('button', { name: enUS.contacts.portal.done }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/contacts\?employed=true$/u,
      ),
    );
  });
});
