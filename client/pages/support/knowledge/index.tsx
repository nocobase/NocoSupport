import { KnowledgeView } from '@nocobase/app-plugin-knowledge/client/pages';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement } from 'react';
import { useSearchParams } from 'react-router';

import { ToggleGroup, ToggleGroupItem } from '#components/ui/toggle-group';
import { cn } from 'cn';

import { HelpCenterControl } from '../help-center/control.js';
import { KnowledgeHeader } from '../knowledge-header.js';
import { settingsPage } from '../settings-layout.js';

const SPACES = {
  help: { scope: 'help', scopeId: '' },
  internal: { scope: 'internal', scopeId: '' },
} as const;
type Space = keyof typeof SPACES;

/**
 * Route `/knowledge`: the two spaces of the knowledge base, one at a time. What is in Public goes to customers through the
 * help center, whose switch and address are the page's action on its heading (`HelpCenterControl`), and may back an
 * answer to them; what is in Internal stays with the team. The Articles tab of the
 * knowledge base (`KnowledgeHeader`), at the page's padding, as the gaps and the external documents are, so the tabs
 * keep their place while switching; the articles take the rest of the screen's height, in the column the pages of the
 * agents' section keep to (`settingsPage`).
 */
export default function KnowledgePage(): ReactElement {
  const { t } = useTranslation();
  // In the address (`?space=internal`), so a link to an article of the Internal space opens it there. Switching starts
  // the space at its home, as the knowledge view's own parameters belong to the space they were set in.
  const [params, setParams] = useSearchParams();
  const space: Space = params.get('space') === 'internal' ? 'internal' : 'help';
  const setSpace = (next: Space): void =>
    setParams(next === 'help' ? {} : { space: next });
  return (
    <section
      className={cn(
        settingsPage,
        'flex h-[calc(100svh-4rem)] min-h-96 flex-col gap-4 p-4 sm:gap-6 sm:p-6 md:p-8',
      )}
    >
      {/* The help center opens the Public space to anyone: its switch is the page's own action, on the heading's line. */}
      <KnowledgeHeader current='articles' actions={<HelpCenterControl />} />
      <KnowledgeView
        key={space}
        space={SPACES[space]}
        className='min-h-0 flex-1'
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
