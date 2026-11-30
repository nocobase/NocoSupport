import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import { NocoSupportLogo } from '#components/brand-logo';
import { AuthSplitLayout } from '#extensions/nocobase-auth-split-layout/auth-split-layout';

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
  return (
    <AuthSplitLayout
      aside={<ActivityPanel />}
      asideLabel={t('auth.about')}
      className={['auth-page', className].filter(Boolean).join(' ')}
      description={description}
      // Application change: the NocoSupport lockup takes the place of the boxed mark and the title text. The height is
      // the one the logo script gives for the sign-in page; "Support" descends below the baseline, hence above 1.5rem.
      name={
        <NocoSupportLogo
          role='img'
          aria-label={t('app.title')}
          className='h-[1.655rem] w-auto'
        />
      }
      title={title}
    >
      {children}
    </AuthSplitLayout>
  );
}
