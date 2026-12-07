import {
  notificationServiceToken,
  notificationTemplateRegistryToken,
} from '@nocobase/app-plugin-notification/server';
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
import { supportNotificationKinds } from '../support/notification-kinds.js';
import { sweepReminders, type SweepResult } from '../support/inbox-senders.js';
import { supportChannelNotificationsToken } from './support-channel-notifications.js';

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
  private releaseKinds: (() => void)[] = [];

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
    const translators = new Map<string, Translator>();
    const t = (
      locale: string | undefined,
      key: string,
      params: Record<string, unknown>,
    ) => {
      if (!this.app.container.has(i18nToken)) return key;
      const i18n = this.app.container.resolve(i18nToken);
      const language = locale ?? i18n.getDefaultLocale();
      let translate = translators.get(language);
      if (!translate) {
        translate = i18n.getFixedT(APP_NAMESPACE, language);
        translators.set(language, translate);
      }
      return translate(key, params);
    };
    const render = (
      locale: string | undefined,
      type: NoticeType,
      params: Readonly<Record<string, string | number>>,
    ) => {
      // A parameter written `@a.b` is itself a key under `inbox`, such as a timer's or an item's name.
      const values = Object.fromEntries(
        Object.entries(params).map(([name, value]) => [
          name,
          typeof value === 'string' && value.startsWith('@')
            ? t(locale, `inbox.${value.slice(1)}`, {})
            : String(value),
        ]),
      );
      if (!values.actor) values.actor = t(locale, 'inbox.someone', {});
      const options = { ...values, interpolation: { escapeValue: false } };
      return {
        title: t(locale, `inbox.${type}.title`, options),
        body: t(locale, `inbox.${type}.body`, options),
      };
    };
    inboxRuntime.current = {
      render: (type: NoticeType, params) => render(undefined, type, params),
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

    // The support types as notification kinds: listed in System settings › Notifications, chosen per person in
    // Personal settings › Notifications, and what `notify()` sends.
    if (this.app.container.has(notificationTemplateRegistryToken)) {
      const registry = this.app.container.resolve(
        notificationTemplateRegistryToken,
      );
      const locales = this.app.container.has(i18nToken)
        ? [...this.app.container.resolve(i18nToken).getLocales()]
        : ['en-US'];
      for (const kind of supportNotificationKinds(render, locales))
        this.releaseKinds.push(registry.register(kind));
    }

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
        const now = new Date();
        try {
          const result = await this.app.container
            .resolve(supportInboxToken)
            .remind(now);
          return {
            state: 'completed',
            outcome: 'succeeded',
            result: {
              ...result,
              channelNotifications: await this.sweepChannels(now, warn),
            },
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
        'Every five minutes: tells ticket owners of SLA warnings and breaches, task owners of tasks due within 24 hours and company owners of services ending within 30 days, each once, retries inbox notifications that failed, and posts SLA breaches and unassigned tickets to the chat channels of the channel notification rules.',
      schedule: { cron: '*/5 * * * *', timezone: 'UTC' },
      target: { type: REMINDERS_TARGET, config: {} },
    });
    return Promise.resolve();
  }

  override shutdown(): Promise<void> {
    for (const release of this.releaseKinds.splice(0)) release();
    inboxRuntime.current = null;
    this.closeTopic?.();
    this.closeTopic = undefined;
    return Promise.resolve();
  }

  private connection() {
    return this.app.container.resolve(databaseManagerToken).connection();
  }

  /**
   * The channel notifications found by time, SLA breaches and unassigned tickets, posted on the same run
   * (server/support/channel-notification-sweep.ts). Their failure is logged and leaves the reminders' run succeeded.
   */
  private async sweepChannels(
    now: Date,
    warn: (message: string, details: Record<string, unknown>) => void,
  ): Promise<Record<string, number> | null> {
    if (!this.app.container.has(supportChannelNotificationsToken)) return null;
    try {
      return {
        ...(await this.app.container
          .resolve(supportChannelNotificationsToken)
          .sweep(now)),
      };
    } catch (error) {
      warn('The channel notifications sweep failed.', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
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
