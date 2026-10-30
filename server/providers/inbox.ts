import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import { schedulerServiceToken } from '@nocobase/app-plugin-scheduler/server/tokens';
import type { Application } from '@nocobase/app-server/application';
import { i18nToken } from '@nocobase/app-server/i18n';
import { loggingToken } from '@nocobase/app-server/logging';
import { realtimeServiceToken } from '@nocobase/app-server/realtime';
import { databaseManagerToken } from '@nocobase/db';
import type { Translator } from '@nocobase/i18n';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import {
  INBOX_TOPIC,
  InboxDispatcher,
  inboxRuntime,
  type DispatchResult,
  type NoticeType,
} from '../support/inbox.js';
import { sweepReminders, type SweepResult } from '../support/inbox-senders.js';

/** The inbox's server side, for the scheduled task and for tests: send what is pending, and find what is due. */
export interface SupportInbox {
  /** Sends the facts recorded so far; with `retry`, also those whose send failed before. */
  flush(retry?: boolean): Promise<DispatchResult>;
  /** Records the reminders due at `now`, then sends everything pending, retrying failed sends. */
  remind(now?: Date): Promise<SweepResult & DispatchResult>;
}

export const supportInboxToken: ServiceToken<SupportInbox> =
  createServiceToken<SupportInbox>('app/support-inbox');

/** The application's namespace for its own server locale files (`server/locales`): its package name. */
const APP_NAMESPACE = 'nocosupport';
const REMINDERS_TARGET = 'app.support-reminders';
export const REMINDERS_SCHEDULE = 'support.reminders';

/**
 * Sends the support feature's inbox notifications. Facts are recorded by the business code in its own transactions
 * (`server/support/inbox.ts`); this provider fills the runtime they dispatch through after commit, and registers the
 * scheduled task "Support reminders" that finds SLA warnings and breaches, tasks due soon and expiring services every
 * five minutes, and retries sends that failed. Administrators see the task and its runs in the Scheduler.
 */
export default class InboxProvider extends ServiceProvider<Application> {
  readonly name = 'app/inbox';
  private dispatcher: InboxDispatcher | undefined;
  private closeTopic: (() => void) | undefined;

  override register(): void {
    this.app.container.singleton(supportInboxToken, () => ({
      flush: (retry) => this.inbox().flush(retry),
      remind: async (now) => {
        const found = await sweepReminders(this.connection(), now);
        const sent = await this.inbox().flush(true);
        return { ...found, ...sent };
      },
    }));
  }

  override boot(): Promise<void> {
    const logger = this.app.container.resolve(loggingToken).getLogger('inbox');
    const warn = (message: string, details: Record<string, unknown>) =>
      logger.warn(details, message);
    const topic = this.app.container.has(realtimeServiceToken)
      ? this.app.container
          .resolve(realtimeServiceToken)
          .defineTopic<{ reason: string }, 'user'>(INBOX_TOPIC, {
            audience: 'user',
          })
      : undefined;
    this.closeTopic = topic ? () => topic.close() : undefined;
    let translate: Translator | undefined;
    const t = (key: string, params: Record<string, unknown>) => {
      if (!this.app.container.has(i18nToken)) return key;
      const i18n = this.app.container.resolve(i18nToken);
      translate ??= i18n.getFixedT(APP_NAMESPACE, i18n.getDefaultLocale());
      return translate(key, params);
    };
    inboxRuntime.current = {
      render: (type: NoticeType, params) => {
        // A parameter written `@a.b` is itself a key under `inbox`, such as a timer's or an item's name.
        const values = Object.fromEntries(
          Object.entries(params).map(([name, value]) => [
            name,
            typeof value === 'string' && value.startsWith('@')
              ? t(`inbox.${value.slice(1)}`, {})
              : String(value),
          ]),
        );
        if (!values.actor) values.actor = t('inbox.someone', {});
        const options = { ...values, interpolation: { escapeValue: false } };
        return {
          title: t(`inbox.${type}.title`, options),
          body: t(`inbox.${type}.body`, options),
        };
      },
      kick: () => {
        this.inbox()
          .flush()
          .catch((error: unknown) =>
            warn('Dispatching inbox notifications failed.', {
              error: error instanceof Error ? error.message : String(error),
            }),
          );
      },
      refresh: (userIds) => {
        if (!topic) return;
        for (const userId of userIds)
          topic
            .publishFor(userId, { reason: 'decisions' })
            .catch(() => undefined);
      },
      warn,
    };

    if (!this.app.container.has(schedulerServiceToken))
      return Promise.resolve();
    const scheduler = this.app.container.resolve(schedulerServiceToken);
    scheduler.registerTarget({
      type: REMINDERS_TARGET,
      title: 'Support reminders',
      validate: (config) =>
        config !== null && typeof config === 'object' && !Array.isArray(config)
          ? { valid: true }
          : { valid: false, reason: 'config-must-be-an-object' },
      start: async () => {
        try {
          const result = await this.app.container
            .resolve(supportInboxToken)
            .remind(new Date());
          return {
            state: 'completed',
            outcome: 'succeeded',
            result: { ...result },
          };
        } catch (error) {
          warn('The support reminders failed.', {
            error: error instanceof Error ? error.message : String(error),
          });
          return { state: 'failed', reason: 'support-reminders-failed' };
        }
      },
    });
    scheduler.defineSchedule({
      key: REMINDERS_SCHEDULE,
      title: 'Support reminders',
      description:
        'Every five minutes: tells ticket owners of SLA warnings and breaches, task owners of tasks due within 24 hours and company owners of services ending within 30 days, each once, and retries inbox notifications that failed.',
      schedule: { cron: '*/5 * * * *', timezone: 'UTC' },
      target: { type: REMINDERS_TARGET, config: {} },
    });
    return Promise.resolve();
  }

  override shutdown(): Promise<void> {
    inboxRuntime.current = null;
    this.closeTopic?.();
    this.closeTopic = undefined;
    return Promise.resolve();
  }

  private connection() {
    return this.app.container.resolve(databaseManagerToken).connection();
  }

  private inbox(): InboxDispatcher {
    this.dispatcher ??= new InboxDispatcher({
      connection: () => this.connection(),
      sender: () => this.app.container.resolve(notificationServiceToken),
      warn: (message, details) =>
        this.app.container
          .resolve(loggingToken)
          .getLogger('inbox')
          .warn(details, message),
    });
    return this.dispatcher;
  }
}
