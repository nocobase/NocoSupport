import { AuditProvider } from '@nocobase/audit/runtime';
import type { Application } from '@nocobase/app-server/application';
import { DatabaseProvider } from '@nocobase/app-server/database';
import { I18nProvider, i18nHttpMiddleware } from '@nocobase/app-server/i18n';
import { CachingProvider } from '@nocobase/app-server/caching';
import { DriveProvider } from '@nocobase/app-server/drive';
import { IdGeneratorProvider } from '@nocobase/app-server/id-generator';
import {
  LoggingProvider,
  requestLoggingMiddleware,
} from '@nocobase/app-server/logging';
import { QueueServiceProvider } from '@nocobase/app-server/queue';
import { RuntimeModulesProvider } from '@nocobase/app-server/runtime-modules';
import { SecretsProvider } from '@nocobase/app-server/secrets';
import { JobExecutorServiceProvider } from '@nocobase/app-server/jobs';
import { MessageBrokerServiceProvider } from '@nocobase/app-server/message-broker';
import {
  SessionProvider,
  sessionHttpMiddleware,
} from '@nocobase/app-server/session';
import { healthCheckApiRoutes } from '@nocobase/app-server/router';
import {
  createAppFromRuntime,
  type AppRuntimeContext,
} from '@nocobase/app-server/runtime';
import { spaRootRoutes } from '@nocobase/app-server/spa';
import { demoEffectsGuard } from '@nocobase/app-plugin-demo-mode/server';
import { trustedProxyAddress } from './support/client-address.js';
import { hideCustomerDemoAccounts } from './support/demo-mode-accounts.js';
import { portalAccountRoutesGuard } from './support/portal-routes-guard.js';
import { securityHeaders } from './support/security-headers.js';

export function createApp(runtime: AppRuntimeContext): Application {
  const app = createAppFromRuntime(runtime);

  app.addServiceProvider(DatabaseProvider);
  app.addServiceProvider(I18nProvider);
  app.addServiceProvider(LoggingProvider);
  app.addServiceProvider(CachingProvider);
  app.addServiceProvider(IdGeneratorProvider);
  app.addServiceProvider(SecretsProvider);
  app.addServiceProvider(SessionProvider);
  app.addServiceProvider(DriveProvider);
  app.addServiceProvider(QueueServiceProvider, {
    nodeEnv: runtime.env.NODE_ENV,
  });
  app.addServiceProvider(JobExecutorServiceProvider, {
    nodeEnv: runtime.env.NODE_ENV,
  });
  app.addServiceProvider(MessageBrokerServiceProvider);
  // Compiles front-end code plugins hold as data, such as approval node pages, against this application's build.
  app.addServiceProvider(RuntimeModulesProvider);
  // Application change: nosniff and a referrer policy on every response, and the framing policy when security.frameAncestors is set
  // (`server/support/security-headers.ts`). First, so it also decorates what the later middleware answer.
  app.addHttpMiddleware(securityHeaders());
  // Application change: whom a request came from, behind the proxies `security.trustedProxies` names.
  app.addHttpMiddleware(trustedProxyAddress());
  app.addHttpMiddleware(requestLoggingMiddleware);
  app.addHttpMiddleware(sessionHttpMiddleware);
  app.addHttpMiddleware(i18nHttpMiddleware);
  // Application change (`.agents/rules/demo-data.md`): on a public demo deployment (Demo Mode), Agents' chat and Mail's
  // sending are refused before their handlers, as NocoCRM refuses them: the plugin's SQL guard cannot stop a model call
  // or a message leaving. Outside Demo Mode it lets every request through.
  app.addHttpMiddleware(
    demoEffectsGuard({ paths: ['/api/agents/*', '/api/mail/*'] }),
  );
  // Application change: the Demo Mode account switcher lists staff, not customer portal accounts.
  app.addHttpMiddleware(hideCustomerDemoAccounts());
  // Application change: customers' portal sessions and API channel keys also count as signed-in users for the framework
  // and plugins. They reach only the routes made for them (`server/support/portal-routes-guard.ts`).
  app.addHttpMiddleware(portalAccountRoutesGuard());
  app.addRoutes(healthCheckApiRoutes);
  app.addRuntimeContributions(runtime);
  app.addRoutes(spaRootRoutes);
  app.addServiceProvider(AuditProvider);

  return app;
}
