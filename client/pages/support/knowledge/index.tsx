import { KnowledgeView } from '@nocobase/app-plugin-knowledge/client/pages';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { ToggleGroup, ToggleGroupItem } from '#components/ui/toggle-group';

const SPACES = {
  help: { scope: 'help', scopeId: '' },
  internal: { scope: 'internal', scopeId: '' },
} as const;
type Space = keyof typeof SPACES;

/**
 * Route `/knowledge`: the two spaces of the knowledge base, one at a time. What is in Public goes to customers through the
 * help center and may back an answer to them; what is in Internal stays with the team.
 */
export default function KnowledgePage(): ReactElement {
  const { t } = useTranslation();
  const [space, setSpace] = useState<Space>('help');
  return (
    <section className='h-[calc(100svh-4rem)] min-h-96 p-4 md:p-6'>
      <KnowledgeView
        key={space}
        space={SPACES[space]}
        className='h-full'
        labels={{ spaceTitle: () => t(`knowledge.spaces.${space}`) }}
        title={
          <ToggleGroup
            value={[space]}
            aria-label={t('knowledge.space')}
            onValueChange={(value: string[]) => {
              const next = value[0];
              if (next === 'help' || next === 'internal') setSpace(next);
            }}
          >
            <ToggleGroupItem value='help'>
              {t('knowledge.spaces.help')}
            </ToggleGroupItem>
            <ToggleGroupItem value='internal'>
              {t('knowledge.spaces.internal')}
            </ToggleGroupItem>
          </ToggleGroup>
        }
      />
    </section>
  );
}
