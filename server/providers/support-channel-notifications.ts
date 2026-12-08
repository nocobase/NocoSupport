import { connectionsToken } from '@nocobase/app-plugin-connections/server';
import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import type { Application } from '@nocobase/app-server/application';
import { i18nToken } from '@nocobase/app-server/i18n';
import { loggingToken } from '@nocobase/app-server/logging';
import { databaseManagerToken } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import {
  sweepChannelNotifications,
  type ChannelNotificationSweepResult,
} from '../support/channel-notification-sweep.js';
import {
  channelNotificationRuntime,
  channelMessages,
  eventMark,
  removeRules,
  targetOf,
  UNASSIGNED_DELAY,
  type ChannelNotificationEvent,
  type ChannelNotificationRuntime,
  type ChannelNotificationSend,
  type ChannelNotificationSent,
  type ChannelNotificationText,
  type RuleTarget,
} from '../support/channel-notifications.js';
import { readSetting } from '../support/settings.js';

/** What a test send came to: delivered, refused, or still on its way when the wait ended. */
export interface ChannelNotificationTestResult {
  readonly notificationId: string | null;
  readonly status: 'accepted' | 'failed' | 'pending' | 'unknown';
  readonly error: {
    readonly code: string | null;
    readonly message: string;
  } | null;
}

/** A rule as a test send needs it: its target, and its event for what the sample says. */
export interface TestedRule extends RuleTarget {
  readonly event: ChannelNotificationEvent;
  readonly delayMinutes: number | null;
}

/** The channel notifications' server side, for the settings routes and the support reminders' scheduled task. */
export interface SupportChannelNotifications {
  /**
   * Sends one sample message for the rule's event to its target now and waits a few seconds for its delivery.
   * `origin` is where the request came from, for the message's link when the application has no public origin
   * configured.
   */
  test(
    rule: TestedRule,
    options: { readonly key: string; readonly origin?: string },
  ): Promise<ChannelNotificationTestResult>;
  /** Posts the SLA breaches and unassigned tickets found at `now` (server/support/channel-notification-sweep.ts). */
  sweep(now?: Date): Promise<ChannelNotificationSweepResult>;
}

export const supportChannelNotificationsToken: ServiceToken<SupportChannelNotifications> =
  createServiceToken<SupportChannelNotifications>(
    'app/support-channel-notifications',
  );

/** The application's namespace for its own server locale files (`server/locales`): its package name. */
const APP_NAMESPACE = 'nocosupport';
/** Where the settings page is, for the test message's link. */
const SETTINGS_PATH = '/settings/channel-notifications';
const TEST_WAIT_MS = 10_000;
const TEST_POLL_MS = 250;

const failure = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
const codeOf = (error: unknown): string | null => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : null;
};

/**
 * Fills the runtime the channel notification rules are sent through after a commit (server/support/channel-
 * notifications.ts), offers the test send to the settings routes, and removes the rules of a connection that is
 * deleted, whose target is gone with it.
 */
