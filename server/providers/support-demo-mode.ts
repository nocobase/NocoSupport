import type { Application } from '@nocobase/app-server/application';
import { isDemoMode } from '@nocobase/app-plugin-demo-mode/server';
import { demoDataToken } from '@nocobase/app-plugin-demo-mode/server/tokens';
import { ServiceProvider } from '@nocobase/service-provider';

import {
  DEMO_LANGUAGES,
  type DemoLanguage,
} from '../support/demo/content/types.js';
import { supportDemoToken } from './demo.js';

const isDemoLanguage = (language: string | null): language is DemoLanguage =>
  (DEMO_LANGUAGES as readonly string[]).includes(language ?? '');

/**
 * A public demo deployment (Demo Mode, `.agents/rules/demo-data.md`): the plugin generates, clears and resets the same
 * dataset Settings → Demo data imports, through the demo service. Its import creates the demo's accounts itself, so the
 * plugin is given none to create; quick sign-in offers every enabled person account anyway.
 */
export default class SupportDemoModeProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-demo-mode';

  override async boot(): Promise<void> {
    if (!isDemoMode(this.app.container)) return;
    const demo = () => this.app.container.resolve(supportDemoToken);
    this.app.container.resolve(demoDataToken).register({
      id: 'support',
      languages: DEMO_LANGUAGES,
      timeZone: () => 'Asia/Shanghai',
      accounts: () => [],
      generate: async (context) => {
        await demo().importForDemoMode({
          actorId: context.actorId,
          language: isDemoLanguage(context.language)
            ? context.language
            : DEMO_LANGUAGES[0],
        });
      },
      clear: async (context) => {
        await demo().clearForDemoMode({ actorId: context.actorId });
      },
    });
  }
}
