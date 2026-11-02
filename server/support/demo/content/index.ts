import type { DemoContent, DemoLanguage } from './types.js';
import zhCN from './zh-CN.js';

export * from './types.js';

/** The dataset's content in each language it is written in. */
export const demoContent: Readonly<Record<DemoLanguage, DemoContent>> = {
  'zh-CN': zhCN,
};
