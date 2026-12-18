import { KnowledgeView } from '@nocobase/app-plugin-knowledge/client/pages';
import { useTranslation } from '@nocobase/i18n/client';
import { type Query, useQueryClient } from '@tanstack/react-query';
import { type ReactElement, useMemo } from 'react';
import { useSearchParams } from 'react-router';

import { cn } from 'cn';

import { HelpCenterControl } from '../help-center/control.js';
import { KnowledgeHeader } from '../knowledge-header.js';
import { settingsPage } from '../settings-layout.js';

const SPACES = {
  help: { scope: 'help', scopeId: '' },
  internal: { scope: 'internal', scopeId: '' },
} as const;
type Space = keyof typeof SPACES;

/** The knowledge plugin's query of what the knowledge base can do (`useKnowledgeCapabilities`). */
const CAPABILITIES = ['knowledge', 'capabilities'];

/**
 * What the knowledge base can do is read again as a view of it mounts only when it is the first to (the page is entered
 * again) or the answer was marked stale (a change, the subscription coming ready, a reconnect): the space's home, which
 * mounts beside the view once its tree arrives, takes the view's answer rather than reading it again. A failed read is
 * read again by whatever mounts next, having no answer to keep.
 */
const firstViewOrStale = (query: Query): boolean =>
  query.getObserversCount() <= 1 || query.state.isInvalidated;

/**
 * Route `/knowledge`: one of the two spaces of articles, the Help center and Internal tabs of the knowledge base
 * (`KnowledgeHeader`), by the address (`?space=internal`), so a link to an internal article opens it there. What is in
 * the help center goes to customers once it is open, whose switch and address are that tab's action
 * (`HelpCenterControl`), and may back an answer to them; what is internal stays with the team. At the page's padding,
 * as the external documents are, so the tabs keep their place while switching; the articles take the rest of the
 * screen's height, in the column the pages of the agents' section keep to (`settingsPage`).
 */
export default function KnowledgePage(): ReactElement {
  const { t } = useTranslation();
  const client = useQueryClient();
  // Before the view mounts, for its first read and every one after; the same each time, so setting it again is harmless.
  useMemo(
    () =>
      client.setQueryDefaults(CAPABILITIES, {
        refetchOnMount: firstViewOrStale,
      }),
    [client],
  );
  const [params] = useSearchParams();
  const space: Space = params.get('space') === 'internal' ? 'internal' : 'help';
  return (
    <section
      className={cn(
        settingsPage,
        'flex h-[calc(100svh-4rem)] min-h-96 flex-col gap-4 p-4 sm:gap-6 sm:p-6 md:p-8',
      )}
    >
      <KnowledgeHeader
        current={space}
        actions={space === 'help' ? <HelpCenterControl /> : undefined}
        description={t(`knowledge.spaceDescriptions.${space}`)}
      />
      {/* The tab names the space, so the view's own title gives way to it. */}
      <KnowledgeView
        key={space}
        space={SPACES[space]}
        className='min-h-0 flex-1'
        labels={{ spaceTitle: () => t(`knowledge.spaces.${space}`) }}
        title={false}
      />
    </section>
  );
}
