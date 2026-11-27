import { useTranslation } from '@nocobase/i18n/client';
import { DatabaseIcon, XIcon } from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router';

import { buttonVariants, Button } from '#components/ui/button';
import { Progress } from '#components/ui/progress';
import { useListData } from '#hooks/use-list-data';
import { useSettledCan } from '#hooks/use-settled-can';
import { AppLayoutBannerContext } from '../../../layouts/app-layout-banner.js';

import { onDemoDataChange } from './events.js';

import type { DemoStatus } from './index.js';

import { cn } from 'cn';

/** Dismissed in this browser only: blocked or cleared storage only means the banner shows again. */
const DISMISSED_KEY = 'nocosupport:demo-banner-dismissed';
/** How often a running import is asked about, as NocoCRM's banner asks. */
const POLL_MS = 1000;
const PAGE = '/settings/demo-data';

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * The notice above every staff page that offers the demo dataset (`.agents/rules/demo-data.md`), like NocoCRM's: shown
 * only to whoever may import it (`support.demoData` / `update`) while none is imported, linking to Settings → Demo
 * data. It goes away by itself once an import is done; dismissed, it stays away in this browser. While an import runs
 * it shows how far it has got instead, dismissed or not. The Demo data page shows it too.
 */
export function DemoDataBanner(): ReactElement | null {
  const { t } = useTranslation();
  // Settled: the import itself changes the administrator's permissions, and the banner must not drop out meanwhile.
  const { can } = useSettledCan({
    resource: { type: 'settings', id: 'support.demoData' },
    action: 'update',
  });
  const [dismissed, setDismissed] = useState(readDismissed);
  const request = useListData<{ data: DemoStatus }>('demoData', {
    keepPreviousData: true,
    active: can,
  });
  const demo = request.data?.data;
  const running = demo?.status === 'importing';
  const { reload } = request;

  // An import or removal started on the Demo data page shows here at once.
  useEffect(() => onDemoDataChange(reload), [reload]);

  // Asked again a moment after each answer, as the Demo data page asks: on a fixed interval a read slower than it, as
  // they are while the import keeps the server busy, was cancelled by the next before it answered, and the banner
  // stood still while the page moved on.
  const waiting = request.loading;
  useEffect(() => {
    if (!running || waiting) return;
    const timer = window.setTimeout(reload, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [reload, running, waiting]);

  if (!can || !demo) return null;
  if (!running && (demo.status !== 'none' || dismissed)) return null;

  const dismiss = (): void => {
    try {
      localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // Storage unavailable: hidden until the page is loaded again.
    }
    setDismissed(true);
  };

  return (
    <div
      role='status'
      className='flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-primary/8 px-4 py-2 text-sm text-foreground sm:px-6'
    >
      <DatabaseIcon aria-hidden className='size-4 shrink-0 text-primary' />
      {/* The text keeps a readable width; on a narrow screen the controls move to a row of their own. */}
      <p className='min-w-0 flex-1 basis-56'>
        {running ? t('demoData.banner.importing') : t('demoData.banner.offer')}
      </p>
      {running ? (
        <div className='ml-auto flex shrink-0 items-center gap-3'>
          <Progress
            value={Math.round(demo.progress)}
            aria-label={t('demoData.banner.importing')}
            className='w-40 sm:w-56 [&_[data-slot=progress-track]]:bg-primary/15'
          />
          <span className='w-9 shrink-0 text-right text-xs text-muted-foreground tabular-nums'>
            {Math.round(demo.progress)}%
          </span>
        </div>
      ) : (
        <div className='ml-auto flex shrink-0 items-center gap-3'>
          <Link
            to={PAGE}
            className={cn(buttonVariants({ size: 'sm' }), 'shrink-0')}
          >
            {t('demoData.banner.open')}
          </Link>
          <Button
            variant='ghost'
            size='icon-sm'
            className='shrink-0 text-muted-foreground'
            aria-label={t('demoData.banner.dismiss')}
            onClick={dismiss}
          >
            <XIcon />
          </Button>
        </div>
      )}
    </div>
  );
}

/** Route element above the staff layout that gives it the banner (`client/routing/app-router.tsx`). */
export function DemoDataBannerProvider(): ReactElement {
  return (
    <AppLayoutBannerContext.Provider value={<DemoDataBanner />}>
      <Outlet />
    </AppLayoutBannerContext.Provider>
  );
}
