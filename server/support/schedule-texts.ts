import type { ScheduleDefinition } from '@nocobase/app-plugin-scheduler/server/tokens';
import { APP_NS } from '@nocobase/i18n';

/**
 * A scheduled task's title and description in the reader's language: keys of `server/locales` under `scheduler`, which
 * the Schedules page translates on each read.
 *
 * The Scheduler's deprecated `defineSchedule()` declares both as strings but hands them unchanged to the jobs service,
 * which takes a key; hence the cast. Moving these tasks to the jobs service's own `addJob()` would put them in another
 * scope, which makes new tasks of them: whether each was paused is lost and the old ones stay listed as removed.
 */
export function scheduleLabels(
  name: 'reminders' | 'fileCleanup' | 'knowledgeSync',
): Pick<ScheduleDefinition, 'title' | 'description'> {
  const label = (part: 'title' | 'description') =>
    ({ key: `scheduler.${name}.${part}`, ns: APP_NS }) as unknown as string;
  return { title: label('title'), description: label('description') };
}
