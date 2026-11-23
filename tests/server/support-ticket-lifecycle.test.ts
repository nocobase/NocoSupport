import { createLifecycleTestKit } from '@nocobase/lifecycle/testing';
import { describe, expect, it } from 'vitest';

import {
  ticketLifecycle,
  type SubstatusRef,
  type TicketActivity,
  type TicketLifecycleServices,
} from '../../server/lifecycles/tickets.js';
import type { TicketState } from '../../server/support/values.js';

const substatuses: SubstatusRef[] = [
  ['new', 'open', true],
  ['inProgress', 'open', false],
  ['waitingCustomer', 'paused', true],
  ['scheduled', 'paused', false],
  ['resolved', 'done', true],
  ['closed', 'done', false],
].map(([key, status, isDefault]) => ({
  id: `substatus-${String(key)}`,
  key: String(key),
  status: status as TicketState,
  isDefault: Boolean(isDefault),
  enabled: true,
}));
substatuses.push({
  id: 'substatus-off',
  key: 'off',
  status: 'open',
  isDefault: false,
  enabled: false,
});

function services(): TicketLifecycleServices & { log: TicketActivity[] } {
  const log: TicketActivity[] = [];
  return {
    log,
    substatuses: {
      find: async (id) => substatuses.find((s) => s.id === id),
      defaultOf: async (status) =>
        substatuses.find((s) => s.status === status && s.isDefault),
      byKey: async (status, key) =>
        substatuses.find(
          (s) => s.status === status && s.key === key && s.enabled,
        ),
    },
    timeline: {
      activity: async (entry) => {
        log.push(entry);
      },
    },
    nextResponses: { ended: async () => undefined },
  };
}

const policy = {
  hoursMode: 'always',
  workDays: null,
  dayStart: null,
  dayEnd: null,
  timezone: null,
  warnPercent: 20,
  firstResponse: 60,
  nextResponse: 120,
  resolution: 600,
};

async function setup() {
  const fake = services();
  const kit = createLifecycleTestKit(ticketLifecycle, {
    services: fake,
    now: '2026-10-30T00:00:00.000Z',
  });
  // Through the runtime, as the application creates one: a ticket keeps the parameters it was created with.
  const ticket = await kit.start({
    substatusId: 'substatus-new',
    slaPolicy: policy,
    createdAt: '2026-10-30T00:00:00.000Z',
    pausedMinutes: 0,
    slaBreached: false,
  });
  return { kit, ticket, log: fake.log };
}

const lisa = { actor: 'lisa' };

