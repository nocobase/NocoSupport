import type { Application } from '@nocobase/app-server/application';
import { sampleDataToken } from '@nocobase/app-server/sample-data';
import { isDemoMode } from '@nocobase/app-plugin-demo-mode/server';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import type { DemoLanguage } from '../support/demo/content/types.js';
import { supportDemoToken } from './demo.js';

/**
 * Support's sample data, through NocoBase's own mechanism (as NocoCRM and NocoITAM, 2026-12-10): an installation
 * started with sample data enabled (`app.sampleData`, `APP_SAMPLE_DATA`) gets the demo story once, recorded in the seed
 * history as `sample-data:support/demo`; `pnpm nocobase db sample` builds it later on demand. The story is the demo
 * service's `generate`, which the Demo Mode dataset (`support-demo-mode.ts`) runs too. A Demo Mode deployment
 * registers that dataset instead, whose plugin generates, clears and resets it, so this one is left out there.
 */
export default class SupportSampleDataProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-sample-data';

  override async boot(): Promise<void> {
    if (isDemoMode(this.app.container)) return;
    this.app.container.resolve(sampleDataToken).register({
      name: 'support/demo',
      packageName: 'nocosupport',
      run: () => buildSampleData(this.app),
    });
  }
}

/** The story's language: Chinese for a Chinese installation, English otherwise. */
export function sampleDataLanguage(
  defaultLocale: string | undefined,
): DemoLanguage {
  return (defaultLocale ?? '').toLowerCase().startsWith('zh')
    ? 'zh-CN'
    : 'en-US';
}

async function buildSampleData(app: Application): Promise<void> {
  const demo = app.container.resolve(supportDemoToken);
  // A story already there (imported before sample data existed) is the sample.
  if ((await demo.status(false)).status === 'present') return;
  const owner = await initialAdministrator(app);
  if (!owner)
    throw new Error(
      'Sample data needs an administrator to own it; none found.',
    );
  await demo.generate({
    actorId: owner,
    language: sampleDataLanguage(
      app.config?.get<{ defaultLocale?: string }>('i18n')?.defaultLocale,
    ),
  });
}

/**
 * The administrator the installation made (`users.initialAdmin`), else the earliest enabled account holding the root
 * Permission Set: the story gives them tickets and tasks and makes them a supervisor.
 */
export async function initialAdministrator(
  app: Application,
): Promise<string | undefined> {
  const rootSet =
    app.config?.get<{ permissionSets?: { rootSet?: string } }>('authorization')
      ?.permissionSets?.rootSet ?? 'root';
  const holders = (
    await app.container
      .resolve(authorizationToken)
      .permissionSets.listAssignments(rootSet)
  )
    .filter((assignment) => assignment.subject.type === 'user')
    .map((assignment) => String(assignment.subject.id));
  if (!holders.length) return undefined;
  const username =
    app.config?.get<{ initialAdmin?: { username?: string } }>('users')
      ?.initialAdmin?.username ?? '';
  const users = await app.container
    .resolve(databaseManagerToken)
    .query()
    .selectFrom('user')
    .select(['id', 'username'])
    .where('id', 'in', holders)
    .where('deletedAt', 'is', null)
    .where('disabledAt', 'is', null)
    .orderBy('createdAt', 'asc')
    .execute<{ id: unknown; username: unknown }>();
  const named = users.find(
    (user) => username && String(user.username) === username,
  );
  const chosen = named ?? users[0];
  return chosen ? String(chosen.id) : undefined;
}
