import { useTranslation } from '@nocobase/i18n/client';
import { BlocksIcon, Github, LinkIcon, PlusIcon } from 'lucide-react';
import type { ComponentType, ReactElement } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { useListData } from '#hooks/use-list-data';

import {
  FeishuProjectMark,
  JiraMark,
  LinearMark,
  NocoStudioMark,
} from '../integrations/marks.js';
import {
  TASK_PLATFORMS,
  type TaskPlatform,
  usePlatformCopy,
} from './platform-copy.js';
import type { TaskExternalPlatform } from './types.js';

/** What a task added from an integration does: follow an issue that is there, or open a new one. */
export type ExternalMode = 'follow' | 'open';
/** GitHub's, as it was first named. */
export type GithubMode = ExternalMode;

/**
 * How the new-task dialog is told which integration dialog to be: router state, so it never stays in the address.
 * Without a platform it is GitHub's, as the first was.
 */
export interface NewTaskState {
  readonly mode?: ExternalMode;
  readonly platform?: TaskPlatform;
}

/** Each platform's mark in menus. */
const MARKS: Readonly<
  Record<TaskPlatform, ComponentType<{ className?: string }>>
> = {
  github: Github,
  linear: LinearMark,
};

/** The platforms planned on the Integrations page, shown here as they are there: coming soon. */
const PLANNED: readonly {
  readonly key: string;
  readonly mark: ComponentType<{ className?: string }>;
}[] = [
  { key: 'jira', mark: JiraMark },
  { key: 'feishuProject', mark: FeishuProjectMark },
  { key: 'nocoStudio', mark: NocoStudioMark },
];

/** Which platforms are connected, for whoever may create a task: until it is known, none is offered. */
function useConnectedPlatforms(active: boolean): ReadonlySet<string> {
  const platforms = useListData<{ data: readonly TaskExternalPlatform[] }>(
    'taskExternalPlatforms',
    { active },
  );
  return new Set(
    (platforms.data?.data ?? []).map((platform) => platform.platform),
  );
}

/** One platform's item: what to do there when it is connected, else greyed as not connected. */
function PlatformItem({
  platform,
  connected,
  onPick,
}: {
  readonly platform: TaskPlatform;
  readonly connected: boolean;
  readonly onPick: (platform: TaskPlatform, mode: ExternalMode) => void;
}): ReactElement {
  const { t } = useTranslation();
  const copy = usePlatformCopy(platform);
  const Mark = MARKS[platform];
  if (!connected)
    return (
      <DropdownMenuItem disabled>
        <Mark className='size-4' />
        {copy.name}
        <DropdownMenuShortcut>
          {t('tickets.tasks.notConnected')}
        </DropdownMenuShortcut>
      </DropdownMenuItem>
    );
  // It asks one more thing: an issue that is there, or a new issue.
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Mark className='size-4' />
        {copy.name}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className='min-w-48'>
        <DropdownMenuItem onClick={() => onPick(platform, 'follow')}>
          <LinkIcon />
          {copy.followItem}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onPick(platform, 'open')}>
          <PlusIcon />
          {copy.openItem}
        </DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** The integrations a task can be added from, as menu items: the connected ones, and the planned ones greyed. */
function IntegrationItems({
  connected,
  onPick,
}: {
  readonly connected: ReadonlySet<string>;
  readonly onPick: (platform: TaskPlatform, mode: ExternalMode) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <>
      {TASK_PLATFORMS.map((platform) => (
        <PlatformItem
          key={platform}
          platform={platform}
          connected={connected.has(platform)}
          onPick={onPick}
        />
      ))}
      {PLANNED.map(({ key, mark: Mark }) => (
        <DropdownMenuItem key={key} disabled>
          <Mark className='size-4' />
          {t(`integrations.${key}.name`)}
          <DropdownMenuShortcut>
            {t('integrations.comingSoon')}
          </DropdownMenuShortcut>
        </DropdownMenuItem>
      ))}
    </>
  );
}

/**
 * Beside New task at the head of the task list: a task added from an integration. Opens on click or hover; the choice
 * goes to `onPick`, which opens the line in place as New task does.
 */
export function FromIntegrationMenu({
  onPick,
}: {
  readonly onPick: (platform: TaskPlatform, mode: ExternalMode) => void;
}): ReactElement {
  const { t } = useTranslation();
  const connected = useConnectedPlatforms(true);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        openOnHover
        render={
          <Button
            variant='ghost'
            className='font-normal text-muted-foreground hover:bg-tint aria-expanded:bg-tint'
          />
        }
      >
        <BlocksIcon data-icon='inline-start' />
        {t('tickets.tasks.fromIntegration')}
      </DropdownMenuTrigger>
      <DropdownMenuContent align='start' className='w-auto min-w-48'>
        <IntegrationItems connected={connected} onPick={onPick} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * A ticket's one way to add a task (design §3.3): write a new one, link one that exists, or have one follow an issue on
 * a connected integration. Opens on click or hover; each choice opens its dialog under the ticket.
 */
export function AddTaskMenu({
  canCreate,
  canLink,
}: {
  readonly canCreate: boolean;
  readonly canLink: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const connected = useConnectedPlatforms(canCreate);
  const open = (pathname: string, state?: NewTaskState): void => {
    void navigate({ pathname, search: location.search }, { state });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        openOnHover
        render={
          <Button
            id='ticket-tasks-add'
            variant='ghost'
            size='xs'
            className='text-muted-foreground aria-expanded:bg-tint'
          />
        }
      >
        <PlusIcon data-icon='inline-start' />
        {t('tickets.tasks.add')}
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-auto min-w-44'>
        {canCreate ? (
          <DropdownMenuItem onClick={() => open('new-task')}>
            <PlusIcon />
            {t('tickets.tasks.new')}
          </DropdownMenuItem>
        ) : null}
        {canLink ? (
          <DropdownMenuItem onClick={() => open('link-task')}>
            <LinkIcon />
            {t('tickets.tasks.link')}
          </DropdownMenuItem>
        ) : null}
        {/* Last: following an integration's issue is the rarer way in. */}
        {canCreate ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <BlocksIcon />
              {t('tickets.tasks.fromIntegration')}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className='min-w-48'>
              <IntegrationItems
                connected={connected}
                onPick={(platform, mode) =>
                  open('new-task', { platform, mode })
                }
              />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
