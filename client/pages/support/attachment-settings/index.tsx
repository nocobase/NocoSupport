import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback, useMemo, useState } from 'react';
import { NavLink, useOutlet, useResolvedPath } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { buttonVariants } from '#components/ui/button';
import { cn } from 'cn';

import { RefreshButton } from '../tickets/refresh-button.js';
import {
  AttachmentSettingsContext,
  type AttachmentSettingsContextValue,
} from './context.js';
import UploadPolicyTab from './policy.js';

/**
 * Route `/settings/attachments` (attachments design §3.9): Upload rules (the policy and the storage status) and Files (every
 * file's metadata) as link tabs, with one Refresh for the tab on screen. Behind the settings item
 * `support.attachments` (`read`; saving the policy and deleting unattached files check `update`).
 */
export default function AttachmentSettingsPage(): ReactElement {
  const { t } = useTranslation();
  const outlet = useOutlet();
  const own = useResolvedPath('.').pathname.replace(/\/$/u, '');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const reportLoading = useCallback((value: boolean) => setLoading(value), []);
  const context = useMemo<AttachmentSettingsContextValue>(
    () => ({ revision, reportLoading }),
    [revision, reportLoading],
  );
  const tabs = [
    { to: own, label: t('attachmentSettings.tabs.policy'), end: true },
    {
      to: `${own}/files`,
      label: t('attachmentSettings.tabs.files'),
      end: false,
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title={t('attachmentSettings.title')}
        description={t('attachmentSettings.description')}
        actions={
          <RefreshButton
            loading={loading}
            onRefresh={() => setRevision((value) => value + 1)}
          />
        }
      />
      <nav
        aria-label={t('attachmentSettings.tabs.label')}
        className='flex flex-wrap gap-1 border-b pb-2'
      >
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            end={tab.end}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'sm' }),
              'text-muted-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground',
            )}
            // The list's search and filters belong to the Files tab; switching tabs starts each afresh.
            to={tab.to}
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      {/* Upload rules at the page's own URL; Files as the child route. */}
      <AttachmentSettingsContext.Provider value={context}>
        {outlet ?? <UploadPolicyTab />}
      </AttachmentSettingsContext.Provider>
    </PageContainer>
  );
}
