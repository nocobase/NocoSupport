import { useTranslation } from '@nocobase/i18n/client';
import { RefreshCwIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';

/**
 * The page's one Refresh (guideline R4): an outline icon button, the last of the header's actions (or of a tab's
 * toolbar), whose icon spins while the refresh it started runs. Old data stays on screen meanwhile. `loading` is the
 * block's loading state; the button works out which load is its own.
 */
export function RefreshButton({
  loading,
  onRefresh,
  variant = 'outline',
}: {
  readonly loading: boolean;
  readonly onRefresh: () => void;
  /** Ghost beside a record's title, as its More menu is there. */
  readonly variant?: 'outline' | 'ghost';
}): ReactElement {
  const { t } = useTranslation();
  // Spins only for the refresh this button started (guideline R4): requested on the click, running once the block
  // reports loading, done when it stops. Other reloads (typing, paging, polling) keep the toolbar's spinner only.
  const [phase, setPhase] = useState<'idle' | 'requested' | 'running'>('idle');
  if (phase === 'requested' && loading) setPhase('running');
  if (phase === 'running' && !loading) setPhase('idle');
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant={variant}
            size={variant === 'ghost' ? 'icon-sm' : 'icon'}
            aria-label={t('actions.refresh')}
            onClick={() => {
              setPhase('requested');
              onRefresh();
            }}
          />
        }
      >
        <RefreshCwIcon className={cn(phase !== 'idle' && 'animate-spin')} />
      </TooltipTrigger>
      <TooltipContent>{t('actions.refresh')}</TooltipContent>
    </Tooltip>
  );
}
