import type { AppConfigFactory } from '@nocobase/app-server/config';
import {
  defineKnowledgeConfig,
  type KnowledgeConfig,
} from '@nocobase/app-plugin-knowledge/config';

const plugin = defineKnowledgeConfig();

/**
 * The plugin's section, with proposals off by default: in this application whoever keeps the knowledge base edits it
 * directly, and nothing proposes (removed at the user's request, as the review queue sat empty). `knowledge.proposals:
 * true` in `config.yml` turns them back on; the plugin's validation and rules are kept as they are.
 */
const knowledge: AppConfigFactory<KnowledgeConfig> = Object.assign(
  (runtime: Parameters<typeof plugin>[0]): KnowledgeConfig => ({
    ...plugin(runtime),
    proposals: false,
  }),
  { rules: plugin.rules },
);

export default knowledge;
