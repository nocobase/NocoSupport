import { useTranslation } from '@nocobase/i18n/client';
import { PanelRightIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { Button } from '#components/ui/button';

/**
 * Below lg, the top of a record's page (a ticket's, a task's, an approval's), held there as the page scrolls: the way
 * back, what leads the record (its number, its marks), its actions, and once its title has scrolled away, the title's
 * first line under them. A grid item beside the conversation and the side column rather than in either, so it is held
 * whichever shows. A rule under it from edge to edge (the page container's padding taken back), pulled up against the
 * header so its controls stand as far from the header's rule as from its own. `data-page-back` tells the staff header
 * to leave out its own arrow back.
 */
export function RecordPhoneBar({
  back,
  steps,
  lead,
  actions,
  title,
  titleAway,
}: {
  readonly back: ReactNode;
  /** Between the way back and the lead, such as the list's previous and next records. */
  readonly steps?: ReactNode;
  readonly lead: ReactNode;
  readonly actions: ReactNode;
  /** The record's title, plain, for the line under the bar. */
  readonly title: string;
  readonly titleAway: boolean;
}): ReactElement {
  return (
    <div
      data-page-back=''
      data-slot='record-bar'
      // `min-w-0`: a grid item, which would otherwise widen the page's one column to all it holds.
      className='sticky top-0 z-20 -mx-4 -mt-4 min-w-0 border-b bg-background px-4 sm:-mx-6 sm:-mt-6 sm:px-6 md:-mx-8 md:-mt-8 md:px-8'
    >
      <div className='flex h-10 min-w-0 items-center gap-1 md:h-11'>
        <div className='-ml-2 flex shrink-0 items-center'>{back}</div>
        {steps}
        <div className='ml-1 flex min-w-0 flex-1 items-center gap-2 text-sm text-muted-foreground'>
          {lead}
        </div>
        <span className='flex shrink-0 items-center gap-1'>{actions}</span>
      </div>
      {titleAway ? (
        <p className='-mt-1 truncate pb-2 text-sm font-semibold' aria-hidden>
          {title}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Below lg, where the side column does not stand beside the conversation: the button that shows what it holds in the
 * conversation's place, and back again; pressed while it shows.
 */
export function DetailsToggle({
  shown,
  onToggle,
}: {
  readonly shown: boolean;
  readonly onToggle: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <Button
      variant='ghost'
      size='icon-sm'
      aria-pressed={shown}
      aria-label={t('tickets.detail.panes.details')}
      title={t('tickets.detail.panes.details')}
      className='aria-pressed:bg-primary/10 aria-pressed:text-primary'
      onClick={onToggle}
    >
      <PanelRightIcon />
    </Button>
  );
}
