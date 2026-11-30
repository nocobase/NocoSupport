import { skillsRoute } from '@nocobase/app-plugin-agents/client/routes';
import {
  lazy,
  type ReactElement,
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { BackButton } from '#components/back-button';

// The Agents plugin's skill page, loaded as its own route loads it (with the plugin's query cache and translations).
const SkillPage = lazy(() => {
  const detail = skillsRoute.children?.find(
    (child) => child.name === 'skills-detail',
  );
  if (!detail?.componentLoader)
    throw new Error('The Agents plugin has no skill page.');
  return detail.componentLoader();
});

/**
 * Route override of the Agents plugin's skill page (`/settings/skills/:skillId`): the plugin's page as it is, with the
 * application's back button before its title, on every width, as the application's own pages below another have it
 * (`.agents/rules/shell.md`, Back button; 2026-11-30, at the user's request). The plugin's heading takes no back
 * button, so one is placed into it once it is drawn: a cell of its own before the title block, which the wrapper lays
 * out as a grid of the button beside the title and description. Marked `data-page-back`, so a phone's header leaves
 * out its own arrow. The skill in a drawer (`skill-drawer.tsx`) has none: the drawer closes.
 */
export default function SkillPageWithBack(): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    let placed: HTMLElement | null = null;
    const place = () => {
      const block = root.querySelector<HTMLElement>('header > div:first-child');
      if (!block || (placed && block.contains(placed))) return;
      placed?.remove();
      placed = document.createElement('div');
      placed.dataset.pageBack = '';
      placed.className = '-ml-2 flex h-9 shrink-0 items-center';
      block.prepend(placed);
      setSlot(placed);
    };
    place();
    // The heading is drawn once the skill has loaded, and again after a failed load is retried.
    const observer = new MutationObserver(place);
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      placed?.remove();
    };
  }, []);
  return (
    <div
      ref={ref}
      className='contents [&_header>div:first-child:has(>[data-page-back])]:grid [&_header>div:first-child:has(>[data-page-back])]:grid-cols-[auto_minmax(0,1fr)] [&_header>div:first-child:has(>[data-page-back])]:gap-x-2 [&_header>div:first-child>:not([data-page-back])]:col-start-2'
    >
      <Suspense fallback={null}>
        <SkillPage />
      </Suspense>
      {slot ? createPortal(<BackButton />, slot) : null}
    </div>
  );
}
