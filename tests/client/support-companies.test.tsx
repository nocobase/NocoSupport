import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import CompaniesPage from '../../client/pages/support/companies/index.js';
import NewCompanyPage from '../../client/pages/support/companies/new.js';
import { RevenueField } from '../../client/pages/support/companies/detail/revenue-field.js';
import {
  agent,
  apiError,
  renderSupport,
  type Grants,
} from '../helpers/support-client.js';

const company = {
  id: 'c-1',
  name: 'Acme Robotics',
  type: 'direct',
  industry: 'software',
  country: 'CN',
  state: 'Zhejiang',
  city: 'Hangzhou',
  ownerId: agent.id,
  owner: agent,
  status: 'active',
  updatedAt: '2026-10-01T08:00:00.000Z',
  ticketStats: {
    openTickets: 7,
    breachedTickets: 2,
    atRiskTickets: 1,
    urgentTickets: 0,
    lastTicketActivityAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
  },
  service: { state: 'active', endsAt: '2027-12-31', services: ['Premium'] },
};
const page = (rows: unknown[], total = rows.length) => ({
  data: rows,
  meta: { page: 1, pageSize: 20, total },
});
const all: Grants = {
  'composite:support.companies': ['view', 'create', 'edit', 'delete'],
};

let listAnswer: (call: ApiCall) => unknown;
let createAnswer: (call: ApiCall) => unknown;
let deleteAnswer: (call: ApiCall) => unknown;
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'DELETE') return deleteAnswer(call);
  if (call.method === 'GET' && call.path === 'companies')
    return listAnswer(call);
  if (call.method === 'POST' && call.path === 'companies')
    return createAnswer(call);
  if (call.method === 'GET' && call.path === 'supportAssignees')
    return { data: [agent, { id: 'u-2', name: 'Bea Chen' }] };
  return apiError(404, 'NOT_HANDLED');
});

function Pages() {
  return (
    <Routes>
      <Route path='/companies' element={<CompaniesPage />}>
        <Route path='new' element={<NewCompanyPage />} />
        <Route path=':companyId' element={<h2>Company page</h2>} />
      </Route>
    </Routes>
  );
}

function render(route = '/companies', grants: Grants = all) {
  return renderSupport(<Pages />, { route, grants, api });
}

