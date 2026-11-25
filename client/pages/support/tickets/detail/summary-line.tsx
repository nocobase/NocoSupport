import { useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
import type { ReactElement } from 'react';

/**
 * The assistant's summary above the timeline on a narrow screen, where the side column is a tab away: the first thing
 * read on opening the ticket, whole. Wider, the summary heads the side column beside the timeline, and this is not
 * drawn.
 */
export function TicketSummaryLine({
  text,
}: {
  readonly text: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t('ticketAgent.summary')}
      className='flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm lg:hidden'
    >
      <SparklesIcon
        aria-hidden
        className='mt-1 size-3.5 shrink-0 text-(--ai)'
      />
      <p className='min-w-0 flex-1'>{text}</p>
    </section>
  );
}
