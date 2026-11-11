import type { ReactElement } from 'react';

import {
  BRAND_MARK_PATH,
  BRAND_MARK_TRANSLATE,
  BRAND_MARK_VIEW_BOX,
} from '#components/brand-mark-geometry';

interface MarkProps {
  readonly className?: string;
}

// Linear's and Jira's marks are Simple Icons' paths (simple-icons 13.21.0, CC0). Each mark comes plain, in the text
// colour as GitHub's is, for menus and rows, and in its brand colour for its tile, where it stands for itself as a
// channel's coloured mark does. The brand colours stay as they are in every theme.
const LINEAR_PATH =
  'M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z';
const JIRA_PATH =
  'M11.571 11.513H0a5.218 5.218 0 0 0 5.232 5.215h2.13v2.057A5.215 5.215 0 0 0 12.575 24V12.518a1.005 1.005 0 0 0-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 0 0 5.215 5.214h2.129v2.058a5.218 5.218 0 0 0 5.215 5.214V6.758a1.001 1.001 0 0 0-1.001-1.001zM23.013 0H11.455a5.215 5.215 0 0 0 5.215 5.215h2.129v2.057A5.215 5.215 0 0 0 24 12.483V1.005A1.001 1.001 0 0 0 23.013 0Z';

export function LinearMark({ className }: MarkProps): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 24 24'
      aria-hidden='true'
      className={className}
    >
      <path fill='currentColor' d={LINEAR_PATH} />
    </svg>
  );
}

export function JiraMark({ className }: MarkProps): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 24 24'
      aria-hidden='true'
      className={className}
    >
      <path fill='currentColor' d={JIRA_PATH} />
    </svg>
  );
}

/** NocoStudio is NocoBase's: the NocoBase mark this application's logo is drawn from. */
export function NocoStudioMark({ className }: MarkProps): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox={BRAND_MARK_VIEW_BOX}
      aria-hidden='true'
      className={className}
    >
      <path
        fill='currentColor'
        transform={BRAND_MARK_TRANSLATE}
        d={BRAND_MARK_PATH}
      />
    </svg>
  );
}

/** Linear's mark in Linear's indigo. */
export function LinearColorMark({ className }: MarkProps): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 24 24'
      aria-hidden='true'
      className={className}
    >
      <path fill='#5E6AD2' d={LINEAR_PATH} />
    </svg>
  );
}

/** Jira's mark in Atlassian's Jira blue. */
export function JiraColorMark({ className }: MarkProps): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 24 24'
      aria-hidden='true'
      className={className}
    >
      <path fill='#1868DB' d={JIRA_PATH} />
    </svg>
  );
}

/** NocoStudio's mark in NocoBase's blue, the application's own primary colour in its light theme. */
export function NocoStudioColorMark({ className }: MarkProps): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox={BRAND_MARK_VIEW_BOX}
      aria-hidden='true'
      className={className}
    >
      <path
        fill='#002AD1'
        transform={BRAND_MARK_TRANSLATE}
        d={BRAND_MARK_PATH}
      />
    </svg>
  );
}
