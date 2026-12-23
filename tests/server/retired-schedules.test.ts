import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { createJobExecutorService } from '@nocobase/jobs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  removeRetiredSchedules,
  retiredSchedules,
} from '../../server/providers/retired-schedules.js';

const APP = 'support';
const SCHEDULER = '@nocobase/app-plugin-scheduler';
const AGENTS = 'app.support-agents';

let storagePath: string;
beforeEach(async () => {
  storagePath = await mkdtemp(path.join(tmpdir(), 'retired-schedules-'));
});
afterEach(() => rm(storagePath, { recursive: true, force: true }));

const open = () => createJobExecutorService({}, { appName: APP, storagePath });
const rule = (name: string) => ({
  name,
  options: { every: 3_600_000 },
  payload: {},
  execute: () => Promise.resolve(),
});

it('names the jobs a deployment upgraded from scheduler 1.x still fires', () => {
  // As the deployed application's log reported them.
  expect(
    retiredSchedules(APP).map(({ jobName }) => jobName.slice(0, 10)),
  ).toEqual(['45338fe955', '25ce3e56eb', '3bb3437c08', 'review']);
});

it('removes the stored rules left behind, keeps the current ones, and stays that way after a restart', async () => {
  const before = open();
  for (const { scope, jobName } of retiredSchedules(APP))
    await before.getScheduleExecutor(scope).addJob(rule(jobName));
  for (const scope of [SCHEDULER, AGENTS])
    await before.getScheduleExecutor(scope).setup();
  await before.shutdown();

  const warn = vi.fn();
  const upgraded = open();
  await upgraded
    .getScheduleExecutor(SCHEDULER)
    .addJob(rule('support.reminders'));
  await upgraded.getScheduleExecutor(AGENTS).addJob(rule('drain'));
  for (const scope of [SCHEDULER, AGENTS])
    await upgraded.getScheduleExecutor(scope).setup();
  expect(await upgraded.getScheduleExecutor(SCHEDULER).countJob()).toBe(4);
  expect(await removeRetiredSchedules(upgraded, APP, warn)).toBe(4);
  expect(await removeRetiredSchedules(upgraded, APP, warn)).toBe(0);
  await upgraded.shutdown();

  const restarted = open();
  const names = async (scope: string) => {
    const executor = restarted.getScheduleExecutor(scope);
    await executor.setup({ consume: false });
    return (await executor.listJob(0, -1)).map(({ jobName }) => jobName);
  };
  expect(await names(SCHEDULER)).toEqual(['support.reminders']);
  expect(await names(AGENTS)).toEqual(['drain']);
  await restarted.shutdown();
  expect(warn).not.toHaveBeenCalled();
});

it('creates nothing for a scope that is not in use, and never fails the start', async () => {
  const jobs = open();
  const warn = vi.fn();
  expect(await removeRetiredSchedules(jobs, APP, warn)).toBe(0);
  expect(warn).not.toHaveBeenCalled();
  // Not set up yet, so its rules cannot be read.
  jobs.getScheduleExecutor(AGENTS);
  expect(await removeRetiredSchedules(jobs, APP, warn)).toBe(0);
  expect(warn).toHaveBeenCalledOnce();
  await jobs.shutdown();
});
