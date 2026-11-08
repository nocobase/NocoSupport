import { useTranslation } from '@nocobase/i18n/client';
import { Github } from 'lucide-react';
import type { ReactElement } from 'react';

import { cn } from 'cn';

import type { TaskExternal } from './types.js';

/**
 * Beside a task's number, the integration it comes from: its mark, named on hover and to a screen reader. Nothing for a
 * task of our own.
 */
export function TaskSource({
  external,
  className,
}: {
  readonly external: TaskExternal | null | undefined;
  readonly className?: string;
}): ReactElement | null {
  const { t } = useTranslation();
  // GitHub is the one platform so far; another adds its mark here.
  if (external?.platform !== 'github') return null;
  const name = t('tasks.external.from', { name: t('navigation.github') });
  return (
    <span
      role='img'
      aria-label={name}
      title={name}
      className={cn('inline-flex shrink-0 text-muted-foreground', className)}
    >
      <Github aria-hidden='true' className='size-3.5' />
    </span>
  );
}
