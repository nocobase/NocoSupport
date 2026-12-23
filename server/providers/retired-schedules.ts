import { createHash } from 'node:crypto';

import type { Application } from '@nocobase/app-server/application';
import { managedJobExecutorServiceToken } from '@nocobase/app-server/jobs';
import { loggingToken } from '@nocobase/app-server/logging';
import type { ManagedJobExecutorService } from '@nocobase/jobs';
import { ServiceProvider } from '@nocobase/service-provider';

/** The schedules the scheduler plugin stored under a hash before 3.0; it now stores them under their own key. */
const RENAMED_SCHEDULES = [
  'support.reminders',
  'support.fileCleanup',
  'support.knowledgeSync',
] as const;

export interface RetiredSchedule {
  readonly scope: string;
  readonly jobName: string;
}

export function retiredSchedules(appName: string): readonly RetiredSchedule[] {
  return [
    ...RENAMED_SCHEDULES.map((key) => ({
      scope: '@nocobase/app-plugin-scheduler',
      // The name scheduler 1.x gave a schedule's job.
      jobName: createHash('sha256').update(`${appName}\0${key}`).digest('hex'),
    })),
    // The hourly review of sent replies, a capability since removed.
    { scope: 'app.support-agents', jobName: 'review' },
  ];
}

/** Removes the stored rules of retired schedules; answers how many there were. */
export async function removeRetiredSchedules(
  jobs: Pick<ManagedJobExecutorService, 'findScheduleExecutor'>,
  appName: string,
  warn: (details: Record<string, unknown>, message: string) => void,
): Promise<number> {
  let removed = 0;
  for (const { scope, jobName } of retiredSchedules(appName)) {
    try {
      const executor = jobs.findScheduleExecutor(scope);
      if (!executor || !(await executor.getJob(jobName))) continue;
      await executor.removeJob(jobName);
      removed += 1;
    } catch (error) {
      warn(
        {
          scope,
          jobName,
          error: error instanceof Error ? error.message : String(error),
        },
        'A retired schedule could not be removed.',
      );
    }
  }
  return removed;
}

/**
 * A stored rule outlives the code that ran it: the jobs service keeps firing it and logs an error each time, as no
 * handler is registered. The scheduler plugin prunes only the schedules it has a definition of, which these have not.
 */
export default class RetiredSchedulesProvider extends ServiceProvider<Application> {
  readonly name = 'app/retired-schedules';

  // Once every provider has started, so the executors are set up.
  override async ready(): Promise<void> {
    const { container, appName } = this.app;
    const logger = container
      .resolve(loggingToken)
      .getLogger('retired-schedules');
    const removed = await removeRetiredSchedules(
      container.resolve(managedJobExecutorServiceToken),
      appName,
      (details, message) => logger.warn(details, message),
    );
    if (removed) logger.info({ removed }, 'Retired schedules were removed.');
  }
}
