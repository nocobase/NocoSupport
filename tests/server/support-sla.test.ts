import { describe, expect, it } from 'vitest';

import {
  addBusinessMinutes,
  businessMinutesBetween,
  slaOnComplete,
  slaOnCustomerMessage,
  slaOnPause,
  slaOnReply,
  slaOnResume,
  slaPolicyOf,
  serviceWarnBefore,
  slaSchedule,
  slaView,
  storedSlaStatus,
  type BusinessHours,
  type SlaPolicy,
  type SlaRecord,
} from '../../server/support/sla.js';

const always: BusinessHours = {
  hoursMode: 'always',
  workDays: null,
  dayStart: null,
  dayEnd: null,
  timezone: null,
};
const shanghaiWeekdays: BusinessHours = {
  hoursMode: 'custom',
  workDays: [1, 2, 3, 4, 5],
  dayStart: '09:00',
  dayEnd: '18:00',
  timezone: 'Asia/Shanghai',
};
const newYorkWeekdays: BusinessHours = {
  hoursMode: 'custom',
  workDays: [1, 2, 3, 4, 5],
  dayStart: '09:00',
  dayEnd: '17:00',
  timezone: 'America/New_York',
};

const at = (value: string) => new Date(value);

describe('business time', () => {
  it('counts every minute around the clock', () => {
    expect(
      addBusinessMinutes(at('2026-10-30T09:00:00Z'), 90, always).toISOString(),
    ).toBe('2026-10-30T10:30:00.000Z');
    expect(
      businessMinutesBetween(
        at('2026-10-30T09:00:00Z'),
        at('2026-10-31T09:00:00Z'),
        always,
      ),
    ).toBe(1440);
  });

  it('skips the evening and the weekend in the service time zone', () => {
    // Friday 17:00 in Shanghai, two working hours: one on Friday, one on Monday morning.
    expect(
      addBusinessMinutes(
        at('2026-10-30T09:00:00Z'),
        120,
        shanghaiWeekdays,
      ).toISOString(),
    ).toBe('2026-11-02T02:00:00.000Z');
    expect(
      businessMinutesBetween(
        at('2026-10-30T09:00:00Z'),
        at('2026-11-02T02:00:00Z'),
        shanghaiWeekdays,
      ),
    ).toBe(120);
    // Starting outside working hours begins at the next working day's start.
    expect(
      addBusinessMinutes(
        at('2026-10-31T03:00:00Z'),
        30,
        shanghaiWeekdays,
      ).toISOString(),
    ).toBe('2026-11-02T01:30:00.000Z');
  });

  it('follows a daylight saving change across the weekend', () => {
    // Friday 16:00 EDT; New York falls back on Sunday 1 November, so Monday 10:00 is EST (UTC−5).
    expect(
      addBusinessMinutes(
        at('2026-10-30T20:00:00Z'),
        120,
        newYorkWeekdays,
      ).toISOString(),
    ).toBe('2026-11-02T15:00:00.000Z');
    expect(
      businessMinutesBetween(
        at('2026-10-30T20:00:00Z'),
        at('2026-11-02T15:00:00Z'),
        newYorkWeekdays,
      ),
    ).toBe(120);
  });

  it('measures a working window that contains the change itself', () => {
    const night: BusinessHours = {
      hoursMode: 'custom',
      workDays: [1, 2, 3, 4, 5, 6, 7],
      dayStart: '00:00',
      dayEnd: '06:00',
      timezone: 'America/New_York',
    };
    // 00:00 EDT to 06:00 EST on the day clocks go back: seven hours.
    expect(
      businessMinutesBetween(
        at('2026-11-01T04:00:00Z'),
        at('2026-11-01T11:00:00Z'),
        night,
      ),
    ).toBe(420);
    expect(
      addBusinessMinutes(at('2026-11-01T04:00:00Z'), 420, night).toISOString(),
    ).toBe('2026-11-01T11:00:00.000Z');
  });

  it('treats an incomplete schedule as around the clock', () => {
    expect(
      addBusinessMinutes(at('2026-10-30T09:00:00Z'), 60, {
        ...shanghaiWeekdays,
        workDays: [],
      }).toISOString(),
    ).toBe('2026-10-30T10:00:00.000Z');
  });
});

