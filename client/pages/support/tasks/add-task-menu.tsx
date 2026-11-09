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
import type { TaskExternalPlatform } from './types.js';

/** What a task added from GitHub does: follow an issue or pull request there, or open a new issue. */
export type GithubMode = 'follow' | 'open';

/** How the new-task dialog is told which GitHub dialog to be: router state, so it never stays in the address. */
export interface NewTaskState {
  readonly github?: GithubMode;
}

/** The platforms planned on the Integrations page, shown here as they are there: coming soon. */
const PLANNED: readonly {
  readonly key: string;
  readonly mark: ComponentType<{ className?: string }>;
}[] = [
  { key: 'linear', mark: LinearMark },
  { key: 'jira', mark: JiraMark },
  { key: 'feishuProject', mark: FeishuProjectMark },
  { key: 'nocoStudio', mark: NocoStudioMark },
];

/** Whether GitHub is connected, for whoever may create a task: until it is known, it is not offered. */
function useGithubConnected(active: boolean): boolean {
  const platforms = useListData<{ data: readonly TaskExternalPlatform[] }>(
    'taskExternalPlatforms',
    { active },
  );
  return (
    platforms.data?.data.some((platform) => platform.platform === 'github') ??
    false
  );
}

/** The integrations a task can be added from, as menu items: GitHub when connected, and the planned ones greyed. */
function IntegrationItems({
  github,
  onGithub,
}: {
  readonly github: boolean;
  readonly onGithub: (mode: GithubMode) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <>
      {github ? (
        // GitHub asks one more thing: an issue or pull request that is there, or a new issue.
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Github />
            {t('navigation.github')}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className='min-w-48'>
            <DropdownMenuItem onClick={() => onGithub('follow')}>
              <LinkIcon />
              {t('tickets.tasks.githubFollow')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onGithub('open')}>
              <PlusIcon />
              {t('tickets.tasks.githubOpen')}
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      ) : (
        <DropdownMenuItem disabled>
          <Github />
          {t('navigation.github')}
          <DropdownMenuShortcut>
            {t('tickets.tasks.notConnected')}
          </DropdownMenuShortcut>
        </DropdownMenuItem>
      )}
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
 * Beside New task at the head of the task list: a task added from an integration. Opens on click or hover; GitHub's
 * choice goes to `onGithub`, which opens the line in place as New task does.
 */
export function FromIntegrationMenu({
  onGithub,
}: {
  readonly onGithub: (mode: GithubMode) => void;
}): ReactElement {
  const { t } = useTranslation();
  const github = useGithubConnected(true);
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
        <IntegrationItems github={github} onGithub={onGithub} />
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
  const github = useGithubConnected(canCreate);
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
                github={github}
                onGithub={(mode) => open('new-task', { github: mode })}
              />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
