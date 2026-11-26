import { useLocale, useTranslation } from '@nocobase/i18n/client';

/** The languages a team can work in, as BCP 47 tags: the twelve the NocoBase Solutions are offered in. */
export const TEAM_LANGUAGES = [
  'zh-CN',
  'en-US',
  'zh-TW',
  'ja-JP',
  'es-ES',
  'pt-BR',
  'fr-FR',
  'de-DE',
  'vi-VN',
  'id-ID',
  'ko-KR',
  'ru-RU',
] as const;

/**
 * The language the viewer reads the application in, as one of the team languages: what a customer's words are translated
 * into for them by default, and what they write a reply in. English when their interface is in none of them.
 */
export function useViewerLanguage(): string {
  const { locale } = useLocale();
  const primary = locale.split('-')[0]?.toLowerCase();
  return (
    TEAM_LANGUAGES.find((tag) => tag === locale) ??
    TEAM_LANGUAGES.find((tag) => tag.split('-')[0] === primary) ??
    'en-US'
  );
}

/**
 * A language's name in the reader's own language, as the browser knows it, without its region: `en-US` reads 英语 or
 * English, and Chinese by its script, 简体中文 or 繁體中文 (Simplified or Traditional Chinese), named by the application rather than the browser. The tag itself where the
 * browser has no name for it.
 */
export function useLanguageName(): (tag: string) => string {
  const { locale } = useLocale();
  const { t } = useTranslation();
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([locale], {
      type: 'language',
      languageDisplay: 'standard',
    });
  } catch {
    names = null;
  }
  return (tag) => {
    // A value from an older server, or none yet, reads as nothing rather than failing the page.
    if (typeof tag !== 'string' || !tag) return '';
    const [primary = tag, ...rest] = tag.split('-');
    const traditional = rest.some((part) =>
      ['hant', 'tw', 'hk', 'mo'].includes(part.toLowerCase()),
    );
    // Chinese by its script, as the application names it everywhere: 简体中文 and 繁體中文, not the browser's
    // 中文（简体）.
    if (primary.toLowerCase() === 'zh')
      return traditional
        ? t('languageNames.traditionalChinese')
        : t('languageNames.simplifiedChinese');
    try {
      return names?.of(primary) ?? tag;
    } catch {
      return tag;
    }
  };
}
