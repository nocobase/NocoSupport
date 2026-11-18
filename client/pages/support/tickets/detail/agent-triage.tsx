import { useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { RelativeTime } from '../../relative-time.js';
import type { TicketFormat } from '../format.js';
import { AgentSource } from './agent-source.js';
import { type Triage, triageSentence } from './agent-triage-data.js';

/**
 * A triage between the timeline's entries, drawn as an activity is, with its reason a click away. Staff only. A
 * triage that set tags or a priority is told by those changes, written as the agent's own entries, and has no line
 * here (`useTriages` leaves it out): this is the triage that found nothing to set, and those from when a person
 * decided what triage proposed.
 */
export function TriageActivity({
  triage,
  format,
}: {
  readonly triage: Triage;
  readonly format: TicketFormat;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className='flex items-start gap-2 text-xs text-muted-foreground'>
      <span className='relative w-8 shrink-0 self-stretch' aria-hidden='true'>
        <span
          data-activity-rail=''
          className='absolute top-[0.5lh] bottom-[calc(100%-0.5lh)] inset-x-0 mx-auto w-px bg-muted-foreground/30'
        />
        <span className='relative flex h-[1lh] items-center justify-center'>
          <span className='rounded-full bg-background p-0.5'>
            <SparklesIcon className='size-3' />
          </span>
        </span>
      </span>
      <div className='min-w-0 flex-1 px-3'>
        {/* The time runs on after the words, as an activity's does. */}
        <p className='break-words'>
          {triageSentence(triage, t)}
          <RelativeTime
            at={triage.at}
            full={format.fullDateTime(triage.at)}
            className='ml-2.5 whitespace-nowrap'
          />
        </p>
        {/* What started it, and how it got there a click away. */}
        <AgentSource
          className='mt-0.5 flex'
          source={triage}
          target={{ runId: triage.runId }}
        />
        {triage.reason ? (
          <details className='group mt-0.5'>
            <summary className='w-fit cursor-pointer select-none hover:text-primary'>
              {t('ticketAgent.triage.reason')}
            </summary>
            <p className='mt-1 break-words whitespace-pre-wrap'>
              {triage.reason}
            </p>
          </details>
        ) : null}
      </div>
    </div>
  );
}
