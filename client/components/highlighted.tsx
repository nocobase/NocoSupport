import { Fragment, type ReactElement } from 'react';

import { cn } from 'cn';

/** Text cut at each match, each piece with where it starts in the text; every other piece is a match. */
function piecesOf(
  text: string,
  pattern: RegExp,
): { part: string; at: number; matched: boolean }[] {
  let at = 0;
  return text.split(pattern).map((part, index) => {
    const piece = { part, at, matched: index % 2 === 1 };
    at += part.length;
    return piece;
  });
}

/** Text with each of the searched words marked, ignoring case. */
export function Highlighted({
  text,
  words,
  className,
}: {
  readonly text: string;
  readonly words: string;
  /** The mark's look, in place of a light tint of the primary colour. */
  readonly className?: string;
}): ReactElement {
  const terms = words
    .split(/\s+/u)
    .filter(Boolean)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'));
  if (!terms.length) return <>{text}</>;
  const parts = piecesOf(text, new RegExp(`(${terms.join('|')})`, 'giu'));
  return (
    <>
      {parts.map(({ part, at: start, matched }) =>
        matched ? (
          <mark
            key={start}
            className={cn(
              'rounded-sm bg-primary/15 text-foreground',
              className,
            )}
          >
            {part}
          </mark>
        ) : (
          <Fragment key={start}>{part}</Fragment>
        ),
      )}
    </>
  );
}
