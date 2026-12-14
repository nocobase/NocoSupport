import { copyText } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
  ExternalLinkIcon,
  ListChecksIcon,
} from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { cn } from 'cn';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';
import { Button } from '#components/ui/button';

import { useCopyToast } from './use-assignee-options.js';

/** A name to enter on the platform exactly as written, with what it is for when that is worth a word. */
export interface SetupCopy {
  readonly value: string;
  readonly note?: string;
}

/** One step of setting a channel or an integration up on the other platform. */
export interface SetupStep {
  /** What to do, said in full: where to go on the platform and what to choose there. */
  readonly text: string;
  /** Where on the platform the step starts, opened in a tab of its own. */
  readonly link?: string;
  /** Names to enter there exactly as written (permissions, events), each copied with a click. */
  readonly copy?: readonly SetupCopy[];
  /** A text to paste there whole, such as an app's manifest, shown as it is and copied with its button. */
  readonly block?: { readonly value: string; readonly label: string };
}

/** A step's words with what is written between `**` in bold, the one emphasis a step's copy may carry. */
function emphasized(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(/\*\*(.+?)\*\*/gu)) {
    parts.push(text.slice(last, match.index));
    parts.push(<strong key={match.index}>{match[1]}</strong>);
    last = match.index + match[0].length;
  }
  parts.push(text.slice(last));
  return parts;
}

/** Where a step's words name the page its link opens: the link goes right after that name. */
const LINK_MARK = '{link}';

/**
 * A step's words with its link where they name the page it opens (`{link}` in the copy), or after them when they do
 * not say. Inline, so a long address wraps with the words.
 */
