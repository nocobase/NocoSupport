import {
  defineCliPlugin,
  defineCliPlugins,
  type AppCliPlugins,
} from '@nocobase/app-cli';
import agents from '@nocobase/app-plugin-agents/cli';
import foundation from '@nocobase/app-plugin-foundation/cli';
import scheduler from '@nocobase/app-plugin-scheduler/cli';

// The application's own build step, declared as a plugin entry since build hooks are contributed only by plugins: it
// copies the agents' skills and eval cases into dist, where the built server reads them.
const supportBuild = defineCliPlugin({
  packageName: '@nocosupport/support-cli',
  buildHooks: {
    afterServerBuild: [
      {
        command: ['node', 'scripts/copy-ai.mjs'],
        label: "Copy the agents' skills",
      },
    ],
  },
});

// Array order is command registration order. A plugin contributes its commands
// by appearing in this list; removing its entry and its import removes them.
const cliPlugins: AppCliPlugins = defineCliPlugins([
  scheduler,
  agents,
  supportBuild,
  foundation,
]);

export default cliPlugins;
