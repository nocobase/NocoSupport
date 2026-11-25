import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, type ReactNode, useEffect } from 'react';

import { BrandWatermark } from '#components/brand-watermark';

import { AppBrand } from '../../layouts/components/app-brand.js';
import { LayoutHeader } from '../../layouts/components/layout-header.js';

/**
 * The help center's frame, for anyone with no account: the brand and the help center's name in a header, and the
 * brand's corner gradient behind the page, as the portal has it.
 */
export function HelpShell({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  useEffect(() => {
    document.title = t('helpCenter.title');
  }, [t]);
  return (
    <div className='flex min-h-svh flex-col bg-background'>
      <LayoutHeader className='sticky top-0 z-40 gap-3'>
        <div className='flex min-w-0 items-center gap-3'>
          <AppBrand to='/help' />
          <span aria-hidden='true' className='h-4 w-px shrink-0 bg-border' />
          <span className='truncate text-sm font-medium'>
            {t('helpCenter.title')}
          </span>
        </div>
      </LayoutHeader>
      <main className='app-brand-surface relative isolate min-w-0 flex-1'>
        <BrandWatermark className='-z-10' />
        <div className='mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14'>
          {children}
        </div>
      </main>
    </div>
  );
}
