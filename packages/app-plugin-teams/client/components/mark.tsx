import type { ReactElement } from 'react';

/** A plain drawing of Teams' mark in its colours: a person behind a lettered square. */
export function TeamsMark({
  className,
}: {
  readonly className?: string;
}): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 24 24'
      className={className}
      aria-hidden='true'
    >
      <circle cx='19.5' cy='6.5' r='2.5' fill='#5059C9' />
      <circle cx='12.5' cy='5' r='3' fill='#7B83EB' />
      <path fill='#5059C9' d='M15 10h7.5a1 1 0 0 1 1 1v4.5a4 4 0 0 1-4 4H15z' />
      <rect x='1' y='7' width='14' height='14' rx='1.5' fill='#4B53BC' />
      <path fill='#fff' d='M4 10.5h8v1.8H9v6.2H7v-6.2H4z' />
    </svg>
  );
}
