import type { AppConfigFactory } from '@nocobase/app-server/config';
import {
  defineDemoModeConfig,
  type DemoModeConfig,
} from '@nocobase/app-plugin-demo-mode/config';

/**
 * Collections a demo visitor's requests may write besides the plugin's own defaults.
 *
 * `kbIndexingSettings`: the knowledge plugin reads a space's unfinished documents (`GET /api/knowledge/indexing`, the
 * Knowledge page's index status) inside a transaction that first writes the row's `lockNonce` to take its lock, so
 * Demo Mode refused that read and the page showed its refresh error with the read-only toast. The row's other writes
 * (changing the index's configuration) also write the generation and request tables, which stay refused, so they
 * still fail whole. Remove the entry once the plugin reads its index status without the lock.
 */
const ALSO_WRITABLE = ['kbIndexingSettings'] as const;

const base = defineDemoModeConfig();

// Demo Mode (`.agents/rules/demo-data.md`): off unless a dedicated public demo deployment sets NOCOBASE_DEMO_MODE=true.
const demoMode: AppConfigFactory<DemoModeConfig> = Object.assign(
  (runtime: Parameters<typeof base>[0]): DemoModeConfig => {
    const defaults = base(runtime);
    return {
      ...defaults,
      allowCollections: [
        ...new Set([...(defaults.allowCollections ?? []), ...ALSO_WRITABLE]),
      ],
    };
  },
  { rules: base.rules },
);

export default demoMode;
