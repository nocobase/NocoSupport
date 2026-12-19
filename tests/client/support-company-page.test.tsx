import type { ApiCall } from '@nocobase/app-testing/client';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { checkNameEdit } from '../helpers/record-detail.js';
import enUS from '../../client/locales/en-US.js';
import CompanyContactsTab from '../../client/pages/support/companies/detail/contacts.js';
import CompanyPage from '../../client/pages/support/companies/detail/index.js';
import CompanyServicesTab from '../../client/pages/support/companies/detail/services.js';
import EditCompanyServicePage from '../../client/pages/support/company-services/edit.js';
import NewCompanyServicePage from '../../client/pages/support/company-services/new.js';
import NewContactPage from '../../client/pages/support/contacts/new.js';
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
  state: null,
  city: 'Hangzhou',
  ownerId: agent.id,
  owner: agent,
  status: 'active',
  updatedAt: '2026-10-01T08:00:00.000Z',
  address: null,
  website: 'https://acme.test',
  linkedin: 'https://www.linkedin.com/company/acme-robotics/',
  annualRevenue: '35000000.00',
  currency: 'CNY',
  employees: null,
  description: null,
  shareTickets: false,
  createdAt: '2026-09-01T08:00:00.000Z',
  version: 2,
  contactCount: 1,
  portalContactCount: 2,
  serviceCount: 0,
  can: { edit: true, delete: true },
};
const contact = {
  id: 'p-1',
  name: 'Li Lei',
  companyId: company.id,
  company: { id: company.id, name: company.name },
  phone: null,
  email: null,
  jobTitle: null,
  employed: true,
  primary: true,
  portalAccess: false,
  portal: { enabled: false, lastSignInAt: null },
  updatedAt: '2026-10-01T08:00:00.000Z',
};
const all: Grants = {
  'composite:support.companies': ['view', 'create', 'edit', 'delete'],
  'composite:support.contacts': ['view', 'create', 'edit', 'delete'],
  'composite:support.companyServices': ['view', 'create', 'edit', 'delete'],
};

let patchAnswer: (call: ApiCall) => unknown;
let shownCompany: typeof company = company;
let servicesAnswer: () => unknown;
let optionsAnswer: () => unknown;
const reloadList = vi.fn();
const api = vi.fn((call: ApiCall) => {
  if (call.method === 'GET' && call.path === 'companies/c-1')
    return { data: shownCompany };
  if (call.method === 'PATCH' && call.path === 'companies/c-1')
    return patchAnswer(call);
  if (call.method === 'GET' && call.path === 'contacts')
    return { data: [contact], meta: { page: 1, pageSize: 20, total: 1 } };
  if (call.method === 'GET' && call.path === 'companies/c-1/services')
    return servicesAnswer();
  if (call.method === 'GET' && call.path === 'serviceOptions')
    return optionsAnswer();
  if (call.method === 'GET' && call.path === 'supportAssignees')
    return { data: [agent] };
  return apiError(404, 'NOT_HANDLED');
});

/** The company's page as client/routes.ts declares it, under a stand-in for the companies list. */
function Pages() {
  return (
    <Routes>
      <Route
        path='/companies'
        element={
          <Outlet context={{ reload: reloadList, afterDelete: reloadList }} />
        }
      >
        <Route path=':companyId' element={<CompanyPage />}>
          <Route path='contacts' element={<CompanyContactsTab />}>
            <Route path='new' element={<NewContactPage />} />
          </Route>
          <Route path='services' element={<CompanyServicesTab />}>
            <Route path='new' element={<NewCompanyServicePage />} />
            <Route
              path=':companyServiceId/edit'
              element={<EditCompanyServicePage />}
            />
          </Route>
        </Route>
      </Route>
    </Routes>
  );
}

function render(route: string, grants: Grants = all) {
  return renderSupport(<Pages />, { route, grants, api });
}

beforeEach(() => {
  api.mockClear();
  reloadList.mockClear();
  patchAnswer = () => apiError(500);
  shownCompany = company;
  servicesAnswer = () => ({ data: [] });
  optionsAnswer = () => ({ data: [{ id: 's-1', name: 'Standard support' }] });
});

