/**
 * Chinese by its script in its own writing, as every language list in this application names it: the framework's label
 * (`getLocaleLabel` in `@nocobase/i18n`) drops the region and so reads 中文, which says neither. Indonesian is named as
 * its readers name it; every other locale keeps the framework's label.
 */
const CHINESE_LABELS: Readonly<Record<string, string>> = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  'zh-HK': '繁體中文',
  // The framework names it Indonesia; its readers call the language Bahasa Indonesia, as NocoCRM's menu does.
  'id-ID': 'Bahasa Indonesia',
};
export const localeLabel = (definition: {
  readonly locale: string;
  readonly label: string;
}): string => CHINESE_LABELS[definition.locale] ?? definition.label;
