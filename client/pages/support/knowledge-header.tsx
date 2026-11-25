import { useTranslation } from '@nocobase/i18n/client';
import { Globe, LifeBuoy, LockKeyhole } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { SectionHeader } from './section-header.js';

type KnowledgeTab = 'help' | 'sources' | 'internal';

/**
 * The heading of the knowledge base's pages, one sidebar entry (`knowledgeNavigation`), as tabs (`SectionHeader`): the
 * help center's articles, the external documents, then the internal articles, by where an article is kept and so who
 * may read it. The two spaces of articles are one page (`/knowledge`, `?space=internal`); the external documents a page
 * of their own. They share one page grant, so whoever sees one sees all three. The gaps are an entry of their own.
 */
export function KnowledgeHeader({
  current,
  actions,
  description,
}: {
  readonly current: KnowledgeTab;
  readonly actions?: ReactNode;
  readonly description?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <SectionHeader
      title={t('navigation.knowledge')}
      current={current}
      actions={actions}
      description={description}
      tabs={[
        {
          key: 'help',
          to: '/knowledge',
          icon: LifeBuoy,
          iconClassName: 'text-primary',
          label: t('knowledge.spaces.help'),
        },
        {
          key: 'sources',
          to: '/knowledge-sources',
          icon: Globe,
          iconClassName: 'text-(--tag-violet)',
          label: t('navigation.knowledgeSources'),
        },
        {
          key: 'internal',
          to: '/knowledge?space=internal',
          icon: LockKeyhole,
          iconClassName: 'text-muted-foreground',
          label: t('knowledge.spaces.internal'),
        },
      ]}
    />
  );
}