describe('company page', () => {
  it('opens the first tab the viewer may see, with its count', async () => {
    await render('/companies/c-1?status=active');

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/companies/c-1/contacts?status=active',
      ),
    );
    expect(
      await screen.findByRole('heading', { name: company.name }),
    ).toBeInTheDocument();
    const tabs = screen.getByRole('navigation', {
      name: enUS.companies.tabs.label,
    });
    expect(
      within(tabs).getByRole('link', { name: /Contacts\s*1/u }),
    ).toHaveAttribute('aria-current', 'page');
    // The tab has rows: New contact heads its list and opens in place, not in a dialog over the tab.
    const create = await screen.findByRole('button', {
      name: enUS.contacts.create.action,
    });
    expect(create).not.toHaveAttribute('href');
    // In the tab's content, after the tab row rather than in it.
    expect(tabs).not.toContainElement(create);
    expect(tabs.compareDocumentPosition(create)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    // The company's menu follows its name, outside the heading.
    const heading = screen.getByRole('heading', { name: company.name });
    const more = screen.getByRole('button', {
      name: enUS.support.actions.moreActions,
    });
    expect(heading).not.toContainElement(more);
    // Below lg (as the test renders) it is in the bar over the page, with the details toggle before it.
    expect(document.querySelector('[data-slot="record-bar"]')).toContainElement(
      more,
    );
  });

  it('puts the Tickets tab first and 附件 last, for who may view tickets', async () => {
    await render('/companies/c-1/contacts', {
      ...all,
      'composite:support.tickets': ['view'],
    });

    const tabs = await screen.findByRole('navigation', {
      name: enUS.companies.tabs.label,
    });
    const links = within(tabs).getAllByRole('link');
    expect(links.at(0)).toHaveTextContent(enUS.companies.tabs.tickets);
    expect(links.at(0)).toHaveAttribute('href', '/companies/c-1/tickets');
    // The company's own files come last, for everyone who sees the company (attachments design §3.8).
    expect(links.at(-1)).toHaveTextContent(enUS.companies.tabs.attachments);
    expect(links.at(-1)).toHaveAttribute('href', '/companies/c-1/attachments');
  });

  it('leaves out the services tab for who may not view services', async () => {
    await render('/companies/c-1', {
      'composite:support.companies': ['view'],
      'composite:support.contacts': ['view'],
    });

    const tabs = await screen.findByRole('navigation', {
      name: enUS.companies.tabs.label,
    });
    expect(
      within(tabs).queryByRole('link', { name: /Services/u }),
    ).not.toBeInTheDocument();
    // No create permission: no primary action, and no Delete either.
    expect(
      screen.queryByRole('button', { name: enUS.contacts.create.action }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: enUS.support.actions.moreActions }),
    ).not.toBeInTheDocument();
  });

  it('opens 附件 when none of the other tabs may be seen', async () => {
    await render('/companies/c-1', {
      'composite:support.companies': ['view'],
    });

    // Every viewer of the company sees its files (attachments design §3.8), so there is always a tab to open.
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/companies\/c-1\/attachments$/u,
      ),
    );
  });

  it('shows the add action only inside the empty services tab', async () => {
    await render('/companies/c-1/services');

    expect(
      await screen.findByText(enUS.companyServices.empty.title),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: enUS.companyServices.add }),
    ).toHaveLength(1);
  });

  it('discards an inline name on Escape and keeps the detail editable after saving', async () => {
    patchAnswer = vi.fn(() => ({
      data: { id: company.id, name: 'New name', version: company.version + 1 },
    }));
    await render('/companies/c-1/contacts');
    await checkNameEdit(enUS.companies, company.name, patchAnswer);
  });

  it('keeps a refused name in editing with the error under it', async () => {
    patchAnswer = vi.fn(() =>
      apiError(400, 'INVALID_INPUT', {
        fieldViolations: [{ field: 'name', reason: 'too_small' }],
      }),
    );
    await render('/companies/c-1/contacts');

    const card = await screen.findByRole('region', {
      name: enUS.companies.detail.card,
    });
    const value = within(card).getByRole('button', {
      name: enUS.companies.fields.name,
    });
    fireEvent.doubleClick(value);
    const input = within(card).getByRole('textbox', {
      name: enUS.companies.fields.name,
    });
    await userEvent.clear(input);
    await userEvent.type(input, ' {Enter}');

    expect(
      await within(card).findByText(enUS.companies.form.nameRequired),
    ).toBeInTheDocument();
    expect(patchAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ json: { version: 2, name: '' } }),
    );
    expect(
      within(card).getByRole('textbox', { name: enUS.companies.fields.name }),
    ).toHaveAttribute('aria-invalid', 'true');
  });

  it("offers each value's pencil and copy button, the pencil editing as a double-click does", async () => {
    await render('/companies/c-1/contacts');

    const card = await screen.findByRole('region', {
      name: enUS.companies.detail.card,
    });
    const edit = within(card).getByRole('button', {
      name: enUS.support.property.edit.replace(
        '{label}',
        enUS.companies.fields.name,
      ),
    });
    // Every row copies, unprompted, except the switch's.
    expect(
      within(card).getAllByRole('button', { name: enUS.support.property.copy })
        .length,
    ).toBeGreaterThan(5);
    await userEvent.click(edit);
    expect(
      within(card).getByRole('textbox', { name: enUS.companies.fields.name }),
    ).toHaveValue(company.name);
  });

  it('counts who can sign in to the customer portal, beside the switch that shares tickets among them', async () => {
    await render('/companies/c-1/contacts');

    // A group of its own under the particulars.
    const card = await screen.findByRole('region', {
      name: enUS.companies.fields.portal,
    });
    const count = within(card).getByRole('link', {
      name: enUS.companies.detail.portalPeople_other.replace('{{count}}', '2'),
    });
    expect(count).toHaveAttribute('href', '/companies/c-1/contacts');
    // The portal's two rows are the card's last group, one under the other.
    const shared = within(card).getByRole('switch', {
      name: enUS.companies.fields.shareTickets,
    });
    expect(count.compareDocumentPosition(shared)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it.each([
    // Saved before addresses were checked: its scheme is not a web one and its host hides behind a user name.
    'ms-word:ofe|u|https://acme.test/x@linkedin.com/company/acme',
    // Digits after the scheme look like a port, but the scheme is still there.
    'vscode:123@linkedin.com/company/acme',
  ])(
    'shows the LinkedIn value %s, saved before addresses were checked, as plain text in the card and its editor',
    async (saved) => {
      shownCompany = { ...company, linkedin: saved };
      await render('/companies/c-1/contacts');

      const card = await screen.findByRole('region', {
        name: enUS.companies.detail.card,
      });
      await within(card).findByText(saved);
      expect(
        within(card).queryByRole('link', {
          name: new RegExp(`^${enUS.companies.fields.linkedin}`, 'u'),
        }),
      ).toBeNull();
      expect(card.querySelector('a[href*="linkedin"]')).toBeNull();

      // Edited in place, it reads as written, with nothing that opens it.
      await userEvent.click(
        within(card).getByRole('button', {
          name: `Edit ${enUS.companies.fields.linkedin}`,
        }),
      );
      expect(
        await within(card).findByRole('textbox', {
          name: enUS.companies.fields.linkedin,
        }),
      ).toHaveValue(saved);
      expect(card.querySelector('a[href*="linkedin"]')).toBeNull();
    },
  );

  it('shows the whole address of a LinkedIn value on another site', async () => {
    const saved = 'https://acme.test/company/acme';
    shownCompany = { ...company, linkedin: saved };
    await render('/companies/c-1/contacts');

    const card = await screen.findByRole('region', {
      name: enUS.companies.detail.card,
    });
    const linkedin = await within(card).findByRole('link', {
      name: new RegExp(`^${enUS.companies.fields.linkedin}`, 'u'),
    });
    expect(linkedin).toHaveTextContent(saved);
    expect(linkedin).toHaveAttribute('href', saved);
  });

  it('shows the LinkedIn page by its name, and saves the revenue with its currency', async () => {
    patchAnswer = vi.fn((call: ApiCall) => ({
      data: { ...company, ...(call.json as object), version: 3 },
    }));
    await render('/companies/c-1/contacts');

    const card = await screen.findByRole('region', {
      name: enUS.companies.detail.card,
    });
    // The chip reads the page's path, the part that tells pages apart, and opens the address as typed.
    const linkedin = within(card).getByRole('link', {
      name: new RegExp(`^${enUS.companies.fields.linkedin}`, 'u'),
    });
    expect(linkedin).toHaveTextContent(/^acme-robotics/u);
    expect(linkedin).toHaveAttribute(
      'href',
      'https://www.linkedin.com/company/acme-robotics/',
    );
    const revenue = within(card).getByRole('button', {
      name: enUS.companies.fields.annualRevenue,
    });
    // A whole amount, without decimals.
    expect(revenue).toHaveTextContent(/^CN¥35,000,000$/u);

    await userEvent.click(revenue);
    const amount = await screen.findByLabelText(enUS.companies.fields.amount);
    await userEvent.clear(amount);
    await userEvent.type(amount, '42000000{Enter}');
    await waitFor(() =>
      expect(patchAnswer).toHaveBeenCalledWith(
        expect.objectContaining({
          json: { version: 2, annualRevenue: '42000000', currency: 'CNY' },
        }),
      ),
    );
  });

  it('saves the location as one, and shows the latest company after someone else changed it', async () => {
    patchAnswer = vi.fn(() =>
      apiError(409, 'RECORD_CHANGED', {
        metadata: { record: { ...company, city: 'Ningbo', version: 3 } },
      }),
    );
    const view = await render('/companies/c-1/contacts');

    const card = await screen.findByRole('region', {
      name: enUS.companies.detail.card,
    });
    // One row for the country, state, city and address, edited together in a pop-up.
    await userEvent.click(
      within(card).getByRole('button', {
        name: enUS.companies.fields.location,
      }),
    );
    const city = await screen.findByLabelText(enUS.companies.fields.city);
    await userEvent.clear(city);
    await userEvent.type(city, 'Suzhou{Enter}');

    expect(patchAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        json: {
          version: 2,
          country: 'CN',
          state: null,
          city: 'Suzhou',
          address: null,
        },
      }),
    );
    expect(await within(card).findByText(/Ningbo/u)).toBeInTheDocument();
    expect(view.toasts()).toEqual([
      expect.objectContaining({
        type: 'error',
        title: enUS.support.saveError.changed,
      }),
    ]);
  });
});

