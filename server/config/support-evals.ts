import {
  defineAppConfig,
  envString,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SupportEvalsConfig {
  readonly onStart: string;
}

const supportEvals: AppConfigFactory<SupportEvalsConfig> = defineAppConfig({
  env: {
    SUPPORT_EVAL_ON_START: envString('onStart', {
      description:
        'Off by default. Use probe for zero model calls, or run=<id>;runs=3;model=<service/model>;sets=all for charged support evaluations. Select sets with comma-separated names. Optionally append ;cases=<comma-separated-case-ids> then ;diagnostics=synthetic to export fixed synthetic inputs/responses to a new storage/eval-diagnostics JSONL file. Clear to off and redeploy after use; every new application start can rerun.',
      required: false,
    }),
  },
  defaults: () => ({ onStart: 'off' }),
});
export default supportEvals;
