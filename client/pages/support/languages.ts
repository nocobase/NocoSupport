import { useLocale } from '@nocobase/i18n/client';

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
 * A language's name in the reader's own language, as the browser knows it, without its region: `en-US` reads 英语 or
 * English, and Chinese by its script, 简体中文 or 繁体中文 (Simplified or Traditional Chinese). The tag itself where the
 * browser has no name for it.
 */
export function useLanguageName(): (tag: string) => string {
  const { locale } = useLocale();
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
    try {
      return (
        names?.of(
          primary.toLowerCase() === 'zh'
            ? traditional
              ? 'zh-Hant'
              : 'zh-Hans'
            : primary,
        ) ?? tag
      );
    } catch {
      return tag;
    }
  };
}
