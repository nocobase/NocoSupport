import type { ReactElement } from 'react';

/** A plain drawing of the WeChat family's mark in its green: two speech bubbles. */
export function WecomMark({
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
      <path
        fill='#07C160'
        d='M9.5 3C5.4 3 2 5.8 2 9.3c0 2 1.1 3.8 2.9 5l-.7 2.3 2.6-1.4c.9.3 1.8.4 2.7.4h.6a5.6 5.6 0 0 1-.2-1.5c0-3.3 3.1-6 7-6h.5C16.700 5.100 13.400 3 9.500 3zM7 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm5 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2z'
      />
      <path
        fill='#07C160'
        d='M22 14.100c0-2.800-2.700-5-6-5s-6 2.200-6 5 2.700 5 6 5c.7 0 1.300-.1 1.900-.3l1.900 1-.5-1.700c1.600-1 2.700-2.400 2.700-4zm-8-.8a.9.9 0 1 1 0-1.800.9.9 0 0 1 0 1.800zm4 0a.9.9 0 1 1 0-1.800.9.9 0 0 1 0 1.800z'
      />
    </svg>
  );
}
