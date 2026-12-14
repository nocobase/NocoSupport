import type { AppConfigFactory } from '@nocobase/app-server/config';
import {
  defineDemoModeConfig,
  type DemoModeConfig,
} from '@nocobase/app-plugin-demo-mode/config';

// Demo Mode (`.agents/rules/demo-data.md`): off unless a dedicated public demo deployment sets NOCOBASE_DEMO_MODE=true.
const demoMode: AppConfigFactory<DemoModeConfig> = defineDemoModeConfig();

export default demoMode;
