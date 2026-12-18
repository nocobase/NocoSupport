import type { Locale } from 'date-fns';
import { enUS } from 'date-fns/locale/en-US';
import { useEffect, useState } from 'react';

// The calendars' and date formats' language for each language the pages offer (`client/locales/index.ts`), English
// for any other. Each loads when first asked for, so a page carries only the one it shows, not all twelve.
const LOADERS: Readonly<Record<string, () => Promise<Locale>>> = {
  'zh-CN': () => import('date-fns/locale/zh-CN').then((m) => m.zhCN),
  'zh-TW': () => import('date-fns/locale/zh-TW').then((m) => m.zhTW),
  'ja-JP': () => import('date-fns/locale/ja').then((m) => m.ja),
  'ko-KR': () => import('date-fns/locale/ko').then((m) => m.ko),
  'es-ES': () => import('date-fns/locale/es').then((m) => m.es),
  'pt-BR': () => import('date-fns/locale/pt-BR').then((m) => m.ptBR),
  'fr-FR': () => import('date-fns/locale/fr').then((m) => m.fr),
  'de-DE': () => import('date-fns/locale/de').then((m) => m.de),
  'vi-VN': () => import('date-fns/locale/vi').then((m) => m.vi),
  'id-ID': () => import('date-fns/locale/id').then((m) => m.id),
  'ru-RU': () => import('date-fns/locale/ru').then((m) => m.ru),
};

const loaded = new Map<string, Locale>([['en-US', enUS]]);

// How often, and from how long after, a date locale that failed to download is asked for again.
const RETRIES = 3;
const RETRY_MS = 2_000;

/** The locale if already loaded, else English. */
export const dateLocaleOf = (locale: string): Locale =>
  loaded.get(locale) ?? enUS;

/** Loads a language's date locale, once; English for a language without one. */
export async function loadDateLocale(locale: string): Promise<Locale> {
  const known = loaded.get(locale);
  if (known) return known;
  const load = LOADERS[locale];
  if (!load) return enUS;
  const value = await load();
  loaded.set(locale, value);
  return value;
}

/**
 * The date locale of a language for calendars and date formats: at once when already loaded, else English until it
 * has loaded, which a page that shows a calendar asks for when it opens.
 */
export function useDateLocale(locale: string): Locale {
  const [, setVersion] = useState(0);
  const current = dateLocaleOf(locale);
  useEffect(() => {
    if (loaded.has(locale) || !LOADERS[locale]) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A failed download (the connection dropped, or a new release replaced the file) keeps English and tries again a
    // few times, further apart each time; the next page that asks tries again too.
    const attempt = (tries: number) => {
      loadDateLocale(locale).then(
        () => {
          if (live) setVersion((version) => version + 1);
        },
        () => {
          if (live && tries < RETRIES)
            timer = setTimeout(() => attempt(tries + 1), RETRY_MS * 2 ** tries);
        },
      );
    };
    attempt(0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [locale]);
  return current;
}
