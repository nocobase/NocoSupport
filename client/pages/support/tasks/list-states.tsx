import { useTranslation } from '@nocobase/i18n/client';
import { SquareCheckBigIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { Button } from '#components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';

/** An empty list or view, with the icon every task list shares (guideline S2). */
export function TasksEmpty({
  title,
  description,
  action,
}: {
  readonly title: string;
  readonly description: string;
  readonly action?: ReactNode;
}): ReactElement {
  return (
    <Empty className='min-h-48 border border-dashed'>
      <EmptyHeader>
        <EmptyMedia variant='icon'>
          <SquareCheckBigIcon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}

/** The table's "nothing matches" line with Clear filters (guideline S3). */
export function TasksNoResults({
  onClear,
}: {
  readonly onClear: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className='flex flex-col items-center gap-2'>
      <span>{t('tasks.noResults')}</span>
      <Button variant='link' size='sm' onClick={onClear}>
        {t('support.filters.clear')}
      </Button>
    </div>
  );
}
