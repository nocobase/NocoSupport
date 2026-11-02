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

import { FilterSelect } from '../tickets/filter-select.js';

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

/**
 * The status filter: To do is the default and stays out of the URL; All statuses is `status=all`. FilterSelect's own `all`
 * means "no filter", so All statuses travels as `any` inside the control.
 */
export function StatusFilter({
  value,
  onChange,
  id = 'tasks-filter-status',
}: {
  readonly value: string | undefined;
  readonly onChange: (value: string | null) => void;
  readonly id?: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <FilterSelect
      id={id}
      value={value === 'all' ? 'any' : value}
      allLabel={t('tasks.status.todo')}
      groups={[
        {
          options: [
            { value: 'done', label: t('tasks.status.done') },
            { value: 'cancelled', label: t('tasks.status.cancelled') },
            { value: 'any', label: t('tasks.status.all') },
          ],
        },
      ]}
      onChange={(next) => onChange(next === 'any' ? 'all' : next)}
      aria-label={t('tasks.status.label')}
    />
  );
}
