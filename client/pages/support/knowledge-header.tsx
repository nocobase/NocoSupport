import { useTranslation } from '@nocobase/i18n/client';
import { BookOpenText, CircleHelp, Globe } from 'lucide-react';
import { type ReactElement, type ReactNode, useEffect } from 'react';

import { useListData } from '#hooks/use-list-data';

import { SectionHeader } from './section-header.js';

type KnowledgePage = 'articles' | 'gaps' | 'sources';

/**
 * The open gaps last read. The three pages are separate routes, so switching tabs mounts this heading again: it shows
 * this while it reads again, so the count does not vanish and the tabs keep their width.
 */
let lastGapCount: number | undefined;

/**
 * The heading of the knowledge base's three pages, one sidebar entry (`knowledgeNavigation`): the articles, the external
 * documents, and last the gaps waiting to be filled, with how many there are, as tabs (`SectionHeader`). The three share
 * one page grant, so whoever sees one sees all three.
 */
export function KnowledgeHeader({
  current,
  actions,
  description,
}: {
  readonly current: KnowledgePage;
  readonly actions?: ReactNode;
  readonly description?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  // A gap marked resolved announces itself: the count reads again.
  const gaps = useListData<{ meta: { total: number } }>(
    'supportKnowledgeGaps?page=1&pageSize=1',
    { scopes: ['knowledgeGaps'] },
  );
  const read = gaps.data?.meta.total;
  useEffect(() => {
    if (read !== undefined) lastGapCount = read;
  }, [read]);
  return (
    <SectionHeader
      title={t('navigation.knowledge')}
      current={current}
      actions={actions}
      description={description}
      tabs={[
        {
          key: 'articles',
          to: '/knowledge',
          icon: BookOpenText,
          iconClassName: 'text-primary',
          label: t('knowledge.tabs.articles'),
        },
        {
          key: 'sources',
          to: '/knowledge-sources',
          icon: Globe,
          iconClassName: 'text-(--tag-violet)',
          label: t('navigation.knowledgeSources'),
        },
        {
          key: 'gaps',
          to: '/knowledge-gaps',
          icon: CircleHelp,
          iconClassName: 'text-(--status-warning)',
          label: t('navigation.knowledgeGaps'),
          count: read ?? lastGapCount,
        },
      ]}
    />
  );
}
