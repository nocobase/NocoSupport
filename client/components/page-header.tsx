import {
  type ReactElement,
  type ReactNode,
  useId,
  useLayoutEffect,
} from 'react';
import { createPortal } from 'react-dom';
import { useResolvedPath } from 'react-router';

import { useHeaderSlot } from '../layouts/app-layout-header-slot.js';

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
   * Controls right after the title, on its line, such as a record's More menu (application addition): kept out of the
   * `h1`, so the heading reads as the title alone.
   */
  readonly titleActions?: ReactNode;
  /** Page-level actions, aligned to the right of the title from the `sm` breakpoint up. */
  readonly actions?: ReactNode;
}

/** The heading of a page: its only `h1`, an optional description, and the actions that apply to the whole page. */
export function PageHeader({
  actions,
  back,
  description,
  media,
  title,
  titleActions,
}: PageHeaderProps): ReactElement {
  // Application change (`.agents/rules/shell.md`, "Page titles in the header"): a top-level page (no back button, logo
  // or description) is named by the header's breadcrumb, puts its title controls (such as create and filter icon
  // buttons) beside it and its actions at the header's right; its heading stays for screen readers. Every header claims the layout's header by its route's depth, and only the
  // deepest uses it, so a page opened over a list takes the header from it.
  const slot = useHeaderSlot();
  const id = useId();
  const depth = useResolvedPath('.').pathname.split('/').filter(Boolean).length;
  const inHeader = slot !== null && !back && !media && !description;
  const claim = slot?.claim;
  const release = slot?.release;
  useLayoutEffect(() => {
    if (!claim || !release) return;
    claim(id, depth);
    return () => release(id);
  }, [claim, release, id, depth]);
  if (inHeader) {
    const owns = slot.owner === id;
    return (
      <>
        <h1 className='sr-only'>{title}</h1>
        {owns && titleActions && slot.titleElement
          ? createPortal(titleActions, slot.titleElement)
          : null}
        {owns && actions && slot.element
          ? createPortal(actions, slot.element)
          : null}
      </>
    );
  }
  const h1 = (
    <h1 className='font-heading text-2xl font-semibold tracking-[-0.035em]'>
      {title}
    </h1>
  );
  const titled = (
    <div className='min-w-0'>
      {titleActions ? (
        <div className='flex min-w-0 items-center gap-2'>
          {h1}
          <div className='flex shrink-0 items-center gap-1'>{titleActions}</div>
        </div>
      ) : (
        h1
      )}
      {description ? (
        <p className='mt-2 max-w-2xl text-sm leading-6 text-muted-foreground'>
          {description}
        </p>
      ) : null}
    </div>
  );
  const heading = media ? (
    <div className='flex min-w-0 items-start gap-3'>
      <div className='-my-1 flex shrink-0 items-center'>{media}</div>
      {titled}
    </div>
  ) : (
    titled
  );
  return (
    <header className='flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between'>
      {back ? (
        // The button is as tall as the title's first line, so the two share a centre line.
        <div className='flex min-w-0 items-start gap-2'>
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
