import { expect, test } from 'vitest';

import {
  buildReport,
  median,
  type ReportTicket,
} from '../../server/support/report.js';

const at = (iso: string) => new Date(iso);

const ticket = (overrides: Partial<ReportTicket>): ReportTicket => ({
  id: 't',
  number: 1,
  title: 'Export fails',
  status: 'open',
  priority: 'normal',
  source: 'email',
  companyId: 'c1',
  serviceId: 's1',
  ownerId: 'u1',
  createdAt: at('2026-11-24T02:00:00Z'),
  firstRespondedAt: null,
  completedAt: null,
  slaPolicy: false,
  slaBreached: false,
  slaDueAt: null,
  pausedMinutes: 0,
  tagIds: [],
  ...overrides,
});

test('a median is the middle value, or the mean of the two middle ones, and none of nothing', () => {
  expect(median([])).toBeNull();
  expect(median([30, 10, 20])).toBe(20);
  expect(median([10, 20, 30, 40])).toBe(25);
});

test('the report counts tickets by the day they came in where the reader is, and how fast they were answered and finished', () => {
  const now = at('2026-11-25T08:00:00Z');
  const report = buildReport({
    now,
    days: 7,
    granularity: 'day',
    timeZone: 'Asia/Shanghai',
    tickets: [
      // 23:30 UTC on the 24th is the 25th in Shanghai.
      ticket({
        id: 'a',
        createdAt: at('2026-11-24T23:30:00Z'),
        firstRespondedAt: at('2026-11-25T00:00:00Z'),
        slaPolicy: true,
      }),
      ticket({
        id: 'b',
        status: 'done',
        companyId: null,
        tagIds: ['bug', 'export'],
        createdAt: at('2026-11-24T02:00:00Z'),
        firstRespondedAt: at('2026-11-24T03:30:00Z'),
        completedAt: at('2026-11-24T06:00:00Z'),
        slaPolicy: true,
        slaBreached: true,
      }),
      // Came in before the period: not counted as new, but open now and past its SLA.
      ticket({
        id: 'c',
        number: 7,
        createdAt: at('2026-11-01T02:00:00Z'),
        slaPolicy: true,
        slaBreached: true,
        slaDueAt: at('2026-11-02T02:00:00Z'),
      }),
    ],
  });
  expect(report.from).toBe('2026-11-19');
  expect(report.to).toBe('2026-11-25');
  expect(report.series.map((bucket) => bucket.start)).toEqual([
    '2026-11-19',
    '2026-11-20',
    '2026-11-21',
    '2026-11-22',
    '2026-11-23',
    '2026-11-24',
    '2026-11-25',
  ]);
  expect(report.series.at(-1)).toMatchObject({
    created: 1,
    done: 0,
    firstResponse: 30,
  });
  expect(report.series.at(-2)).toMatchObject({
    created: 1,
    done: 1,
    resolution: 240,
  });
  expect(report.open).toBe(2);
  expect(report.done).toBe(1);
  expect(report.overall).toEqual({
    tickets: 2,
    firstResponse: 60,
    resolution: 240,
    slaMet: 1,
    slaBreached: 1,
  });
  // Wednesday 07:30 in Shanghai, and Tuesday 10:00.
  expect(report.hours[2][7]).toBe(1);
  expect(report.hours[1][10]).toBe(1);
  // A ticket is counted under each of its tags; one with no company under the empty key.
  expect(report.breakdowns.tag.map((row) => row.key)).toEqual([
    'bug',
    'export',
  ]);
  expect(
    report.breakdowns.company.map((row) => [row.key, row.tickets]),
  ).toEqual([
    ['', 1],
    ['c1', 1],
  ]);
  expect(report.breached).toEqual([
    {
      id: 'c',
      number: 7,
      title: 'Export fails',
      dueAt: '2026-11-02T02:00:00.000Z',
    },
  ]);
});

test('by week, the buckets start on Mondays and hold the days of the period in them', () => {
  const report = buildReport({
    now: at('2026-11-25T08:00:00Z'),
    days: 30,
    granularity: 'week',
    timeZone: 'UTC',
    tickets: [ticket({ createdAt: at('2026-11-24T02:00:00Z') })],
  });
  expect(report.series[0].start).toBe('2026-10-26');
  expect(report.series.at(-1)).toMatchObject({
    start: '2026-11-23',
    created: 1,
  });
  for (const bucket of report.series)
    expect(new Date(`${bucket.start}T00:00:00Z`).getUTCDay()).toBe(1);
});

test('a resolution leaves out the time spent paused, and a reopen is counted on the day it happened', () => {
  const report = buildReport({
    now: at('2026-11-25T08:00:00Z'),
    days: 7,
    granularity: 'day',
    timeZone: 'UTC',
    tickets: [
      // Six hours from coming in to finished, two of them waiting on the customer.
      ticket({
        status: 'done',
        createdAt: at('2026-11-24T02:00:00Z'),
        completedAt: at('2026-11-24T08:00:00Z'),
        pausedMinutes: 120,
        serviceId: 'enterprise',
      }),
    ],
    reopens: [at('2026-11-25T03:00:00Z'), at('2026-11-01T03:00:00Z')],
  });
  expect(report.overall.resolution).toBe(240);
  // The one before the period is left out.
  expect(report.reopened).toBe(1);
  expect(report.series.at(-1)?.reopened).toBe(1);
  expect(report.breakdowns.service.map((row) => row.key)).toEqual([
    'enterprise',
  ]);
});
