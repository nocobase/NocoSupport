import { useLocale } from '@nocobase/i18n/client';

/** The languages a team can work in, as BCP 47 tags, most used first. */
export const TEAM_LANGUAGES = [
  'zh-CN',
  'zh-TW',
  'en',
  'ja',
  'ko',
  'fr',
  'de',
  'es',
  'pt',
  'ru',
  'it',
  'vi',
  'th',
  'id',
  'ar',
] as const;

/**
 * A language's name in the reader's own language, as the browser knows it (`zh-CN` reads 中文（中国） or Chinese (China));
 * the tag itself where the browser has no name for it.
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
    try {
      return names?.of(tag) ?? tag;
    } catch {
      return tag;
    }
  };
}