function withLink(text: string, link: string | undefined): ReactNode {
  if (!link) return emphasized(text.replace(LINK_MARK, ''));
  const at = text.indexOf(LINK_MARK);
  const before = at === -1 ? text : text.slice(0, at);
  const after = at === -1 ? '' : text.slice(at + LINK_MARK.length);
  return (
    <>
      {emphasized(before)}{' '}
      <a
        className='break-all text-primary hover:text-primary/80'
        href={link}
        target='_blank'
        rel='noopener noreferrer'
      >
        {link.replace(/^https:\/\//u, '').replace(/\/$/u, '')}
        <ExternalLinkIcon
          className='ml-1 inline size-3.5 align-[-2px]'
          aria-hidden
        />
      </a>
      {/* A space before the words that go on, unless they go on with punctuation. */}
      {after && !/^[\p{P}]/u.test(after) ? ' ' : null}
      {emphasized(after)}
    </>
  );
}

/** Steps that belong together under a heading of their own, numbered from one again. */
export interface SetupGroup {
  readonly title: string;
  readonly steps: readonly SetupStep[];
}

/**
 * How to get what a channel's or an integration's form asks for, step by step, on the platform it connects to: folded
 * under its heading until opened, so the form comes first. A long guide comes in groups.
 */
export function SetupGuide({
  steps,
  standalone = false,
  defaultOpen = false,
  title,
  hint,
}: {
  readonly steps: readonly SetupStep[] | readonly SetupGroup[];
  /** A card of its own on a channel's page, above the connection, rather than folded into its form. */
  readonly standalone?: boolean;
  /** Open from the start, as before anything is connected. */
  readonly defaultOpen?: boolean;
  /** What it is called, where it is not the channel's whole setup; then without the hint about a form below. */
  readonly title?: string;
  readonly hint?: string;
}): ReactElement {
  const { t } = useTranslation();
  const groups: readonly SetupGroup[] = steps.every(
    (item): item is SetupGroup => 'steps' in item,
  )
    ? steps
    : [{ title: '', steps }];
  return (
    <Collapsible
      defaultOpen={defaultOpen}
      className={
        standalone
          ? // A card like the page's others, told apart by its mark rather than by a tint of its own. Drawn up by the
            // room under the line of the page's description just above, so it sits as far below those words as the
            // next card sits below it.
            '-mt-1 mb-6 overflow-hidden rounded-xl border bg-card'
          : 'rounded-lg border bg-muted/30'
      }
    >
      {standalone ? (
        // Its mark, then what it is called over one line on what it holds, and at the far end the arrow that says it
        // opens: the row is one button, lit as a whole under the pointer.
        <CollapsibleTrigger className='group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 sm:px-5'>
          <span
            className='flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'
            aria-hidden
          >
            <ListChecksIcon className='size-4' />
          </span>
          <span className='flex min-w-0 flex-1 flex-col'>
            <span className='text-sm font-medium'>
              {title ?? t('setupGuide.title')}
            </span>
            {title === undefined || hint ? (
              <span className='truncate text-sm text-muted-foreground'>
                {hint ?? t('setupGuide.hint')}
              </span>
            ) : null}
          </span>
          <ChevronDownIcon className='size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180' />
        </CollapsibleTrigger>
      ) : (
        <CollapsibleTrigger className='group flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium'>
          <ChevronRightIcon className='size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-90' />
          {title ?? t('setupGuide.title')}
        </CollapsibleTrigger>
      )}
      <CollapsibleContent>
        <div
          className={cn(
            'flex flex-col gap-5 px-4 pb-4',
            // Open, a rule parts the steps from the row that opened them.
            standalone && 'border-t pt-4 sm:px-5 sm:pb-5',
          )}
        >
          {groups.map((group) => (
            <section key={group.title} className='flex flex-col gap-3'>
              {group.title ? (
                <h3 className='text-sm font-medium'>{group.title}</h3>
              ) : null}
              <StepList steps={group.steps} />
            </section>
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function StepList({
  steps,
}: {
  readonly steps: readonly SetupStep[];
}): ReactElement {
  const { t } = useTranslation();
  const copied = useCopyToast();
  return (
    <ol className='flex flex-col gap-3 text-sm'>
      {steps.map((step, index) => (
        <li key={step.text} className='flex gap-3'>
          <span className='flex size-5 shrink-0 items-center justify-center rounded-full bg-background text-xs font-medium text-muted-foreground tabular-nums ring-1 ring-border'>
            {index + 1}
          </span>
          <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
            <p className='leading-5 break-words'>
              {withLink(step.text, step.link)}
            </p>
            {step.copy?.length ? (
              // Names with a note each take a line, the note beside the name; bare names flow on together.
              <ul
                className={
                  step.copy.some(({ note }) => note)
                    ? 'flex flex-col gap-1.5'
                    : 'flex flex-wrap gap-1.5'
                }
              >
                {step.copy.map(({ value, note }) => (
                  <li
                    key={value}
                    className='flex flex-wrap items-center gap-x-2 gap-y-1'
                  >
                    <Button
                      variant='outline'
                      size='xs'
                      // A chip of the name to copy: as tall as its words, in mono, the same in both themes.
                      className='h-auto gap-1.5 rounded-md bg-background py-0.5 font-mono font-normal whitespace-normal hover:bg-accent active:not-aria-[haspopup]:translate-y-0 dark:border-border dark:bg-background dark:hover:bg-accent'
                      aria-label={t('setupGuide.copy', { value })}
                      onClick={() =>
                        void copyText(value).then(copied, () => copied(false))
                      }
                    >
                      {value}
                      <CopyIcon
                        className='size-3 text-muted-foreground'
                        aria-hidden
                      />
                    </Button>
                    {note ? (
                      <span className='text-muted-foreground'>{note}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {step.block ? (
              <div className='relative'>
                <pre className='max-h-60 overflow-auto rounded-md border bg-background p-3 pr-10 font-mono text-xs leading-5'>
                  {step.block.value}
                </pre>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  className='absolute top-1.5 right-1.5 rounded-md bg-background text-muted-foreground hover:bg-accent dark:hover:bg-accent'
                  aria-label={t('setupGuide.copy', {
                    value: step.block.label,
                  })}
                  onClick={() => {
                    const { value } = step.block!;
                    void copyText(value).then(copied, () => copied(false));
                  }}
                >
                  <CopyIcon className='size-3.5' aria-hidden />
                </Button>
              </div>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
