import { useTranslation } from '@nocobase/i18n/client';
import { ArrowLeftIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Link, type To, useNavigate, useResolvedPath } from 'react-router';

import { buttonVariants } from '#components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { useRouteSearches } from '../routing/route-context.js';
import { stepsBackOutOf } from '../routing/history-trail.js';

import { cn } from 'cn';

export interface BackButtonProps {
  /**
   * Where it leads when there is no earlier page to return to — the page was opened directly. Defaults to the parent
   * route with its last visited query; an explicit destination is kept unchanged.
   */
  readonly to?: To;
  /** The accessible name and tooltip, "Back" by default. */
  readonly children?: ReactNode;
  readonly className?: string;
}

/**
 * The way back from a page that sits below another one: a covering child page, a record's own page, a form too long
 * for a dialog. Give it to `PageHeader` as `back`, which places it to the left of the title.
 *
 * Application change (`.agents/rules/shell.md`, "Back button"): the template places this link above the heading and
 * sends it to the parent route. This application places it beside the title, as an icon button, and returns to the
 * page the person actually came from — the nearest earlier history entry outside this page, its tabs and overlays —
 * the way the browser's Back would, without stopping at each tab switched on the way. Opened directly, with no such
 * entry, it goes to `to` (the parent route by default) and replaces the history entry, as it always did.
 */
export function BackButton({
  children,
  className,
  to,
}: BackButtonProps = {}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const page = useResolvedPath('.');
  const parent = useResolvedPath('..');
  const searches = useRouteSearches();
  const label = children ?? t('navigation.back', { defaultValue: 'Back' });

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          // A link, since going back is navigation, styled as a ghost icon button.
          <Link
            replace
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'icon' }),
              className,
            )}
            aria-label={typeof label === 'string' ? label : undefined}
            to={
              to ?? {
                pathname: '..',
                search:
                  searches.get(parent.pathname.replace(/\/+$/u, '') || '/') ??
                  '',
              }
            }
            onClick={(event) => {
              if (
                event.defaultPrevented ||
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              )
                return;
              const steps = stepsBackOutOf(page.pathname);
              if (steps === null) return;
              event.preventDefault();
              void navigate(steps);
            }}
          />
        }
      >
        <ArrowLeftIcon />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
