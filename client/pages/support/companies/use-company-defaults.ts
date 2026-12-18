import { useViewerLanguage } from '../languages.js';

/** Both company forms use the same defaults when the viewer hasn't chosen a currency. */
export function useCompanyDefaults() {
  const language = useViewerLanguage();
  const chinese = language === 'zh-CN' || language === 'zh-TW';
  return { countryFirst: chinese, currency: chinese ? 'CNY' : 'USD' };
}
