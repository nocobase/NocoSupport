import { useTranslation } from '@nocobase/i18n/client';

/**
 * The first level of a trail a System settings page declares itself (`usePageBreadcrumb`): System settings, back to its
 * home. A declared trail replaces the route's, which would otherwise start with it (System settings navigation).
 */
export function useSettingsHomeCrumb(): {
  readonly label: string;
  readonly to: string;
} {
  const { t } = useTranslation();
  return { label: t('settings.title'), to: '/settings' };
}