const policy: SlaPolicy = {
  ...always,
  warnPercent: 20,
  firstResponse: 60,
  nextResponse: 120,
  resolution: 600,
};

const fresh = (createdAt: string): SlaRecord => ({
  status: 'pending',
  createdAt: at(createdAt),
  firstRespondedAt: null,
  nextResponseStartedAt: null,
  pausedMinutes: 0,
  pausedAt: null,
  completedAt: null,
  slaBreached: false,
});

describe('ticket SLA', () => {
  it('snapshots the targets of the ticket priority', () => {
    const targets = {
      urgent: { firstResponse: 10, nextResponse: 20, resolution: 30 },
      high: { firstResponse: 1, nextResponse: 2, resolution: 3 },
      normal: { firstResponse: null, nextResponse: null, resolution: 5 },
      low: { firstResponse: 1, nextResponse: 1, resolution: 1 },
    };
    const warnBefore = {
      urgent: { firstResponse: 5, nextResponse: null, resolution: 15 },
      high: { firstResponse: null, nextResponse: null, resolution: null },
      normal: { firstResponse: null, nextResponse: null, resolution: null },
      low: { firstResponse: null, nextResponse: null, resolution: null },
    };
    expect(
      slaPolicyOf({ ...shanghaiWeekdays, warnBefore, targets }, 'urgent'),
    ).toEqual({
      ...shanghaiWeekdays,
      warnBefore: { firstResponse: 5, nextResponse: null, resolution: 15 },
      firstResponse: 10,
      nextResponse: 20,
      resolution: 30,
    });
    expect(
      slaPolicyOf({ ...always, warnBefore, targets }, 'normal'),
    ).toMatchObject({ firstResponse: null, resolution: 5 });
  });

  it('warns before each target by its own period, and not at all without one', () => {
    const own: SlaPolicy = {
      ...always,
      warnBefore: { firstResponse: 10, nextResponse: null, resolution: null },
      firstResponse: 60,
      nextResponse: 120,
      resolution: 600,
    };
    const record = fresh('2026-10-30T00:00:00Z');
    // The first response warns 10 minutes before its hour; the resolution never does.
    expect(slaSchedule(own, record).slaWarnAt?.toISOString()).toBe(
      '2026-10-30T00:50:00.000Z',
    );
    const before = slaView(own, record, at('2026-10-30T00:49:00Z'));
    expect(before.status).toBe('ok');
    const inside = slaView(own, record, at('2026-10-30T00:55:00Z'));
    expect(inside.timers.firstResponse.state).toBe('warning');
    expect(inside.status).toBe('warning');
    expect(inside.timers.resolution.state).toBe('ok');

    const silent: SlaPolicy = {
      ...own,
      warnBefore: { firstResponse: null, nextResponse: null, resolution: null },
    };
    expect(slaSchedule(silent, record).slaWarnAt).toBeNull();
    expect(slaView(silent, record, at('2026-10-30T00:59:00Z')).status).toBe(
      'ok',
    );
    // Past the due time it is breached, warned of or not.
    expect(slaView(silent, record, at('2026-10-30T01:01:00Z')).status).toBe(
      'breached',
    );
  });

  it('keeps a ticket created before warnings per target on its share, and derives a service saved before them', () => {
    // `policy` is such a ticket's: 20% of 60 minutes.
    expect(
      slaSchedule(
        policy,
        fresh('2026-10-30T00:00:00Z'),
      ).slaWarnAt?.toISOString(),
    ).toBe('2026-10-30T00:48:00.000Z');
    const targets = {
      urgent: { firstResponse: 30, nextResponse: null, resolution: 1440 },
      high: { firstResponse: null, nextResponse: null, resolution: null },
      normal: { firstResponse: null, nextResponse: null, resolution: null },
      low: { firstResponse: null, nextResponse: null, resolution: null },
    };
    expect(serviceWarnBefore(null, 20, targets).urgent).toEqual({
      firstResponse: 6,
      nextResponse: null,
      resolution: 288,
    });
    expect(serviceWarnBefore(targets, 20, targets)).toBe(targets);
  });

  it('dues from creation, the earliest open one first', () => {
    const schedule = slaSchedule(policy, fresh('2026-10-30T00:00:00Z'));
    expect(schedule.firstResponseDueAt?.toISOString()).toBe(
      '2026-10-30T01:00:00.000Z',
    );
    expect(schedule.resolutionDueAt?.toISOString()).toBe(
      '2026-10-30T10:00:00.000Z',
    );
    expect(schedule.slaDueAt?.toISOString()).toBe('2026-10-30T01:00:00.000Z');
    // 20% of 60 minutes is 12: the warning starts 48 minutes in.
    expect(schedule.slaWarnAt?.toISOString()).toBe('2026-10-30T00:48:00.000Z');
    expect(
      slaSchedule(null, fresh('2026-10-30T00:00:00Z')).slaDueAt,
    ).toBeNull();
  });

  it('meets or breaches responses and starts the next one on a customer message', () => {
    const record = fresh('2026-10-30T00:00:00Z');
    const late = slaOnReply(policy, record, at('2026-10-30T01:30:00Z'));
    expect(late.slaBreached).toBe(true);
    const replied = slaOnReply(policy, record, at('2026-10-30T00:30:00Z'));
    expect(replied.slaBreached).toBe(false);
    expect(replied.slaDueAt?.toISOString()).toBe('2026-10-30T10:00:00.000Z');

    const afterReply: SlaRecord = { ...record, ...replied };
    const message = slaOnCustomerMessage(
      policy,
      afterReply,
      at('2026-10-30T02:00:00Z'),
    )!;
    expect(message.nextResponseDueAt?.toISOString()).toBe(
      '2026-10-30T04:00:00.000Z',
    );
    expect(message.slaDueAt?.toISOString()).toBe('2026-10-30T04:00:00.000Z');
    // A message before any reply, or while one is pending, starts nothing.
    expect(
      slaOnCustomerMessage(policy, record, at('2026-10-30T02:00:00Z')),
    ).toBeNull();
    expect(
      slaOnCustomerMessage(
        policy,
        { ...afterReply, ...message },
        at('2026-10-30T02:10:00Z'),
      ),
    ).toBeNull();
    const answered = slaOnReply(
      policy,
      { ...afterReply, ...message },
      at('2026-10-30T03:00:00Z'),
    );
    expect(answered.nextResponseStartedAt).toBeNull();
    expect(answered.nextResponseDueAt).toBeNull();
  });

  it('excludes paused time from the resolution and keeps response timers running', () => {
    const record = {
      ...fresh('2026-10-30T00:00:00Z'),
      firstRespondedAt: at('2026-10-30T00:10:00Z'),
    };
    const paused = slaOnPause(policy, record, at('2026-10-30T01:00:00Z'));
    const pausedRecord: SlaRecord = { ...record, ...paused, status: 'paused' };
    expect(paused.slaDueAt).toBeNull();
    const view = slaView(policy, pausedRecord, at('2026-10-30T05:00:00Z'));
    expect(view.timers.resolution).toMatchObject({
      state: 'paused',
      remainingMinutes: 540,
    });
    const resumed = slaOnResume(
      policy,
      pausedRecord,
      at('2026-10-30T03:00:00Z'),
    );
    expect(resumed.pausedMinutes).toBe(120);
    expect(resumed.resolutionDueAt?.toISOString()).toBe(
      '2026-10-30T12:00:00.000Z',
    );
  });

  it('settles every timer on completion', () => {
    const record = fresh('2026-10-30T00:00:00Z');
    const done = slaOnComplete(policy, record, at('2026-10-30T02:00:00Z'));
    // No reply before the first response was due: breached.
    expect(done.slaBreached).toBe(true);
    expect(done.slaDueAt).toBeNull();
    const view = slaView(
      policy,
      { ...record, ...done, status: 'done' },
      at('2026-10-30T03:00:00Z'),
    );
    expect(view.status).toBe('breached');
    expect(view.timers.firstResponse.state).toBe('breached');
    expect(view.timers.resolution.state).toBe('met');
  });

  it('reports ok, warning and breached as time passes', () => {
    const record = fresh('2026-10-30T00:00:00Z');
    expect(slaView(policy, record, at('2026-10-30T00:10:00Z')).status).toBe(
      'ok',
    );
    const warning = slaView(policy, record, at('2026-10-30T00:50:00Z'));
    expect(warning.status).toBe('warning');
    expect(warning.timers.firstResponse).toMatchObject({
      state: 'warning',
      remainingMinutes: 10,
    });
    const breached = slaView(policy, record, at('2026-10-30T01:30:00Z'));
    expect(breached.timers.firstResponse).toMatchObject({
      state: 'breached',
      remainingMinutes: -30,
    });
    expect(breached.status).toBe('breached');
    expect(slaView(null, record, at('2026-10-30T01:30:00Z')).status).toBe(
      'none',
    );
  });

  it('derives a list status from the stored fields', () => {
    const now = at('2026-10-30T01:00:00Z');
    const stored = {
      done: false,
      slaBreached: false,
      slaDueAt: null,
      slaWarnAt: null,
      tracked: true,
    };
    expect(
      storedSlaStatus(
        {
          ...stored,
          slaDueAt: at('2026-10-30T02:00:00Z'),
          slaWarnAt: at('2026-10-30T00:30:00Z'),
        },
        now,
      ),
    ).toBe('warning');
    expect(
      storedSlaStatus({ ...stored, slaDueAt: at('2026-10-30T00:30:00Z') }, now),
    ).toBe('breached');
    // A reply given late is over: an open ticket stands by what it still owes.
    expect(storedSlaStatus({ ...stored, slaBreached: true }, now)).toBe('ok');
    expect(
      storedSlaStatus({ ...stored, done: true, slaBreached: true }, now),
    ).toBe('breached');
    expect(storedSlaStatus({ ...stored, tracked: false }, now)).toBe('none');
  });

  it('says how the next response rounds went, around the one running', () => {
    const record = fresh('2026-10-30T00:00:00Z');
    const replied: SlaRecord = {
      ...record,
      ...slaOnReply(policy, record, at('2026-10-30T00:30:00Z')),
    };
    const rounds = { total: 3, late: 1, lastAt: at('2026-10-30T01:00:00Z') };
    // None running: their outcome, without making an open ticket overdue.
    const between = slaView(
      policy,
      replied,
      at('2026-10-30T01:10:00Z'),
      rounds,
    );
    expect(between.timers.nextResponse).toMatchObject({
      state: 'breached',
      at: '2026-10-30T01:00:00.000Z',
      rounds: { total: 3, late: 1 },
    });
    expect(between.status).toBe('ok');
    expect(
      slaView(policy, replied, at('2026-10-30T01:10:00Z'), {
        ...rounds,
        late: 0,
      }).timers.nextResponse.state,
    ).toBe('met');
    // One running: it speaks for the timer, and says how the others went.
    const asked: SlaRecord = {
      ...replied,
      ...slaOnCustomerMessage(policy, replied, at('2026-10-30T01:10:00Z')),
    };
    const running = slaView(policy, asked, at('2026-10-30T01:20:00Z'), rounds);
    expect(running.timers.nextResponse).toMatchObject({
      state: 'ok',
      at: null,
      rounds: { total: 3, late: 1 },
    });
  });

  it('lets a late reply go once it is given, while its own timer still says so', () => {
    const record = fresh('2026-10-30T00:00:00Z');
    const replied: SlaRecord = {
      ...record,
      ...slaOnReply(policy, record, at('2026-10-30T01:30:00Z')),
    };
    const view = slaView(policy, replied, at('2026-10-30T01:40:00Z'));
    expect(view.timers.firstResponse).toMatchObject({
      state: 'breached',
      at: '2026-10-30T01:30:00.000Z',
    });
    expect(view.status).toBe('ok');
    // A timer overdue again is breached, whatever came before it.
    expect(slaView(policy, replied, at('2026-10-30T11:00:00Z')).status).toBe(
      'breached',
    );
    // Done, whether it kept to its targets is all that is left to say.
    const done: SlaRecord = {
      ...replied,
      ...slaOnComplete(policy, replied, at('2026-10-30T02:00:00Z')),
      status: 'done',
    };
    expect(slaView(policy, done, at('2026-10-30T03:00:00Z')).status).toBe(
      'breached',
    );
  });
});