export default class SupportChannelNotificationsProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-channel-notifications';
  private releaseConnections: (() => void) | undefined;

  override register(): void {
    this.app.container.singleton(supportChannelNotificationsToken, () => ({
      test: (rule, options) => this.test(rule, options),
      sweep: (now) => sweepChannelNotifications(this.runtime(), now),
    }));
  }

  override boot(): Promise<void> {
    channelNotificationRuntime.current = this.runtime();
    if (this.app.container.has(connectionsToken))
      this.releaseConnections = this.app.container
        .resolve(connectionsToken)
        .onChange((change) => {
          if (change.type !== 'deleted') return;
          const root = this.connection();
          root
            .transaction((transaction) =>
              removeRules(transaction, { connectionId: change.id }),
            )
            .catch((error: unknown) =>
              this.warn(
                'Removing the channel notification rules of a deleted connection failed.',
                { connectionId: change.id, error: failure(error) },
              ),
            );
        });
    return Promise.resolve();
  }

  override shutdown(): Promise<void> {
    channelNotificationRuntime.current = null;
    this.releaseConnections?.();
    this.releaseConnections = undefined;
    return Promise.resolve();
  }

  private connection() {
    return this.app.container.resolve(databaseManagerToken).connection();
  }

  private warn(message: string, details: Record<string, unknown>): void {
    this.app.container
      .resolve(loggingToken)
      .getLogger('channel-notifications')
      .warn(details, message);
  }

  /** The absolute address of a page path, under the deployment base path, at the public origin or `fallback`. */
  private link(path: string, fallback?: string): string | null {
    const origin =
      this.app.config.get<string>('app.publicOrigin') || fallback || null;
    if (!origin) return null;
    try {
      return new URL(
        `${this.app.publicBasePath.replace(/\/$/u, '')}${path}`,
        origin,
      ).href;
    } catch {
      return null;
    }
  }

  private send(
    input: ChannelNotificationSend,
  ): Promise<ChannelNotificationSent> {
    return this.app.container.resolve(notificationServiceToken).send(input);
  }

  private runtime(): ChannelNotificationRuntime {
    return {
      connection: () => this.connection(),
      send: (input) => this.send(input),
      link: (path) => this.link(path),
      language: () => this.language(),
      warn: (message, details) => this.warn(message, details),
    };
  }

  /**
   * Text in the team's language: Support's working language, as the server's locales offer it (the same tag, else the
   * first of the same language, else the default). A locale other than the default is loaded on first use.
   */
  private async language(): Promise<ChannelNotificationText> {
    const { values } = await readSetting(this.connection(), 'agent');
    const wanted = values.workingLanguage.toLowerCase();
    if (!this.app.container.has(i18nToken))
      return { locale: values.workingLanguage, t: (key) => key };
    const i18n = this.app.container.resolve(i18nToken);
    const offered = i18n.getLocales();
    const locale =
      offered.find((tag) => tag.toLowerCase() === wanted) ??
      offered.find(
        (tag) => tag.toLowerCase().split('-')[0] === wanted.split('-')[0],
      ) ??
      i18n.getDefaultLocale();
    await i18n.ensureLocaleLoaded(locale);
    const t = i18n.getFixedT(APP_NAMESPACE, locale);
    return {
      locale,
      t: (key, params = {}) =>
        t(key, { ...params, interpolation: { escapeValue: false } }),
    };
  }

  private async test(
    rule: TestedRule,
    { key, origin }: { readonly key: string; readonly origin?: string },
  ): Promise<ChannelNotificationTestResult> {
    const url = this.link(SETTINGS_PATH, origin);
    const text = await this.language();
    let sent: ChannelNotificationSent;
    try {
      sent = await this.send({
        idempotencyKey: `support.channelNotificationTest:${rule.id}:${key}`,
        source: { type: 'channelNotificationRule', referenceId: rule.id },
        messages: channelMessages(
          {
            ...targetOf(rule),
            title: text.t('channelNotifications.test.title'),
            content: text.t(`channelNotifications.test.content.${rule.event}`, {
              minutes: rule.delayMinutes ?? UNASSIGNED_DELAY.default,
            }),
            ...(url ? { url } : {}),
            ...eventMark(rule.event, text),
          },
          rule.event,
          text.t('channelNotifications.test.open'),
        ),
      });
    } catch (error) {
      // Refused before anything was queued: the channel is not configured, or the message is not one it takes.
      this.warn('A channel notification test was refused.', {
        ruleId: rule.id,
        error: failure(error),
      });
      return {
        notificationId: null,
        status: 'failed',
        error: { code: codeOf(error), message: failure(error) },
      };
    }
    const service = this.app.container.resolve(notificationServiceToken);
    const deadline = Date.now() + TEST_WAIT_MS;
    let deliveries = sent.deliveries;
    for (;;) {
      const settled = settledOf(deliveries);
      if (settled) return { notificationId: sent.notificationId, ...settled };
      if (Date.now() >= deadline)
        return {
          notificationId: sent.notificationId,
          status: 'pending',
          error: null,
        };
      await new Promise((resolve) => setTimeout(resolve, TEST_POLL_MS));
      const snapshot = await service.getNotification(sent.notificationId);
      deliveries = snapshot?.deliveries ?? deliveries;
    }
  }
}

/** The outcome once the delivery settled; a delivery waiting to retry has failed once, which is what a test reports. */
function settledOf(
  deliveries: ChannelNotificationSent['deliveries'],
): Omit<ChannelNotificationTestResult, 'notificationId'> | null {
  const [delivery] = deliveries;
  if (!delivery) return null;
  const error = delivery.error
    ? { code: delivery.error.code ?? null, message: delivery.error.message }
    : null;
  if (delivery.status === 'accepted')
    return { status: 'accepted', error: null };
  if (delivery.status === 'failed' || delivery.status === 'retrying')
    return {
      status: 'failed',
      error: error ?? { code: null, message: 'The delivery failed.' },
    };
  if (delivery.status === 'unknown') return { status: 'unknown', error };
  return null;
}
