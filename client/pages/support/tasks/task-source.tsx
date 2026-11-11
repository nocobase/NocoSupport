import { useTranslation } from '@nocobase/i18n/client';
import { Github } from 'lucide-react';
import type { ReactElement } from 'react';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';

import {
  JiraColorMark,
  LinearColorMark,
  NocoStudioMark,
} from '../integrations/marks.js';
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
    return <LinearColorMark aria-hidden='true' className={className} />;
  if (platform === 'jira')
    return <JiraColorMark aria-hidden='true' className={className} />;
  if (platform === 'studio')
    return <NocoStudioMark aria-hidden='true' className={className} />;
  if (platform === 'github')
    return <Github aria-hidden='true' className={className} />;
  return null;
}

/**
 * Beside a task's number, the integration it comes from: its mark, saying under the pointer (and to a screen reader)
 * which platform it is and that the platform says the task's title, description and status. Over a row's link, as the
 * row's checkbox is, so the pointer reaches it. Nothing for a task of our own.
 */
export function TaskSource({
  external,
  className,
  markClassName = 'size-3.5',
}: {
  readonly external: TaskExternal | null | undefined;
  readonly className?: string;
  /** The mark's size, such as in a title. */
  readonly markClassName?: string;
}): ReactElement | null {
  const { t } = useTranslation();
  const copy = usePlatformCopy(external?.platform);
  if (!external || !isTaskPlatform(external.platform)) return null;
  const name = t('tasks.external.from', { name: copy.name });
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            role='img'
            aria-label={`${name} · ${copy.followsHint}`}
            className={cn(
              'relative z-10 inline-flex shrink-0 text-muted-foreground',
              className,
            )}
          />
        }
      >
        <PlatformMark platform={external.platform} className={markClassName} />
      </TooltipTrigger>
      <TooltipContent className='max-w-72'>
        <span className='flex flex-col gap-0.5'>
          <span className='font-medium'>{name}</span>
          <span>{copy.followsHint}</span>
        </span>
      </TooltipContent>
    </Tooltip>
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