describe('the tickets lifecycle', () => {
  it('pauses with the default sub-status and records the change', async () => {
    const { kit, ticket, log } = await setup();
    const paused = await kit.fire(ticket, 'pause', {}, lisa);
    expect(paused).toMatchObject({
      status: 'paused',
      substatusId: 'substatus-waitingCustomer',
      pausedUntil: null,
    });
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({
      action: 'statusChanged',
      changes: [
        { field: 'status', from: 'open', to: 'paused' },
        {
          field: 'substatusId',
          from: 'substatus-new',
          to: 'substatus-waitingCustomer',
        },
      ],
    });
  });

  it('requires a future time for a scheduled pause and refuses a disabled sub-status', async () => {
    const { kit, ticket } = await setup();
    await expect(
      kit.fire(ticket, 'pause', { substatusId: 'substatus-scheduled' }, lisa),
    ).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      problems: [{ field: 'pausedUntil' }],
    });
    await expect(
      kit.fire(
        ticket,
        'pause',
        {
          substatusId: 'substatus-scheduled',
          pausedUntil: '2026-10-29T00:00:00.000Z',
        },
        lisa,
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(
      kit.fire(
        ticket,
        'changeOpenSubstatus',
        { substatusId: 'substatus-off' },
        lisa,
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      problems: [{ field: 'substatusId' }],
    });
    await expect(
      kit.fire(
        ticket,
        'changeOpenSubstatus',
        { substatusId: 'substatus-resolved' },
        lisa,
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('wakes a scheduled ticket only once its time has come, as the system', async () => {
    const { kit, ticket } = await setup();
    await kit.fire(
      ticket,
      'pause',
      {
        substatusId: 'substatus-scheduled',
        pausedUntil: '2026-10-30T02:00:00.000Z',
      },
      lisa,
    );
    expect(
      (await kit.available(ticket, 'lisa')).map((t) => t.name).sort(),
    ).toEqual(['changePausedSubstatus', 'complete', 'resume']);
    await expect(
      kit.fire(ticket, 'wake', {}, { actor: { id: 'system', system: true } }),
    ).rejects.toMatchObject({ code: 'GUARD_REJECTED' });
    kit.advance({ hours: 3 });
    const woken = await kit.fire(
      ticket,
      'wake',
      {},
      { actor: { id: 'system', system: true } },
    );
    expect(woken).toMatchObject({
      status: 'open',
      substatusId: 'substatus-new',
      pausedUntil: null,
      pausedAt: null,
      pausedMinutes: 180,
    });
    // The resolution due time moves out by the three paused hours.
    expect(new Date(String(woken.resolutionDueAt))).toEqual(
      new Date('2026-10-30T13:00:00.000Z'),
    );
  });

  it('completes, and a person reopens at any time', async () => {
    const { kit, ticket } = await setup();
    await kit.fire(
      ticket,
      'complete',
      { substatusId: 'substatus-closed' },
      lisa,
    );
    expect(kit.get(ticket)).toMatchObject({
      status: 'done',
      substatusId: 'substatus-closed',
    });
    expect(new Date(String(kit.get(ticket).completedAt))).toEqual(
      new Date('2026-10-30T00:00:00.000Z'),
    );
    // The period limits a customer's reply, in the portal's route; a person may still reopen it.
    kit.advance({ days: 8 });
    expect((await kit.can(ticket, 'reopen', 'lisa')).allowed).toBe(true);

    const reopened = await kit.fire(ticket, 'reopen', {}, lisa);
    expect(reopened).toMatchObject({
      status: 'open',
      substatusId: 'substatus-new',
      completedAt: null,
      pausedMinutes: 8 * 1440,
    });
  });

  it('moves a done ticket straight to waiting, its time done left out', async () => {
    const { kit, ticket } = await setup();
    await kit.fire(ticket, 'complete', {}, lisa);
    kit.advance({ days: 30 });
    await kit.fire(ticket, 'pause', {}, lisa);
    const paused = kit.get(ticket);
    expect(paused).toMatchObject({
      status: 'paused',
      substatusId: 'substatus-waitingCustomer',
      completedAt: null,
    });
    expect(paused.pausedAt).not.toBeNull();
    expect(paused.pausedMinutes).toBe(30 * 1440);
  });

  it('says why a ticket was postponed on its timeline, not on the ticket', async () => {
    const { kit, ticket, log } = await setup();
    await kit.fire(
      ticket,
      'pause',
      {
        substatusId: 'substatus-scheduled',
        pausedUntil: '2026-11-02T00:00:00.000Z',
        pausedReason: ' 客户下周才上线 ',
      },
      lisa,
    );
    expect(log.at(-1)?.changes).toContainEqual({
      field: 'pausedReason',
      from: null,
      to: '客户下周才上线',
    });
    await expect(
      kit.fire(
        ticket,
        'changePausedSubstatus',
        {
          substatusId: 'substatus-scheduled',
          pausedUntil: '2026-11-03T00:00:00.000Z',
          pausedReason: 'x'.repeat(501),
        },
        lisa,
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('refuses system-only transitions to people and keeps a history', async () => {
    const { kit, ticket } = await setup();
    await kit.fire(ticket, 'pause', {}, lisa);
    await expect(
      kit.runtime.fire('tickets', ticket.id, 'customerReplied', {
        actor: { id: 'lisa' },
        manual: true,
      }),
    ).rejects.toMatchObject({ code: 'NOT_MANUAL' });
    await kit.fire(
      ticket,
      'customerReplied',
      {},
      {
        actor: { id: 'system', system: true },
      },
    );
    await kit.fire(
      ticket,
      'changeOpenSubstatus',
      {
        substatusId: 'substatus-inProgress',
      },
      lisa,
    );
    expect(await kit.history(ticket)).toEqual([
      '$create',
      'pause',
      'customerReplied',
      'changeOpenSubstatus',
    ]);
  });
});
