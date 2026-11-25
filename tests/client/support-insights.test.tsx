import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import InsightsPage from '../../client/pages/support/insights/index.js';
import { renderSupport, type Grants } from '../helpers/support-client.js';

afterEach(cleanup);

// The charts measure their box, which jsdom does not lay out.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

const copy = enUS.insights;
const report = copy.reportTab;
const reader: Grants = { 'settings:support.agent': ['read'] };

const figures = (tickets: number) => ({
  tickets,
  firstResponse: 90,
  resolution: 3000,
  slaMet: 3,
  slaBreached: 1,
});

const reportData = {
  from: '2026-10-27',
  to: '2026-11-25',
  open: 9,
  overall: figures(12),
  done: 7,
  reopened: 2,
  series: [
    {
      start: '2026-11-24',
      created: 5,
      done: 3,
      reopened: 1,
      firstResponse: 60,
      resolution: 600,
    },
    {
      start: '2026-11-25',
      created: 7,
      done: 4,
      reopened: 1,
      firstResponse: 120,
      resolution: null,
    },
  ],
  hours: Array.from({ length: 7 }, (_, day) =>
    Array.from({ length: 24 }, (_, hour) => (day === 1 && hour === 10 ? 3 : 0)),
  ),
  breakdowns: {
    company: [
      { key: 'c-1', label: 'Harbour Freight', ...figures(8) },
      { key: '', label: '', ...figures(4) },
    ],
    service: [{ key: 's-1', label: '企业版优先支持', ...figures(6) }],
    tag: [],
    source: [{ key: 'email', label: 'email', ...figures(12) }],
    priority: [],
    owner: [],
  },
  breached: [
    {
      id: 't-7',
      number: 7,
      title: 'Export fails',
      dueAt: '2026-11-02T02:00:00.000Z',
    },
  ],
};

const issues = [
  {
    kind: 'task',
    id: 'task-1',
    title: 'Fix scheduled tasks running twice',
    number: 18,
    status: 'todo',
    external: {
      platform: 'github',
      key: 'nocobase#123',
      url: 'https://example.test/123',
    },
    recent: 3,
    open: 2,
    tickets: 4,
    companies: 3,
    sample: [{ id: 't-58', number: 58, title: 'Reminders sent twice' }],
  },
  {
    kind: 'group',
    id: 'g-1',
    title: 'Garbled column names in exports',
    number: null,
    status: null,
    external: null,
    recent: 2,
    open: 2,
    tickets: 2,
    companies: 2,
    sample: [{ id: 't-61', number: 61, title: 'CSV headers garbled' }],
  },
];

function api() {
  return vi.fn((call: ApiCall) =>
    call.path === 'supportReport'
      ? { data: reportData }
      : call.path === 'supportTopIssues'
        ? { data: issues }
        : { data: [], meta: { total: 0, page: 1, pageSize: 8 } },
  );
}

it('reports how support did over the period: metric cards, charts, a breakdown and the tickets past their SLA', async () => {
  const requests = api();
  renderSupport(<InsightsPage />, {
    route: '/insights',
    api: requests,
    grants: reader,
  });
  const user = userEvent.setup();

  expect(await screen.findByText(report.open)).toBeTruthy();
  expect(
    screen.getByText(report.open).closest('[data-slot="card"]')!.textContent,
  ).toContain('9');
  // 90 minutes, 3000 minutes: an hour and a half, two days and a bit.
  expect(screen.getAllByText('1.5 hours').length).toBeGreaterThan(0);
  expect(screen.getAllByText('2.1 days').length).toBeGreaterThan(0);
  // Of the tickets with an SLA, three of four kept to it.
  expect(screen.getAllByText('75%').length).toBeGreaterThan(0);
  expect(screen.getByText(report.volume)).toBeTruthy();
  expect(screen.getByText(report.times)).toBeTruthy();
  expect(screen.getByText(report.hours)).toBeTruthy();
  // Asked over the last 30 days by day, in the reader's time zone.
  const asked = requests.mock.calls.find(
    ([call]) => call.path === 'supportReport',
  )![0];
  expect(asked.query).toMatchObject({ days: '30', granularity: 'day' });
  expect(typeof asked.query?.timeZone).toBe('string');

  // By company, the one with none named so.
  const table = screen.getByText('Harbour Freight').closest('table')!;
  expect(within(table).getByText('Harbour Freight')).toBeTruthy();
  expect(within(table).getByText(report.none.company)).toBeTruthy();
  await user.click(
    screen.getByRole('button', { name: report.dimensions.source }),
  );
  expect(
    screen
      .getAllByText(enUS.tickets.source.email)
      .some((one) => one.closest('td')),
  ).toBeTruthy();

  expect(
    screen.getByRole('link', { name: /Export fails/u }).getAttribute('href'),
  ).toContain('/tickets/everything/t-7');

  // Another period asks again.
  await user.click(screen.getByRole('button', { name: report.ranges[7] }));
  expect(
    requests.mock.calls.some(
      ([call]) => call.path === 'supportReport' && call.query?.days === '7',
    ),
  ).toBe(true);
});

it('has the weekly themes as a tab of their own', async () => {
  const requests = api();
  renderSupport(<InsightsPage />, {
    route: '/insights?tab=themes',
    api: requests,
    grants: reader,
  });
  expect(await screen.findByText(enUS.agentInsights.emptyTitle)).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: copy.themes })
      .getAttribute('aria-current'),
  ).toBe('page');
  expect(
    requests.mock.calls.some(([call]) => call.path === 'supportReport'),
  ).toBe(false);
});

it('ranks the problems the tickets report, as linked tasks and same-problem groups, in a tab of their own', async () => {
  const requests = api();
  renderSupport(<InsightsPage />, {
    route: '/insights?tab=issues',
    api: requests,
    grants: reader,
  });
  const task = await screen.findByRole('link', {
    name: 'Fix scheduled tasks running twice',
  });
  expect(task.getAttribute('href')).toContain('/tasks/all/task-1');
  expect(
    screen.getByRole('link', { name: /nocobase#123/u }).getAttribute('href'),
  ).toBe('https://example.test/123');
  // A group has no page of its own: its name, and its tickets to open.
  expect(screen.getByText('Garbled column names in exports')).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: /CSV headers garbled/u })
      .getAttribute('href'),
  ).toContain('/tickets/everything/t-61');
  const order = screen
    .getAllByRole('listitem')
    .map((one) => one.textContent ?? '');
  expect(order.findIndex((one) => one.includes('running twice'))).toBeLessThan(
    order.findIndex((one) => one.includes('Garbled')),
  );
  expect(
    requests.mock.calls.some(
      ([call]) => call.path === 'supportTopIssues' && call.query?.days === '30',
    ),
  ).toBe(true);
});
