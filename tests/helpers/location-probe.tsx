import type { ReactElement } from 'react';
import { useLocation } from 'react-router';

/** Shows where the router is, for assertions on navigation. */
export function LocationProbe(): ReactElement {
  const location = useLocation();
  return (
    <output data-testid='location'>
      {location.pathname}
      {location.search}
    </output>
  );
}
