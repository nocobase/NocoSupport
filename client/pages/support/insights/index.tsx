import { useTranslation } from '@nocobase/i18n/client';
import { ChartColumnIcon, SparklesIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, useSearchParams } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { tabLinkClassName } from '#components/tab-link';

import { InsightsReport } from './report.js';
import { InsightsThemes } from './themes.js';

const TABS = [
  { key: 'report', icon: ChartColumnIcon },
  { key: 'themes', icon: SparklesIcon },
] as const;

/**
 * Route `/insights`: how support is doing, for whoever leads it. Two tabs, kept in the address (`tab`): the Report,
 * figures and charts over a chosen period, and the Themes the agent finds in each week's tickets. It is business,
 * beside tickets and companies, not Agent management, where the weekly themes stood as `/agent-insights`: what it says
 * is of the customers and the tickets, not of the agents.
 */
export default function InsightsPage(): ReactElement {
  const { t } = useTranslation();
  const [search] = useSearchParams();
  const tab = search.get('tab') === 'themes' ? 'themes' : 'report';
  return (
    <PageContainer>
      <div className='flex flex-wrap items-center gap-x-6 gap-y-2'>
        <PageHeader title={t('insights.title')} />
        <nav aria-label={t('insights.tabs')} className='flex flex-wrap gap-1'>
          {TABS.map(({ key, icon: Icon }) => (
            <Link
              key={key}
              to={{ search: key === 'report' ? '' : `?tab=${key}` }}
              aria-current={tab === key ? 'page' : undefined}
              className={tabLinkClassName('default', 'gap-2')}
            >
              <Icon
                aria-hidden='true'
                className='size-4 shrink-0 text-primary'
              />
              {t(`insights.${key}`)}
            </Link>
          ))}
        </nav>
      </div>
      {tab === 'themes' ? <InsightsThemes /> : <InsightsReport />}
    </PageContainer>
  );
}
