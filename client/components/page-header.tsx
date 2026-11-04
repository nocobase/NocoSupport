import type { ReactElement, ReactNode } from 'react';

import { cn } from 'cn';

export interface PageHeaderProps {
  readonly title: ReactNode;
  /**
   * The page's `BackButton`, placed to the left of the title (application change, `.agents/rules/shell.md`, "Back
   * button"); the description lines up under the title.
   */
  readonly back?: ReactNode;
  /**
   * An image before the title, such as a record's logo (application addition): outside the `h1`, so the heading reads
   * as the title alone, and centred on the title's line.
   */
  readonly media?: ReactNode;
  readonly description?: ReactNode;
  /**
   * Controls on the title's line at the header's right end, such as a record's More menu (application addition): kept
   * out of the `h1`, so the heading reads as the title alone.
   */
  readonly titleActions?: ReactNode;
  /**
   * A short mark right after the title, on its first line, such as a record's open ticket count (application
   * addition): kept out of the `h1`.
   */
  readonly titleBadge?: ReactNode;
  /**
   * A line of its own above the title, sharing it with `titleActions`, such as a record's number and state (application
   * addition): the title below it then has the header's whole width. Kept out of the `h1`.
   */
  readonly overline?: ReactNode;
  /**
   * A smaller title on the same line height, for a page whose title is a record's long text; the description starts
   * under `media` rather than under the title (application addition).
   */
  readonly compact?: boolean;
  /** Page-level actions, aligned to the right of the title from the `sm` breakpoint up. */
  readonly actions?: ReactNode;
}

/** The heading of a page: its only `h1`, an optional description, and the actions that apply to the whole page. */
export function PageHeader({
  actions,
  back,
  compact = false,
  description,
  media,
  overline,
  title,
  titleActions,
  titleBadge,
}: PageHeaderProps): ReactElement {
  const h1 = (
    <h1
      className={cn(
        'min-w-0 font-heading font-semibold tracking-[-0.035em] break-words',
        compact ? 'text-xl leading-8' : 'text-2xl',
      )}
    >
      {title}
    </h1>
  );
  const describedBy = description ? (
    <p className='mt-2 max-w-2xl text-sm leading-6 text-muted-foreground'>
      {description}
    </p>
  ) : null;
  const titled = (
    // The heading takes the header's width, so title actions reach its right end.
    <div className='min-w-0 flex-1'>
      {overline ? (
        <>
          <div className='flex h-8 min-w-0 items-center gap-2'>
            <div className='flex min-w-0 items-center gap-2 text-sm text-muted-foreground'>
              {overline}
            </div>
            {titleActions ? (
              <div className='ml-auto flex shrink-0 items-center gap-1'>
                {titleActions}
              </div>
            ) : null}
          </div>
          {h1}
        </>
      ) : titleActions || titleBadge ? (
        // The badge and the actions stay on the title's first line however many lines it takes.
        <div className='flex min-w-0 items-start gap-2'>
          {h1}
          {titleBadge ? (
            <div className='flex h-8 shrink-0 items-center'>{titleBadge}</div>
          ) : null}
          {titleActions ? (
            <div className='ml-auto flex h-8 shrink-0 items-center gap-1'>
              {titleActions}
            </div>
          ) : null}
        </div>
      ) : (
        h1
      )}
      {compact ? null : describedBy}
    </div>
  );
  const titledWithMedia = media ? (
    <div className='flex min-w-0 items-start gap-3 sm:flex-1'>
      <div className='-my-1 flex shrink-0 items-center'>{media}</div>
      {titled}
    </div>
  ) : (
    titled
  );
  const heading = compact ? (
    <div className='min-w-0 flex-1'>
      {titledWithMedia}
      {describedBy}
    </div>
  ) : (
    titledWithMedia
  );
  return (
    <header className='flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between'>
      {back ? (
        // The button is as tall as the title's first line, so the two share a centre line.
        <div className='flex min-w-0 items-start gap-2 sm:flex-1'>
          <div className='-ml-2 flex h-8 shrink-0 items-center'>{back}</div>
          {heading}
        </div>
      ) : (
        heading
      )}
      {actions ? (
        <div className='flex shrink-0 items-center gap-2'>{actions}</div>
      ) : null}
    </header>
  );
}
