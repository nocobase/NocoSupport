import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

interface Change {
  readonly field: string;
  readonly from?: unknown;
  readonly to?: unknown;
}

/**
 * A history line that a title changed (on a ticket or a task): the line says only that, as the title it now has is
 * above it, and the old and the new titles show under the pointer. Anything else is the line as it is.
 */
export function TitleChange({
  action,
  changes,
  children,
}: {
  readonly action: string | null | undefined;
  readonly changes: readonly Change[] | null | undefined;
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const title =
    action === 'titleChanged'
      ? (changes ?? []).find((item) => item.field === 'title')
      : undefined;
  if (!title || typeof title.to !== 'string') return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className='cursor-default underline decoration-muted-foreground/40 decoration-dotted underline-offset-4' />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent className='max-w-96'>
        <span className='flex flex-col gap-1'>
          {typeof title.from === 'string' && title.from ? (
            <span>
              {t('tickets.activity.titleFrom', { title: title.from })}
            </span>
          ) : null}
          <span>{t('tickets.activity.titleTo', { title: title.to })}</span>
        </span>
      </TooltipContent>
    </Tooltip>
  );
}
