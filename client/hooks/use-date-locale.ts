import type { Locale } from 'date-fns';
import {
  de,
  enUS,
  es,
  fr,
  id,
  ja,
  ko,
  ptBR,
  ru,
  vi,
  zhCN,
  zhTW,
} from 'date-fns/locale';

// The calendars' and date formats' language for each language the pages offer (`client/locales/index.ts`), English
// for any other.
const DATE_LOCALES: Readonly<Record<string, Locale>> = {
  'en-US': enUS,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  'ja-JP': ja,
  'ko-KR': ko,
  'es-ES': es,
  'pt-BR': ptBR,
  'fr-FR': fr,
  'de-DE': de,
  'vi-VN': vi,
  'id-ID': id,
  'ru-RU': ru,
};

export const dateLocaleOf = (locale: string): Locale =>
  DATE_LOCALES[locale] ?? enUS;
