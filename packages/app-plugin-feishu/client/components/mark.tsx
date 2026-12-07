import type { ReactElement } from 'react';

/** Feishu's bird in its own colours, traced from its site's favicon; the colours are the mark's, so they stay in every theme. */
export function FeishuMark({
  className,
}: {
  readonly className?: string;
}): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='4 5.2 40 36'
      className={className}
      aria-hidden='true'
    >
      <path
        fill='#00D6B9'
        d='M10.4 7.4H29.7C31.7 10 33.4 13.4 34.4 17C31 17.6 27.8 20.6 24.7 23.7C21.5 17.6 16 11.7 10.4 7.4Z'
      />
      <path
        fill='#3370FF'
        d='M4 17C8 21 14 25 20.4 28C24.2 29.8 28 30.9 31.9 30.9C34 30.9 36.2 30.6 38.3 29.9C35.5 35.5 27 38.9 17.6 38.9C12.5 38.9 7.8 37 4 34Z'
      />
      <path
        fill='#133C9A'
        d='M20.4 28C25 26.3 27.6 21.3 31 18.7C34.5 16 39.6 15.9 44 17.7C41.8 20.5 40.6 25.5 38.3 29.9C36.2 30.6 34 30.9 31.9 30.9C28 30.9 24.2 29.8 20.4 28Z'
      />
    </svg>
  );
}
