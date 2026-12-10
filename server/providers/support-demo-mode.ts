import type { Application } from '@nocobase/app-server/application';
import { isDemoMode } from '@nocobase/app-plugin-demo-mode/server';
import { demoDataToken } from '@nocobase/app-plugin-demo-mode/server/tokens';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import { readSetting, saveSetting } from '../support/settings.js';

import {
  DEMO_LANGUAGES,
  type DemoLanguage,
} from '../support/demo/content/types.js';
import { supportDemoToken } from './demo.js';

/** The model the plugin's simulated service offers (its Skill: `{ modelService, model: 'demo-chat' }`), not exported. */
const DEMO_CHAT_MODEL = 'demo-chat';

const isDemoLanguage = (language: string | null): language is DemoLanguage =>
  (DEMO_LANGUAGES as readonly string[]).includes(language ?? '');

/**
 * A public demo deployment (Demo Mode, `.agents/rules/demo-data.md`): the plugin generates, clears and resets the demo
 * story through the demo service's one generator, which an ordinary installation's sample data runs too. Its import
 * creates the demo's accounts itself, so the plugin is given none to create; quick sign-in offers every enabled person
 * account anyway.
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
        await this.chooseDemoModel(context.actorId);
        await demo().generate({
          actorId: context.actorId,
          language: isDemoLanguage(context.language)
            ? context.language
            : DEMO_LANGUAGES[0],
        });
      },
      clear: async (context) => {
        await demo().clear({ actorId: context.actorId });
      },
    });
  }

  /**
   * The import turns the agents on only when a model is chosen (`turnDemoAgentsOn`), and a public demo has none, so its
   * Agent switch stayed off. Here, before the import, the plugin's simulated model is chosen when no model is: no real
   * provider is ever reached, and the import then turns the agents on as it does in an installation. A model someone
   * chose is kept, and without the plugin's model service nothing is chosen.
   */
  private async chooseDemoModel(actorId: string): Promise<void> {
    const demoData = this.app.container.resolve(demoDataToken);
    await demoData.load();
    const modelService = demoData.models.serviceName;
    if (!modelService) return;
    const connection = this.app.container
      .resolve(databaseManagerToken)
      .connection();
    const current = await readSetting(connection, 'agent');
    if (current.values.model) return;
    await saveSetting(
      connection,
      'agent',
      { ...current.values, model: { modelService, model: DEMO_CHAT_MODEL } },
      current.version,
      actorId,
    );
  }
}
