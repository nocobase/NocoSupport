import enUS from './en-US.js';
import zhCN from './zh-CN.js';

/** Independent of the full dataset's available languages. */
export const demoAgentBackground = {
  'zh-CN': zhCN,
  'en-US': enUS,
} as const;
