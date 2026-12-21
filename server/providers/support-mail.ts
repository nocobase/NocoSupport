import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken } from '@nocobase/db';
import {
  ServiceProvider,
  createServiceToken,
} from '@nocobase/service-provider';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { mailServiceToken } from '@nocobase/app-plugin-mail/server';
import { serverFileRepositoryManagerToken } from '@nocobase/app-plugin-file/server';
import { jobExecutorServiceToken } from '@nocobase/app-server/jobs';
import { loggingToken } from '@nocobase/app-server/logging';
import type { ScheduleExecutor } from '@nocobase/jobs';
import { lifecycleRuntimeToken } from './lifecycles.js';
import { supportTitle } from '../support/resources.js';
import { PRIVATE_RELAYS, resolveMailHost } from './support-mail/target.js';
import { SupportMailServers } from './support-mail/servers.js';
import { SupportMailService } from './support-mail/service.js';
import {
  MAILBOX_SETTINGS,
  PENDING_MAIL_SETTINGS,
  MAIL_OPERATIONS,
} from './support-mail/contracts.js';
import {
  FORM_REQUESTS_SETTINGS,
  WEB_FORM_SETTINGS,
} from '../support/resources.js';

export const supportMailToken =
  createServiceToken<SupportMailService>('app/support-mail');
export const supportMailServersToken = createServiceToken<SupportMailServers>(
  'app/support-mail-servers',
);

// How often each mailbox is checked: a provider synchronization, waited for, then the mail it brought taken in.
const CHECK_MS = 15_000;
// How soon another process sees a server set up in this one.
const SERVERS_REFRESH_MS = 60_000;

export default class SupportMailProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-mail';
  private schedule?: ScheduleExecutor;
  private serversTimer?: ReturnType<typeof setInterval>;
  override register(): void {
    // Mail checks every address it dials itself; the private relays opted into here are what it may reach besides the
    // public Internet. A list the deployment sets itself (`mail.imapSmtp.allowedPrivateHosts`) wins.
    const relays = this.app.config.get('mail.allowPrivateRelays') === true;
    if (relays)
      this.app.config.mergeDefaults({
        mail: { imapSmtp: { allowedPrivateHosts: [...PRIVATE_RELAYS] } },
      });
    this.app.container.singleton(
      supportMailServersToken,
      () =>
        new SupportMailServers(
          this.app.container.resolve(databaseManagerToken),
          this.app.config,
          (host) => resolveMailHost(host, relays),
        ),
    );
    this.app.container.singleton(
      supportMailToken,
      () =>
        new SupportMailService(
          this.app.container.resolve(databaseManagerToken),
          () => this.app.container.resolve(lifecycleRuntimeToken),
          this.app.container.resolve(mailServiceToken),
          this.app.container.resolve(serverFileRepositoryManagerToken),
        ),
    );
  }
  override async boot(): Promise<void> {
    // Before any provider starts: Mail resumes synchronization in its start, and an account on a server set up here
    // would otherwise fail, not to be retried, because its provider configuration is not there yet. Migrations run in
    // the database provider's boot, which comes first.
    await this.app.container.resolve(supportMailServersToken).refresh();
    const authz = this.app.container.resolve(authorizationToken);
    for (const [id, label, actions] of [
      [MAILBOX_SETTINGS, 'mailboxes', ['read', 'update', 'connect']],
      [PENDING_MAIL_SETTINGS, 'pendingMail', ['read', 'claim', 'ignore']],
      [MAIL_OPERATIONS, 'mailOperations', ['retry', 'merge']],
      [WEB_FORM_SETTINGS, 'webForm', ['read', 'update']],
      [FORM_REQUESTS_SETTINGS, 'formRequests', ['read', 'convert', 'ignore']],
    ] as const) {
      authz.resources.define({
        id,
        surface: 'settings',
        title: supportTitle(`settings.${label}`),
        actions: Object.fromEntries(
          actions.map((name) => [
            name,
            { title: supportTitle(`actions.${name}`) },
          ]),
        ),
      });
    }
  }
  override async start(): Promise<void> {
    const servers = this.app.container.resolve(supportMailServersToken);
    this.serversTimer = setInterval(() => {
      servers.refresh().catch(() => {
        this.app.container
          .resolve(loggingToken)
          .getLogger('support-mail')
          .warn('Refreshing the mail servers failed; will try again.');
      });
    }, SERVERS_REFRESH_MS);
    this.serversTimer.unref();
    const poll = async (accountId?: string) => {
      try {
        await this.app.container.resolve(supportMailToken).poll(accountId);
      } catch {
        this.app.container
          .resolve(loggingToken)
          .getLogger('support-mail')
          .warn('Support mail consumption failed; inspect mailbox syncError.');
      }
    };
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-mail');
    await this.schedule.addJob({
      name: 'consume',
      options: { every: CHECK_MS },
      payload: {},
      execute: () => poll(),
    });
    await this.schedule.setup();
  }
  override async shutdown(): Promise<void> {
    clearInterval(this.serversTimer);
    await this.schedule?.shutdown();
    await this.app.container.resolve(supportMailToken).drain();
  }
}
