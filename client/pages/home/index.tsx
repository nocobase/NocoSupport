import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { UserRoundXIcon } from 'lucide-react';
import { type ReactElement } from 'react';
import { Navigate } from 'react-router';

import { PageContainer } from '#components/page-container';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';

/**
 * Route `/`: where signing in lands. A colleague's work is their tickets, so it goes straight to My tickets; there is no
 * home page of its own. Every business role (agent, supervisor) opens My tickets: only an account not yet given a role
 * cannot, and it is told so here rather than meeting a refusal.
 */
export default function HomePage(): ReactElement | null {
  const { t } = useTranslation();
  const myTickets = useCan({
    resource: { type: 'page', id: 'support.myTickets' },
    action: 'access',
  });
  // Nothing until the permissions are read: a flash of the notice would mislead.
  if (myTickets.isPending) return null;
  if (myTickets.can) return <Navigate replace to='/my-tickets' />;
  return (
    <PageContainer>
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <UserRoundXIcon />
          </EmptyMedia>
          <EmptyTitle>{t('landing.noRole.title')}</EmptyTitle>
          <EmptyDescription>{t('landing.noRole.description')}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </PageContainer>
  );
}
