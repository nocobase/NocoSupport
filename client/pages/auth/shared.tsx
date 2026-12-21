import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import { AuthSplitLayout } from '#extensions/nocobase-auth-split-layout/auth-split-layout';
import { useShellConfig } from '#lib/shell-config';

import { ThemedLogo } from '../../layouts/components/app-brand.js';
import { ActivityPanel } from './activity-panel.js';
import './auth-page.css';

export interface AuthPageProps {
  readonly className?: string;
  readonly title: ReactNode;
  readonly description: ReactNode;
  readonly children: ReactNode;
}

/**
 * The frame every sign-in, sign-up and password page shares: the form on the left, and on wide screens NocoSupport at
 * work on the right (`ActivityPanel`, 2026-11-30: one ticket from a customer's question to resolved, as NocoCRM's
 * sign-in page shows a deal and NocoITAM's a device), in place of the template's NocoBase brand panel.
 */
export function AuthPage({
  children,
  className,
  description,
  title,
}: AuthPageProps): ReactElement {
  const { t } = useTranslation();
  const { brand } = useShellConfig();
  return (
    <AuthSplitLayout
      aside={<ActivityPanel />}
      asideLabel={t('auth.about')}
      className={['auth-page', className].filter(Boolean).join(' ')}
      description={description}
      // A logo set for the application (`client.app.logo`): its square mark and the title, as the template has them.
      logo={
        brand.customLogo ? (
          <ThemedLogo
            alt=''
            dark={brand.logo.markDark}
            fallback={<span aria-hidden />}
            light={brand.logo.mark}
          />
        ) : undefined
      }
      // Application change: NocoSupport's own logo is the full one, in place of the boxed mark and the title text. The
      // image has room above and below, which the margin takes back: the letters are as tall as the logo script says
      // for this page, 1.655rem.
      name={
        brand.customLogo ? (
          brand.title
        ) : (
          <ThemedLogo
            alt={t('app.title')}
            className='-my-2 h-[2.648rem] w-auto'
            dark={brand.logo.dark}
            fallback={<>{t('app.title')}</>}
            light={brand.logo.light}
          />
        )
      }
      title={title}
    >
      {children}
    </AuthSplitLayout>
  );
}
