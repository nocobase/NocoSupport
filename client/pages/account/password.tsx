import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';

import { PasswordCard } from './password-card.js';

/**
 * Route `/account/password`: a colleague changes their own password, opened from the account menu. It concerns only
 * the person signed in, so it skips page authorization, as the customer's own account page does.
 */
export default function AccountPasswordPage(): ReactElement {
  const { t } = useTranslation();
  return (
    <PageContainer className='max-w-2xl'>
      <PageHeader title={t('navigation.changePassword')} />
      <PasswordCard formId='account-password-form' />
    </PageContainer>
  );
}