describe('companies list', () => {
  beforeEach(() => {
    api.mockClear();
    listAnswer = () => page([company]);
    createAnswer = () => apiError(500);
    deleteAnswer = () => new Response(null, { status: 204 });
  });

  it('searches by a keyword typed at the top of the Filters menu, shown as a chip until it is removed', async () => {
    await render('/companies');

    await userEvent.click(
      await screen.findByRole('button', { name: enUS.listToolbar.filters }),
    );
    const box = await screen.findByRole('textbox', {
      name: enUS.listToolbar.searchIn.companies,
    });
    await userEvent.type(box, 'Acme{Enter}');
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'companies',
          query: expect.objectContaining({ q: 'Acme' }),
        }),
      ),
    );
    const removeName = enUS.listToolbar.removeFilter.replace(
      '{{name}}',
      enUS.listToolbar.keyword,
    );
    await userEvent.click(
      await screen.findByRole('button', { name: removeName }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: removeName }),
      ).not.toBeInTheDocument(),
    );
  });

  it('asks for the page the URL names, needing attention first, and shows a row per company', async () => {
    await render('/companies?type=direct&status=active&page=2');

    expect(
      await screen.findByRole('link', { name: company.name }),
    ).toHaveAttribute('href', expect.stringContaining('/companies/c-1'));
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'companies',
        query: {
          type: 'direct',
          status: 'active',
          page: '2',
          pageSize: '20',
          sort: 'attention',
          order: 'desc',
        },
      }),
    );
    // Rows loaded: New company heads the list, under the header with its filters, as New task heads the tasks.
    const create = screen.getByRole('button', {
      name: enUS.companies.create.action,
    });
    expect(
      screen.getByRole('navigation', { name: enUS.navigation.customers })
        .parentElement,
    ).not.toContainElement(create);
    // The type and status filters both count.
    const toggle = screen.getByRole('button', {
      name: enUS.listToolbar.filtersApplied.replace('{{count}}', '2'),
    });
    expect(toggle.compareDocumentPosition(create)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    // At the far end of the header, after the Customers tabs, the companies' among them.
    const tabs = screen.getByRole('navigation', {
      name: enUS.navigation.customers,
    });
    expect(tabs.compareDocumentPosition(toggle)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(
      within(tabs).getByRole('link', { name: /Companies/ }),
    ).toHaveAttribute('aria-current', 'page');
    // The applied filters follow the toggle as chips, each removable.
    expect(
      screen.getByRole('button', {
        name: enUS.listToolbar.removeFilter.replace(
          '{{name}}',
          enUS.companies.fields.type,
        ),
      }),
    ).toBeInTheDocument();
    // The toggle opens a menu of what the list filters by, led by the list's keyword box, which takes the caret.
    await userEvent.click(toggle);
    expect(
      // Named with the value it is set to.
      await screen.findByRole('menuitem', {
        name: new RegExp(`^${enUS.companies.fields.type}`, 'u'),
      }),
    ).toBeInTheDocument();
    const keyword = screen.getByRole('textbox', {
      name: enUS.listToolbar.searchIn.companies,
    });
    await waitFor(() => expect(keyword).toHaveFocus());
    // The industry is on the company's page, not the list's rows.
    expect(screen.queryByText('Software')).toBeNull();
  });

  it('filters by where the service stands, only for who may see services', async () => {
    await render('/companies?service=expired', {
      ...all,
      'composite:support.companyServices': ['view'],
    });
    expect(
      await screen.findByRole('button', {
        name: enUS.listToolbar.removeFilter.replace(
          '{{name}}',
          enUS.companies.card.columns.service,
        ),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(enUS.companies.filters.service.expired),
    ).toBeVisible();
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'companies',
        query: expect.objectContaining({ service: 'expired' }),
      }),
    );

    api.mockClear();
    cleanup();
    await render('/companies?service=expired');
    await screen.findByRole('link', { name: company.name });
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'companies',
        query: expect.objectContaining({ service: 'expired' }),
      }),
    );
  });

  it('leads each row with its open tickets, and the owner, service and latest activity under them', async () => {
    listAnswer = () =>
      page([
        { ...company, shortName: 'Acme' },
        {
          ...company,
          id: 'c-2',
          name: 'Quiet Partners',
          type: null,
          industry: null,
          status: 'inactive',
          ticketStats: {
            openTickets: 0,
            breachedTickets: 0,
            atRiskTickets: 0,
            urgentTickets: 0,
            lastTicketActivityAt: null,
          },
          service: { state: 'none', endsAt: null, services: [] },
        },
      ]);
    await render();

    // The short name is the row's link and title; the full name sits under it.
    const link = await screen.findByRole('link', { name: 'Acme' });
    expect(link).toHaveAttribute(
      'href',
      expect.stringContaining('/companies/c-1'),
    );
    const card = link.closest('li')!;
    // The second line: the full name under the short one, without the industry.
    expect(within(card).getByText(company.name)).toBeInTheDocument();
    expect(within(card).getByText('7')).toBeInTheDocument();
    expect(
      within(card).getByText(enUS.companies.card.openTickets),
    ).toBeInTheDocument();
    expect(
      within(card).getByText(
        enUS.companies.card.breached_other.replace('{{count}}', '2'),
      ),
    ).toBeInTheDocument();
    expect(
      within(card).getByText(
        enUS.companies.card.atRisk_one.replace('{{count}}', '1'),
      ),
    ).toBeInTheDocument();
    // No urgent tickets, no urgent count.
    expect(within(card).queryByText(/urgent/u)).not.toBeInTheDocument();
    expect(within(card).getByText(agent.name)).toBeInTheDocument();
    // The service by name; one in force says nothing more.
    expect(within(card).getByText('Premium')).toBeInTheDocument();
    expect(
      within(card).queryByText(enUS.companies.card.service.active),
    ).not.toBeInTheDocument();
    expect(within(card).getByText('3 hours ago')).toBeInTheDocument();

    // A company with nothing open says so calmly, and an inactive one carries its status.
    const quiet = screen
      .getByRole('link', { name: 'Quiet Partners' })
      .closest('li')!;
    expect(
      within(quiet).getByText(enUS.companies.card.noOpenTickets),
    ).toBeInTheDocument();
    expect(
      within(quiet).getByText(enUS.companies.status.inactive),
    ).toBeInTheDocument();
    expect(
      within(quiet).getByText(enUS.companies.card.service.none),
    ).toBeInTheDocument();
  });

  it('hides the ticket block from who may not view tickets', async () => {
    listAnswer = () => page([{ ...company, ticketStats: null, service: null }]);
    await render();

    expect(
      await screen.findByRole('link', { name: company.name }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(enUS.companies.card.openTickets),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(enUS.companies.card.noOpenTickets),
    ).not.toBeInTheDocument();
  });

  it('changes the order through a column title, in the URL', async () => {
    await render('/companies?page=2');

    // Needing attention is the order at first, on the open tickets title.
    expect(
      await screen.findByRole('button', {
        name: enUS.companies.card.columns.tickets,
      }),
    ).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(
      screen.getByRole('button', {
        name: enUS.companies.card.columns.activity,
      }),
    );

    // A new order starts again from the first page.
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/companies?sort=lastTicketActivity&order=desc',
      ),
    );
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: 'companies',
          query: expect.objectContaining({
            sort: 'lastTicketActivity',
            page: '1',
          }),
        }),
      ),
    );
  });

  it('creates a company from the New row at the list head, and opens it again for the next', async () => {
    createAnswer = (call) => ({
      data: {
        ...company,
        id: 'c-2',
        name: (call.json as { name: string }).name,
      },
    });
    await render();

    await userEvent.click(
      await screen.findByRole('button', { name: enUS.companies.create.action }),
    );
    const group = await screen.findByRole('group', {
      name: enUS.companies.create.title,
    });
    // The name on the first line, then the short name, the type, the industry and the owner, as their placeholders.
    expect(
      within(group).getByPlaceholderText(
        enUS.companies.quickCreate.shortNamePlaceholder,
      ),
    ).toBeInTheDocument();
    await userEvent.type(
      within(group).getByRole('textbox', { name: enUS.companies.fields.name }),
      'Globex{Enter}',
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'companies',
          json: {
            name: 'Globex',
            shortName: null,
            type: null,
            industry: null,
            ownerId: agent.id,
          },
        }),
      ),
    );
    // Ready for the next one: the row stays open with an empty name.
    await waitFor(() =>
      expect(
        screen.getByRole('textbox', { name: enUS.companies.fields.name }),
      ).toHaveValue(''),
    );
  });

  it('opens the full create dialog from the New row with what was written there', async () => {
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.companies.create.action }),
    );
    const group = await screen.findByRole('group', {
      name: enUS.companies.create.title,
    });
    await userEvent.type(
      within(group).getByRole('textbox', { name: enUS.companies.fields.name }),
      'Globex',
    );
    await userEvent.type(
      within(group).getByPlaceholderText(
        enUS.companies.quickCreate.shortNamePlaceholder,
      ),
      'GX',
    );
    await userEvent.click(
      within(group).getByRole('button', { name: enUS.support.moreFields }),
    );

    const dialog = await screen.findByRole('dialog', {
      name: enUS.companies.create.title,
    });
    expect(
      within(dialog).getByRole('textbox', {
        name: new RegExp(`^${enUS.companies.fields.name}`),
      }),
    ).toHaveValue('Globex');
    expect(
      within(dialog).getByRole('textbox', {
        name: new RegExp(`^${enUS.companies.fields.shortName}`),
      }),
    ).toHaveValue('GX');
    // The row closed behind it.
    expect(
      screen.queryByRole('group', { name: enUS.companies.create.title }),
    ).not.toBeInTheDocument();
  });

  it('counts a short name past its limit at the end of its field in the New row, and sends nothing', async () => {
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.companies.create.action }),
    );
    const group = await screen.findByRole('group', {
      name: enUS.companies.create.title,
    });
    await userEvent.type(
      within(group).getByRole('textbox', { name: enUS.companies.fields.name }),
      'Globex',
    );
    const short = within(group).getByPlaceholderText(
      enUS.companies.quickCreate.shortNamePlaceholder,
    );
    // 21 characters: one past the short name's 20.
    await userEvent.click(short);
    await userEvent.paste('环'.repeat(21));
    expect(within(group).getByText('21 / 20')).toBeInTheDocument();
    await userEvent.type(
      within(group).getByRole('textbox', { name: enUS.companies.fields.name }),
      '{Enter}',
    );
    expect(api).not.toHaveBeenCalledWith(
      expect.objectContaining({ path: 'companies', method: 'POST' }),
    );
  });

  it('closes the New row on Escape while only a name is written', async () => {
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: enUS.companies.create.action }),
    );
    await userEvent.type(
      await screen.findByRole('textbox', { name: enUS.companies.fields.name }),
      'Glo{Escape}',
    );
    expect(
      screen.queryByRole('group', { name: enUS.companies.create.title }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: enUS.companies.create.action }),
    ).toBeInTheDocument();
  });

  it('shows the empty state with its action, and none in the header', async () => {
    listAnswer = () => page([]);
    await render();

    expect(
      await screen.findByText(enUS.companies.empty.title),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: enUS.companies.create.action }),
    ).toHaveLength(1);
  });

  it('asks for permission instead of offering to create without it', async () => {
    listAnswer = () => page([]);
    await render('/companies', {
      'composite:support.companies': ['view'],
    });

    expect(
      await screen.findByText(enUS.support.noCreatePermission),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: enUS.companies.create.action }),
    ).not.toBeInTheDocument();
  });

  it('tells no results apart from an empty list, and clears the filters', async () => {
    listAnswer = (call) => (call.query?.status ? page([]) : page([company]));
    await render('/companies?status=inactive');

    expect(
      await screen.findByText(enUS.companies.empty.noResults),
    ).toBeInTheDocument();
    const clear = screen.getAllByRole('button', {
      name: enUS.support.filters.clear,
    });
    await userEvent.click(clear[0]!);

    expect(
      await screen.findByRole('link', { name: company.name }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: enUS.listToolbar.filters }),
    ).toHaveFocus();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/companies$/u);
  });

  it('offers a retry for a failure, and none for a missing permission', async () => {
    listAnswer = () => apiError(500);
    const first = await render();
    expect(
      await screen.findByText(enUS.support.error.requestFailed),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: enUS['status.retry'] }),
    ).toBeInTheDocument();
    first.unmount();

    listAnswer = () => apiError(403, 'AUTHORIZATION_DENIED');
    await render();
    expect(
      await screen.findByText(enUS.support.error.forbidden),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: enUS['status.retry'] }),
    ).not.toBeInTheDocument();
  });

  it('confirms a delete and explains a company still in use', async () => {
    deleteAnswer = () => apiError(400, 'COMPANY_IN_USE');
    await render();

    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.support.actions.more.replace('{{name}}', company.name),
      }),
    );
    // The row opens the company: the menu holds Delete alone.
    expect(
      screen.queryByRole('menuitem', { name: enUS.support.actions.open }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole('menuitem', {
        name: enUS.support.actions.delete,
      }),
    );
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(
      enUS.companies.delete.title.replace('{{name}}', company.name),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.support.actions.delete }),
    );

    expect(
      await within(dialog).findByText(enUS.companies.delete.inUse),
    ).toBeInTheDocument();
    // A refusal a retry cannot change leaves only "Cancel".
    expect(
      within(dialog).queryByRole('button', {
        name: enUS.support.actions.delete,
      }),
    ).not.toBeInTheDocument();
  });

  it('leaves the row menu out without delete permission', async () => {
    await render('/companies', {
      'composite:support.companies': ['view', 'create'],
    });

    expect(
      await screen.findByRole('link', { name: company.name }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: enUS.support.actions.more.replace('{{name}}', company.name),
      }),
    ).not.toBeInTheDocument();
  });
});

