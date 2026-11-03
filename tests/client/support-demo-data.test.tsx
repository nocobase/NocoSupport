import type { ApiCall } from '@nocobase/app-testing/client';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { DemoDataBanner } from '../../client/pages/support/demo-data/banner.js';
import { announceDemoDataChange } from '../../client/pages/support/demo-data/events.js';
import DemoDataPage, {
  type DemoStatus,
} from '../../client/pages/support/demo-data/index.js';
import { apiError, renderSupport } from '../helpers/support-client.js';

// Settings → Demo data: the dataset's status, importing it after a confirmation, and read-only for read-only users;
// and the banner above every page that offers the dataset and shows an import's progress.

const counts = {
  companies: 0,
  contacts: 0,
  companyServices: 0,
  tickets: 0,
  tasks: 0,
  approvals: 0,
  services: 0,
  tags: 0,
  accounts: 0,
};
const none: DemoStatus = {
  status: 'none',
  languages: ['zh-CN'],
  language: null,
  action: null,
  progress: 0,
  error: null,
  startedAt: null,
  importedAt: null,
  counts,
  accounts: [],
};
const present: DemoStatus = {
  ...none,
  status: 'present',
  language: 'zh-CN',
  importedAt: '2026-11-02T03:00:00.000Z',
  counts: { ...counts, companies: 7, tickets: 26, accounts: 1 },
  accounts: [
    {
      userId: 'u-1',
      username: 'demo_supervisor',
      email: 'demo_supervisor@demo.example',
      name: '沈嘉怡',
      role: 'supervisor',
      password: 'demo_supervisor123',
    },
  ],
};

let state: DemoStatus;
let imports: ApiCall[];
const api = vi.fn((call: ApiCall): unknown => {
  if (call.method === 'GET' && call.path === 'demoData') return { data: state };
  if (call.method === 'POST' && call.path === 'demoData/import') {
    imports.push(call);
    state = present;
    return { data: present };
  }
  return apiError(404, 'NOT_HANDLED');
});

function renderPage(actions: string[]) {
  return renderSupport(
    <Routes>
      <Route path='/settings/demo-data' element={<DemoDataPage />} />
    </Routes>,
    {
      route: '/settings/demo-data',
      grants: { 'settings:support.demoData': actions },
      api,
    },
  );
}

beforeEach(() => {
  api.mockClear();
  state = none;
  imports = [];
});

describe('demo data page', () => {
  it('imports the dataset after a confirmation, without a language choice while one language exists', async () => {
    const user = userEvent.setup();
    await renderPage(['read', 'update']);
    expect(
      await screen.findByText(enUS.demoData.statusHint.none),
    ).toBeVisible();
    expect(screen.queryByText(enUS.demoData.language)).toBeNull();
    expect(
      screen.getByRole('button', { name: enUS.demoData.remove }),
    ).toBeDisabled();
    await user.click(
      screen.getByRole('button', { name: enUS.demoData.import }),
    );
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(enUS.demoData.confirmImport.title);
    await user.click(
      within(dialog).getByRole('button', {
        name: enUS.demoData.confirmImport.action,
      }),
    );
    await waitFor(() => expect(imports).toHaveLength(1));
    expect(imports[0]?.json).toEqual({ language: 'zh-CN' });
    expect(await screen.findByText('demo_supervisor')).toBeVisible();
    expect(screen.getByText('demo_supervisor123')).toBeVisible();
    expect(
      screen.getByRole('button', { name: enUS.demoData.remove }),
    ).toBeEnabled();
  });

  it('shows the dataset read-only without `update`', async () => {
    state = {
      ...present,
      accounts: present.accounts.map((account) => ({
        ...account,
        password: null,
      })),
    };
    await renderPage(['read']);
    expect(await screen.findByText('demo_supervisor')).toBeVisible();
    expect(screen.getByText(enUS.demoData.readOnly)).toBeVisible();
    expect(
      screen.queryByRole('button', { name: enUS.demoData.import }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: enUS.demoData.remove }),
    ).toBeNull();
  });

  it('lists every colleague but one customer portal account, counting the rest', async () => {
    const customer = (name: string) => ({
      userId: `u-${name}`,
      username: null,
      email: `${name}@acme.demo.example`,
      name,
      role: 'customer' as const,
      password: `${name}123`,
    });
    state = {
      ...present,
      accounts: [
        ...present.accounts,
        customer('zhou'),
        customer('chen'),
        customer('zhao'),
      ],
    };
    await renderPage(['read', 'update']);
    expect(await screen.findByText('demo_supervisor')).toBeVisible();
    expect(screen.getByText('zhou@acme.demo.example')).toBeVisible();
    expect(screen.queryByText('chen@acme.demo.example')).toBeNull();
    expect(screen.queryByText('zhao@acme.demo.example')).toBeNull();
    expect(
      screen.getByText(
        enUS.demoData.moreCustomers_other.replace('{{count}}', '2'),
      ),
    ).toBeVisible();
  });
});

describe('demo data banner', () => {
  function renderBanner(actions: string[]) {
    return renderSupport(<DemoDataBanner />, {
      route: '/settings/demo-data',
      grants: { 'settings:support.demoData': actions },
      api,
    });
  }

  it('offers the dataset while none is imported, on the Demo data page too', async () => {
    await renderBanner(['read', 'update']);
    expect(await screen.findByText(enUS.demoData.banner.offer)).toBeVisible();
    expect(
      screen.getByRole('link', { name: enUS.demoData.banner.open }),
    ).toHaveAttribute('href', '/settings/demo-data');
  });

  it('shows the progress of an import as a bar', async () => {
    state = { ...none, status: 'importing', action: 'import', progress: 42.4 };
    await renderBanner(['read', 'update']);
    expect(
      await screen.findByText(enUS.demoData.banner.importing),
    ).toBeVisible();
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '42',
    );
    expect(screen.getByText('42%')).toBeVisible();
    expect(
      screen.queryByRole('link', { name: enUS.demoData.banner.open }),
    ).toBeNull();
  });

  it('shows an import started on the Demo data page at once', async () => {
    await renderBanner(['read', 'update']);
    expect(await screen.findByText(enUS.demoData.banner.offer)).toBeVisible();
    state = { ...none, status: 'importing', action: 'import', progress: 5 };
    act(() => announceDemoDataChange());
    expect(await screen.findByRole('progressbar')).toBeVisible();
  });

  it('is not shown without `update`', async () => {
    await renderBanner(['read']);
    await waitFor(() => expect(api).toHaveBeenCalledTimes(0));
    expect(screen.queryByText(enUS.demoData.banner.offer)).toBeNull();
  });
});
