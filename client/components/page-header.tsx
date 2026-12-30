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
  /**
   * Application addition: `center` puts the media in the middle of the title and the line under it together, as an
   * avatar beside a name and its subtitle (a company's logo); the default hangs it from the title's first line.
   */
  readonly mediaAlign?: 'start' | 'center';
  /**
   * A short line about the page. On a phone it shows at most two lines, so the first screen reaches the page's content
   * (ui-rules.md M1.1); wider screens show all of it. Keep what the user must read elsewhere, such as an `Alert`.
   */
  readonly description?: ReactNode;
  /**
   * Lets the description run the heading's whole width rather than stop at `max-w-4xl` (application addition): for a
   * page whose description is a full sentence or two over a table that spans the page, where the limit leaves a few
   * words on a line of their own beside empty space.
   */
  readonly wideDescription?: boolean;
  /**
   * Shows the description whole on a phone too (application addition): for one that is part of the record rather than
   * a line about the page, such as a title's translation under it, which two lines would cut off.
   */
  readonly fullDescription?: boolean;
  /** A small label above the title, such as the workspace or section. Shown from 640px up; phones leave it out. */
  readonly eyebrow?: ReactNode;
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
  /**
   * Page-level actions, beside the title so a phone does not spend a row on them. On a phone the title keeps at least
   * 12rem: one primary action fits beside it, while several actions wrap together onto one row under the title instead
   * of squeezing it. Keep one primary action and put the rest in a menu.
   */
  readonly actions?: ReactNode;
}

/** The heading of a page: its only `h1`, an optional description, and the actions that apply to the whole page. */
export function PageHeader({
  actions,
  back,
  compact = false,
  description,
  eyebrow,
  fullDescription = false,
  media,
  mediaAlign = 'start',
  overline,
  title,
  titleActions,
  titleBadge,
  wideDescription = false,
}: PageHeaderProps): ReactElement {
  const h1 = (
    <h1
      className={cn(
        'min-w-0 font-heading font-semibold tracking-[-0.035em] break-words',
        compact ? 'text-xl leading-8' : 'text-2xl max-md:py-0.5 max-md:text-xl',
      )}
    >
      {title}
    </h1>
  );
  const describedBy = description ? (
    <p
      className={cn(
        // Application change: up to 4xl rather than 2xl, so a page whose parts span its width (settings cards, lists)
        // does not have a description that stops at half of it.
        'text-sm leading-6 text-muted-foreground',
        fullDescription ? null : 'line-clamp-2 sm:line-clamp-none',
        wideDescription ? null : 'max-w-4xl',
        // Beside a record's avatar or logo the description is the record's subtitle, set close under its name
        // (application change); a page's description keeps its distance.
        media && !compact ? 'mt-0.5' : 'mt-1 sm:mt-2',
      )}
    >
      {description}
    </p>
  ) : null;
  const titled = (
    // The heading takes the header's width, so title actions reach its right end; on a phone it keeps at least 12rem,
    // so actions wrap under it rather than squeeze it.
    <div className='min-w-48 flex-1 sm:min-w-0'>
      {eyebrow ? (
        <div className='mb-1 hidden items-center gap-2 text-xs font-medium text-muted-foreground sm:flex'>
          {eyebrow}
        </div>
      ) : null}
      {overline ? (
        <>
          <div className='flex h-8 min-w-0 items-center gap-2'>
            {/* On a phone the back button leads this line, before the record's number, so the title below takes the
                whole width; wider, it stands to the left of the title and this line. */}
            {back ? (
              <div
                data-page-back=''
                className='-mr-1 -ml-2 flex shrink-0 items-center md:hidden'
              >
                {back}
              </div>
            ) : null}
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
      {/* Centred media keeps the line under the title beside it, the compact layout too. */}
      {compact && mediaAlign !== 'center' ? null : describedBy}
    </div>
  );
  const titledWithMedia = media ? (
    <div
      className={cn(
        'flex min-w-48 flex-1 gap-3 sm:min-w-0',
        mediaAlign === 'center' ? 'items-center' : 'items-start',
      )}
    >
      <div
        className={cn(
          'flex shrink-0 items-center',
          mediaAlign === 'center' ? undefined : '-my-1',
        )}
      >
        {media}
      </div>
      {titled}
    </div>
  ) : (
    titled
  );
  const heading = compact ? (
    <div className='min-w-48 flex-1 sm:min-w-0'>
      {titledWithMedia}
      {media && mediaAlign === 'center' ? null : describedBy}
    </div>
  ) : (
    titledWithMedia
  );
  return (
    // A row on every width (template change): on a phone the actions sit beside the title, or wrap together under it.
    // Application change: from sm up the actions sit on the title's line, as tall as it, rather than at the foot of a
    // description that runs to two lines.
    <header className='flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap sm:gap-4'>
      {back ? (
        // The button is as tall as the title's first line, so the two share a centre line. A page with a line above its
        // title has it there on a phone instead. `data-page-back` tells the staff shell's header to leave out its own
        // arrow back on a phone (`.agents/rules/shell.md`).
        // With centred media the arrow is centred on the same block as it (application change), not on the title's line.
        <div
          className={cn(
            'flex min-w-48 flex-1 gap-2 sm:min-w-0',
            media && mediaAlign === 'center' ? 'items-center' : 'items-start',
          )}
        >
          <div
            data-page-back=''
            className={cn(
              '-ml-2 flex h-8 shrink-0 items-center',
              overline && 'max-md:hidden',
            )}
          >
            {back}
          </div>
          {heading}
        </div>
      ) : (
        heading
      )}
      {actions ? (
        <div
          className={cn(
            'flex max-w-full flex-wrap items-center gap-2 sm:shrink-0 sm:flex-nowrap',
            // Below a line above the title, level with the title itself.
            overline ? 'sm:mt-8' : eyebrow ? 'sm:mt-5' : null,
          )}
        >
          {actions}
        </div>
      ) : null}
    </header>
  );
}
