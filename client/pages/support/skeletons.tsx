import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { Skeleton } from '#components/ui/skeleton';

/** A list's first load: rows shaped like the table's (guideline S1). */
export function TableSkeleton({
  rows = 5,
}: {
  readonly rows?: number;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div
      role='status'
      aria-label={t('status.loading')}
      className='overflow-hidden rounded-lg border'
    >
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className='flex items-center gap-4 border-b px-4 py-3 last:border-b-0'
        >
          <Skeleton className='h-4 w-40' />
          <Skeleton className='h-4 w-24' />
          <Skeleton className='h-5 w-16 rounded-full' />
          <Skeleton className='ml-auto h-4 w-28' />
        </div>
      ))}
    </div>
  );
}

/** A record's particulars while they load: "label — value" rows (guideline S1). */
export function DetailSkeleton({
  rows = 6,
}: {
  readonly rows?: number;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div
      role='status'
      aria-label={t('status.loading')}
      className='grid grid-cols-[6rem_1fr] gap-x-3 gap-y-4'
    >
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className='contents'>
          <Skeleton className='h-4 w-16' />
          <Skeleton className='h-4 w-full max-w-48' />
        </div>
      ))}
    </div>
  );
}

/** A form while the record it edits loads: a label and a control per field. */
export function FormSkeleton({
  fields = 3,
}: {
  readonly fields?: number;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div
      role='status'
      aria-label={t('status.loading')}
      className='flex flex-col gap-5'
    >
      {Array.from({ length: fields }, (_, index) => (
        <div key={index} className='flex flex-col gap-2'>
          <Skeleton className='h-4 w-16' />
          <Skeleton className='h-8 w-full' />
        </div>
      ))}
    </div>
  );
}