describe("a company's services", () => {
  it('waits for the options before it can add, and explains a disabled service', async () => {
    const options = Promise.withResolvers<unknown>();
    optionsAnswer = () => options.promise;
    await render('/companies/c-1/services/new');

    const dialog = await screen.findByRole('dialog', {
      name: enUS.companyServices.addTitle,
    });
    expect(
      within(dialog).getByRole('button', { name: enUS.actions.add }),
    ).toBeDisabled();
    options.resolve({ data: [] });

    expect(
      await within(dialog).findByText(enUS.companyServices.form.noOptions),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: enUS.actions.add }),
    ).toBeDisabled();
  });

  it('offers a retry when the options fail to load', async () => {
    optionsAnswer = () => apiError(500);
    await render('/companies/c-1/services/new');

    const dialog = await screen.findByRole('dialog', {
      name: enUS.companyServices.addTitle,
    });
    expect(
      await within(dialog).findByText(enUS.companyServices.form.optionsFailed),
    ).toBeInTheDocument();
    optionsAnswer = () => ({ data: [{ id: 's-1', name: 'Standard support' }] });
    await userEvent.click(
      within(dialog).getByRole('button', { name: enUS['status.retry'] }),
    );
    expect(
      await within(dialog).findByLabelText(/^Service/u),
    ).toBeInTheDocument();
  });
});
