/**
 * Chinese by its script in its own writing, as every language list in this application names it: the framework's label
 * (`getLocaleLabel` in `@nocobase/i18n`) drops the region and so reads 中文, which says neither. Every other locale
 * keeps the framework's label.
 */
const CHINESE_LABELS: Readonly<Record<string, string>> = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  'zh-HK': '繁體中文',
};
export const localeLabel = (definition: {
  readonly locale: string;
  readonly label: string;
}): string => CHINESE_LABELS[definition.locale] ?? definition.label;
