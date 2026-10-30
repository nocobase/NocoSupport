import { schedulerServiceToken } from '@nocobase/app-plugin-scheduler/server/tokens';
import type { Application } from '@nocobase/app-server/application';
import { driveManagerToken } from '@nocobase/app-server/drive';
import { loggingToken } from '@nocobase/app-server/logging';
import { databaseManagerToken } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import {
  cleanupUnattached,
  FILES_DISK,
  filesRuntime,
  UNATTACHED_RETENTION_HOURS,
} from '../support/files.js';

export interface SupportFiles {
  /** Deletes the uploads nobody attached within the retention, as of `now`; answers how many. */
  cleanup(now?: Date): Promise<number>;
}

export const supportFilesToken: ServiceToken<SupportFiles> =
  createServiceToken<SupportFiles>('app/support-files');

const CLEANUP_TARGET = 'app.support-file-cleanup';
export const CLEANUP_SCHEDULE = 'support.fileCleanup';

/**
 * Attachments' runtime: the base path content URLs carry and the disk the files are on, for the support code; and
 * the scheduled task "Attachment cleanup" that deletes, every hour, the uploads nobody attached within
 * `UNATTACHED_RETENTION_HOURS`. Administrators see it and its runs in the Scheduler.
 */
export default class FilesProvider extends ServiceProvider<Application> {
  readonly name = 'app/files';

  override register(): void {
    this.app.container.singleton(supportFilesToken, () => ({
      cleanup: (now) =>
        cleanupUnattached(
          this.app.container.resolve(databaseManagerToken).connection(),
          now,
          (message, details) =>
            this.app.container
              .resolve(loggingToken)
              .getLogger('files')
              .warn(details, message),
        ),
    }));
  }

  override boot(): Promise<void> {
    filesRuntime.current = {
      basePath: this.app.publicBasePath,
      disk: () => this.app.container.resolve(driveManagerToken).use(FILES_DISK),
    };
    if (!this.app.container.has(schedulerServiceToken))
      return Promise.resolve();
    const scheduler = this.app.container.resolve(schedulerServiceToken);
    scheduler.registerTarget({
      type: CLEANUP_TARGET,
      title: 'Attachment cleanup',
      validate: (config) =>
        config !== null && typeof config === 'object' && !Array.isArray(config)
          ? { valid: true }
          : { valid: false, reason: 'config-must-be-an-object' },
      start: async () => {
        try {
          const deleted = await this.app.container
            .resolve(supportFilesToken)
            .cleanup(new Date());
          return {
            state: 'completed',
            outcome: 'succeeded',
            result: { deleted },
          };
        } catch {
          return { state: 'failed', reason: 'attachment-cleanup-failed' };
        }
      },
    });
    scheduler.defineSchedule({
      key: CLEANUP_SCHEDULE,
      title: 'Attachment cleanup',
      description: `Every hour: deletes the uploads nobody attached within ${UNATTACHED_RETENTION_HOURS} hours, their stored objects included.`,
      schedule: { cron: '17 * * * *', timezone: 'UTC' },
      target: { type: CLEANUP_TARGET, config: {} },
    });
    return Promise.resolve();
  }

  override shutdown(): Promise<void> {
    filesRuntime.current = null;
    return Promise.resolve();
  }
}
