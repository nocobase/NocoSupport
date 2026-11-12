import type { ReactElement, ReactNode } from 'react';

// A part of a form in a drawer: a heading over its fields, set apart from the part before by a rule rather than a card
// of its own, since the drawer is the frame. Only parts after the first part are ruled: a note above the first (a demo
// mailbox's) is no part.

export function Section({
  children,
  ruled = false,
}: {
  readonly children: ReactNode;
  /** Ruled even as the first of its kind, as a part after the form, outside it, is. */
  readonly ruled?: boolean;
}): ReactElement {
  return (
    <section
      className={
        ruled
          ? 'flex flex-col gap-4 border-t pt-6'
          : 'flex flex-col gap-4 not-first-of-type:border-t not-first-of-type:pt-6'
      }
    >
      {children}
    </section>
  );
}

/** The heading and its description, with an action beside them when there is one. */
export function SectionHeader({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div className='grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1'>
      {children}
    </div>
  );
}

export function SectionTitle({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return <h3 className='col-start-1 font-semibold'>{children}</h3>;
}

export function SectionDescription({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return (
    <p className='col-start-1 text-sm text-muted-foreground'>{children}</p>
  );
}

/** Beside the heading, on its first line. */
export function SectionAction({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return <div className='col-start-2 row-span-2 row-start-1'>{children}</div>;
}
