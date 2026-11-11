import { copyText } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ChevronRightIcon, CopyIcon, ExternalLinkIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';

import { useCopyToast } from './use-assignee-options.js';

/** One step of setting a channel or an integration up on the other platform. */
export interface SetupStep {
  /** What to do, said in full: where to go on the platform and what to choose there. */
  readonly text: string;
  /** Where on the platform the step starts, opened in a tab of its own. */
  readonly link?: string;
  /** Names to enter there exactly as written (permissions, events), each copied with a click. */
  readonly copy?: readonly string[];
}

/**
 * How to get what a channel's or an integration's form asks for, step by step, on the platform it connects to: open
 * until it is connected, then folded away under its heading.
 */
export function SetupGuide({
  steps,
  defaultOpen,
}: {
  readonly steps: readonly SetupStep[];
  readonly defaultOpen: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const copied = useCopyToast();
  return (
    <Collapsible
      defaultOpen={defaultOpen}
      className='rounded-lg border bg-muted/30'
    >
      <CollapsibleTrigger className='group flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium'>
        <ChevronRightIcon className='size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-90' />
        {t('setupGuide.title')}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ol className='flex flex-col gap-3 px-4 pb-4 text-sm'>
          {steps.map((step, index) => (
            <li key={step.text} className='flex gap-3'>
              <span className='flex size-5 shrink-0 items-center justify-center rounded-full bg-background text-xs font-medium text-muted-foreground tabular-nums ring-1 ring-border'>
                {index + 1}
              </span>
              <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
                <p className='leading-5 break-words'>{step.text}</p>
                {step.link ? (
                  <a
                    className='inline-flex w-fit items-center gap-1 text-primary hover:text-primary/80'
                    href={step.link}
                    target='_blank'
                    rel='noopener noreferrer'
                  >
                    {step.link.replace(/^https:\/\//u, '').replace(/\/$/u, '')}
                    <ExternalLinkIcon className='size-3.5' aria-hidden />
                  </a>
                ) : null}
                {step.copy?.length ? (
                  <ul className='flex flex-wrap gap-1.5'>
                    {step.copy.map((value) => (
                      <li key={value}>
                        <button
                          type='button'
                          className='inline-flex items-center gap-1.5 rounded-md border bg-background px-2 py-0.5 font-mono text-xs hover:bg-accent'
                          aria-label={t('setupGuide.copy', { value })}
                          onClick={() =>
                            void copyText(value).then(copied, () =>
                              copied(false),
                            )
                          }
                        >
                          {value}
                          <CopyIcon
                            className='size-3 text-muted-foreground'
                            aria-hidden
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
}