describe('new company dialog', () => {
  beforeEach(() => {
    api.mockClear();
    listAnswer = () => page([company]);
  });

  it('validates on submit, without sending anything', async () => {
    createAnswer = vi.fn(() => apiError(500));
    await render('/companies/new');

    const dialog = await screen.findByRole('dialog', {
      name: enUS.companies.create.title,
    });
    await userEvent.type(
      within(dialog).getByLabelText(enUS.companies.fields.website),
      'example.com',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );

    expect(
      await within(dialog).findByText(enUS.companies.form.nameRequired),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(enUS.companies.form.websiteInvalid),
    ).toBeInTheDocument();
    expect(createAnswer).not.toHaveBeenCalled();
  });

  it('shows OWNER_INVALID under the owner and keeps the input', async () => {
    createAnswer = () =>
      apiError(400, 'OWNER_INVALID', {
        fieldViolations: [{ field: 'ownerId', reason: 'OWNER_INVALID' }],
      });
    await render('/companies/new');

    const dialog = await screen.findByRole('dialog', {
      name: enUS.companies.create.title,
    });
    const name = within(dialog).getByLabelText(/^Full name/u);
    await userEvent.type(name, 'Bright Labs');
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );

    expect(
      await within(dialog).findByText(enUS.support.ownerInvalid),
    ).toBeInTheDocument();
    expect(name).toHaveValue('Bright Labs');
    expect(screen.getByTestId('location')).toHaveTextContent('/companies/new');
  });

  it('creates with the signed-in person as owner, then opens the company', async () => {
    createAnswer = vi.fn((call: ApiCall) => ({
      data: {
        ...company,
        id: 'c-9',
        name: (call.json as { name: string }).name,
      },
    }));
    const view = await render('/companies/new?status=active');

    const dialog = await screen.findByRole('dialog', {
      name: enUS.companies.create.title,
    });
    await userEvent.type(
      within(dialog).getByLabelText(/^Full name/u),
      'Bright Labs',
    );
    await userEvent.type(
      within(dialog).getByLabelText(enUS.companies.fields.shortName),
      'Bright',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS.actions.create }),
    );

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/companies/c-9?status=active',
      ),
    );
    expect(createAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        // The particulars left blank are sent empty; an amount's currency only with an amount.
        json: {
          name: 'Bright Labs',
          shortName: 'Bright',
          type: null,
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
        },
      }),
    );
    expect(view.toasts()).toEqual([
      expect.objectContaining({
        type: 'success',
        title: enUS.companies.create.success.replace('{{name}}', 'Bright Labs'),
      }),
    ]);
  });
});

it.each([
  ['en-US', 'USD'],
  ['zh-CN', 'CNY'],
  ['ja-JP', 'USD'],
] as const)(
  'uses the same currency for new and unset revenue in %s',
  async (locale, expected) => {
    const options = { route: '/companies/new', grants: all, api, locale };
    await renderSupport(<Pages />, options);
    const currency = document.getElementById('company-new-form-currency');
    expect(currency).toHaveTextContent(expected);
    cleanup();

    const user = userEvent.setup();
    await renderSupport(
      <RevenueField
        id='edit'
        label='Revenue'
        editable
        company={{ annualRevenue: null, currency: null }}
        onSave={vi.fn()}
      />,
      options,
    );
    await user.click(screen.getByRole('button', { name: 'Revenue' }));
    expect(document.getElementById('edit-currency')).toHaveTextContent(
      expected,
    );
  },
);
