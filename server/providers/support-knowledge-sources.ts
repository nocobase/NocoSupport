import { knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import { schedulerServiceToken } from '@nocobase/app-plugin-scheduler/server/tokens';
import type { Application } from '@nocobase/app-server/application';
import { loggingToken } from '@nocobase/app-server/logging';
import { realtimeServiceToken } from '@nocobase/app-server/realtime';
import { databaseManagerToken } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import { isActiveUser } from '../routes/support/shared.js';
import {
  createFetcher,
  type Fetcher,
} from '../support/knowledge-sources/fetch.js';
import {
  ABANDONED_AFTER,
  cancelSource,
  claimSource,
  resumeAbandoned,
  runClaimed,
  syncDue,
  type SyncDeps,
} from '../support/knowledge-sources/sync.js';

export interface SupportKnowledgeSources {
  /** Starts a source's sync and answers at once; false when it is already running, or gone. */
  start(sourceId: string): Promise<boolean>;
  /** Stops a source's sync before its next page; false when none was running. */
  cancel(sourceId: string): Promise<boolean>;
  /** Syncs every source that is due, one after another. */
  syncDue(now?: Date): Promise<{ synced: number; failed: number }>;
}

export const supportKnowledgeSourcesToken: ServiceToken<SupportKnowledgeSources> =
  createServiceToken<SupportKnowledgeSources>('app/support-knowledge-sources');

/** Tests replace how pages are read, to serve their sites from this machine and without pauses. */
export const knowledgeSourcesRuntime: {
  fetcher: Fetcher | null;
  pauseMs: number | null;
} = { fetcher: null, pauseMs: null };

const SYNC_TARGET = 'app.support-knowledge-sync';
// The client's name for it (client/pages/support/live.ts): a source changed, or its sync moved on.
export const KNOWLEDGE_SOURCES_TOPIC = 'support:knowledge-sources';
export const SYNC_SCHEDULE = 'support.knowledgeSync';

/**
 * External documents in the help space (.agents/rules/knowledge-sources.md): the scheduled task "External document
 * sync" that every hour syncs each source whose daily or weekly turn came, and the sync an administrator starts.
 */
export default class SupportKnowledgeSourcesProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-knowledge-sources';
  /** Announces a source by id only; the page reads it again through its endpoint, which applies the reader's rights. */
  private announce: ((sourceId: string) => void) | null = null;
  private closeTopic: (() => void) | null = null;
  /** Looks for syncs a restart cut short, from start-up on. */
  private resumer: ReturnType<typeof setInterval> | null = null;
  private resuming = false;

  override register(): void {
    this.app.container.singleton(supportKnowledgeSourcesToken, () => ({
      start: async (sourceId) => {
        const deps = this.deps();
        const now = new Date();
        const source = await claimSource(deps, sourceId, now);
        if (!source) return false;
        void runClaimed(deps, source, now).catch((error: unknown) =>
          this.warn('An external document sync failed.', {
            sourceId,
            error: error instanceof Error ? error.message : String(error),
          }),
        );
        return true;
      },
      cancel: (sourceId) => cancelSource(this.deps(), sourceId),
      syncDue: (now) => syncDue(this.deps(), now),
    }));
  }

  override boot(): Promise<void> {
    this.bootTopic();
    this.bootResume();
    if (!this.app.container.has(schedulerServiceToken))
      return Promise.resolve();
    const scheduler = this.app.container.resolve(schedulerServiceToken);
    scheduler.registerTarget({
      type: SYNC_TARGET,
      title: 'External document sync',
      validate: (config) =>
        config !== null && typeof config === 'object' && !Array.isArray(config)
          ? { valid: true }
          : { valid: false, reason: 'config-must-be-an-object' },
      start: async () => {
        try {
          const result = await this.app.container
            .resolve(supportKnowledgeSourcesToken)
            .syncDue(new Date());
          return {
            state: 'completed',
            outcome: 'succeeded',
            result: { ...result },
          };
        } catch (error) {
          this.warn('The external document sync failed.', {
            error: error instanceof Error ? error.message : String(error),
          });
          return { state: 'failed', reason: 'knowledge-sync-failed' };
        }
      },
    });
    scheduler.defineSchedule({
      key: SYNC_SCHEDULE,
      title: 'External document sync',
      description:
        'Every hour: reads again each external document source whose daily or weekly turn came, and keeps its pages as help articles.',
      schedule: { cron: '41 * * * *', timezone: 'UTC' },
      target: { type: SYNC_TARGET, config: {} },
    });
    return Promise.resolve();
  }

  override shutdown(): Promise<void> {
    if (this.resumer) clearInterval(this.resumer);
    this.resumer = null;
    this.closeTopic?.();
    this.announce = null;
    return Promise.resolve();
  }

  /**
   * A sync a restart cut short is taken up again from the page it reached, once its heartbeat has stopped long enough
   * (`ABANDONED_AFTER`) that no other process can still be running it: looked for at start-up and every third of that.
   */
  private bootResume(): void {
    const look = () => {
      if (this.resuming) return;
      this.resuming = true;
      resumeAbandoned(this.deps(), new Date(), (sourceId, error) =>
        this.warn('A resumed external document sync failed.', {
          sourceId,
          error: error instanceof Error ? error.message : String(error),
        }),
      )
        .then((taken) => {
          if (taken.length)
            this.app.container
              .resolve(loggingToken)
              .getLogger('knowledge-sources')
              .info(
                { sources: taken },
                'Resumed external document syncs a restart cut short.',
              );
        })
        .catch((error: unknown) =>
          this.warn('Looking for external document syncs to resume failed.', {
            error: error instanceof Error ? error.message : String(error),
          }),
        )
        .finally(() => {
          this.resuming = false;
        });
    };
    this.resumer = setInterval(look, ABANDONED_AFTER / 3);
    this.resumer.unref?.();
    look();
  }

  private bootTopic(): void {
    if (!this.app.container.has(realtimeServiceToken)) return;
    const realtime = this.app.container.resolve(realtimeServiceToken);
    const database = this.app.container.resolve(databaseManagerToken);
    const topic = realtime.defineTopic<{ id: string }, 'public'>(
      KNOWLEDGE_SOURCES_TOPIC,
      {
        audience: 'public',
        authenticated: true,
        authorize: async ({ principal }) =>
          Boolean(principal) && isActiveUser(database, principal!.userId),
      },
    );
    this.announce = (sourceId) => {
      topic.publish({ id: sourceId }).catch((error: unknown) =>
        this.warn('Announcing an external document sync failed.', {
          sourceId,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
    };
    this.closeTopic = () => topic.close();
  }

  private deps(): SyncDeps {
    return {
      onChange: (sourceId) => this.announce?.(sourceId),
      database: this.app.container.resolve(databaseManagerToken),
      knowledge: () => this.app.container.resolve(knowledgeToken),
      fetcher: knowledgeSourcesRuntime.fetcher ?? createFetcher(),
      pauseMs: knowledgeSourcesRuntime.pauseMs ?? 1000,
    };
  }

  private warn(message: string, details: Record<string, unknown>): void {
    this.app.container
      .resolve(loggingToken)
      .getLogger('knowledge-sources')
      .warn(details, message);
  }
}
