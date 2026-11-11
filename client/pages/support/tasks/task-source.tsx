import { useTranslation } from '@nocobase/i18n/client';
import { Github } from 'lucide-react';
import type { ReactElement } from 'react';

import { cn } from 'cn';

import { JiraMark, LinearMark, NocoStudioMark } from '../integrations/marks.js';
import { isTaskPlatform, usePlatformCopy } from './platform-copy.js';
import type { TaskExternal } from './types.js';

/** A platform's mark, as menus and rows draw it. */
export function PlatformMark({
  platform,
  className,
}: {
  readonly platform: string;
  readonly className?: string;
}): ReactElement | null {
  if (platform === 'linear')
    return <LinearMark aria-hidden='true' className={className} />;
  if (platform === 'jira')
    return <JiraMark aria-hidden='true' className={className} />;
  if (platform === 'studio')
    return <NocoStudioMark aria-hidden='true' className={className} />;
  if (platform === 'github')
    return <Github aria-hidden='true' className={className} />;
  return null;
}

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
  if (!external || !isTaskPlatform(external.platform)) return null;
  const name = t('tasks.external.from', {
    name: t(`navigation.${external.platform}`),
  });
  return (
    <span
      role='img'
      aria-label={name}
      title={name}
      className={cn('inline-flex shrink-0 text-muted-foreground', className)}
    >
      <PlatformMark platform={external.platform} className='size-3.5' />
    </span>
  );
}

/**
 * What a task on another platform says of its done state on hover: that the platform completes it, or, when its issue
 * cannot be read, why. In the platform's own words.
 */
export function ExternalStatusText({
  external,
  failedOnly = false,
}: {
  readonly external: TaskExternal;
  /** Only the failure, for where the platform's part needs no saying. */
  readonly failedOnly?: boolean;
}): ReactElement | null {
  const copy = usePlatformCopy(external.platform);
  if (external.syncStatus === 'failed') return <>{copy.failed}</>;
  return failedOnly ? null : <>{copy.statusFrom}</>;
}
