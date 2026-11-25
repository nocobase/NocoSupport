import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement } from 'react';

import { BackButton } from '#components/back-button';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import { Skeleton } from '#components/ui/skeleton';
import { cn } from 'cn';

import { isAccessDenied, usePortal } from '../../layouts/portal-me.js';
import { PasswordCard } from '../account/password-card.js';
import { PortalLoadError } from './load-error.js';
import { PORTAL_PAGE } from './page.js';

/**
 * Route `/portal/account`: who the customer is (kept by their support team) and their password (portal design
 * §3.6). Two cards, each saved on its own (T4).
 */
export default function PortalAccountPage(): ReactElement {
  const { t } = useTranslation();
  const { me, meError, reloadMe } = usePortal();
  return (
    <PageContainer className={cn(PORTAL_PAGE, 'max-w-2xl')}>
      <PageHeader
        // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
        back={<BackButton />}
        title={t('portal.accountPage.title')}
      />
      <Card>
        <CardHeader>
          <CardTitle>{t('portal.accountPage.card')}</CardTitle>
          <CardDescription>
            {t('portal.accountPage.cardDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {meError && !isAccessDenied(meError) ? (
            <PortalLoadError error={meError} onRetry={reloadMe} />
          ) : (
            <dl className='grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm'>
              {(
                [
                  ['name', me?.contact.name],
                  ['email', me?.contact.email ?? '—'],
                  ['company', me?.company.name],
                ] as const
              ).map(([key, value]) => (
                <div key={key} className='contents'>
                  <dt className='text-muted-foreground'>
                    {t(`portal.accountPage.${key}`)}
                  </dt>
                  <dd className='min-w-0 break-words'>
                    {me ? value : <Skeleton className='h-4 w-40' />}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </CardContent>
      </Card>
      <PasswordCard formId='portal-password-form' />
    </PageContainer>
  );
}
