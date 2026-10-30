import { createLifecycleTestKit } from '@nocobase/lifecycle/testing';
import { describe, expect, it } from 'vitest';

import {
  taskLifecycle,
  type TaskActivity,
  type TaskLifecycleServices,
} from '../../server/lifecycles/tasks.js';

function setup(linked: readonly string[] = ['ticket-1', 'ticket-2']) {
  const taskLog: TaskActivity[] = [];
  const ticketLog: (TaskActivity & { ticketId: string })[] = [];
  const completed: [string, string | null][] = [];
  const services: TaskLifecycleServices = {
    timeline: {
      task: async (_id, entry) => {
        taskLog.push(entry);
      },
      linkedTickets: async () => linked,
      ticket: async (ticketId, entry) => {
        ticketLog.push({ ...entry, ticketId });
      },
    },
    tickets: {
      taskCompleted: async ({ taskId, actorId }) => {
        completed.push([taskId, actorId]);
      },
    },
  };
  const kit = createLifecycleTestKit(taskLifecycle, {
    services,
    now: '2026-10-30T00:00:00.000Z',
  });
  const task = kit.create({ title: 'Call the customer back' });
  return { kit, task, taskLog, ticketLog, completed };
}

describe('the tasks lifecycle', () => {
  it('completes and reopens, telling every linked ticket', async () => {
    const { kit, task, taskLog, ticketLog, completed } = setup();
    const done = await kit.fire(task, 'complete', {}, { actor: 'lin' });
    expect(done.status).toBe('done');
    // Completing (and only completing) hands the tickets workflow its `taskReturn` preset.
    expect(completed).toEqual([[String(task.id), 'lin']]);
    expect(new Date(String(done.completedAt))).toEqual(
      new Date('2026-10-30T00:00:00.000Z'),
    );
    expect(taskLog).toEqual([
      expect.objectContaining({
        action: 'statusChanged',
        changes: [{ field: 'status', from: 'todo', to: 'done' }],
      }),
    ]);
    expect(ticketLog.map((entry) => entry.ticketId)).toEqual([
      'ticket-1',
      'ticket-2',
    ]);
    expect(ticketLog[0]).toMatchObject({
      action: 'taskStatusChanged',
      changes: [
        { field: 'taskId', from: String(task.id), to: String(task.id) },
        {
          field: 'taskTitle',
          from: 'Call the customer back',
          to: 'Call the customer back',
        },
        { field: 'status', from: 'todo', to: 'done' },
      ],
    });
    const reopened = await kit.fire(task, 'reopen', {}, { actor: 'lin' });
    expect(reopened).toMatchObject({ status: 'todo', completedAt: null });
  });

  it('cancels and restores, and offers only what the state allows', async () => {
    const { kit, task } = setup([]);
    expect(
      (await kit.available(task, 'lin')).map((t) => t.name).sort(),
    ).toEqual(['cancel', 'complete']);
    await kit.fire(task, 'cancel', {}, { actor: 'lin' });
    expect((await kit.available(task, 'lin')).map((t) => t.name)).toEqual([
      'restore',
    ]);
    await expect(
      kit.fire(task, 'complete', {}, { actor: 'lin' }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    await kit.fire(task, 'restore', {}, { actor: 'lin' });
    expect(await kit.history(task)).toEqual(['cancel', 'restore']);
  });
});
