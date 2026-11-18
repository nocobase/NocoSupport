import { useTranslation } from '@nocobase/i18n/client';
import { BookIcon, PlusIcon, XIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';

import type { GithubRepository } from './remembered-repositories.js';
import { RepoField } from './repo-field.js';

/** A repository the agents may read, as saved: whether the token read its contents then. Unsaved ones say nothing yet. */
export interface AgentRepo {
  readonly fullName: string;
  readonly contents?: boolean;
}

/** As the server keeps them. */
export const MOST_AGENT_REPOS = 10;

const isRepo = (value: string): boolean =>
  /^[\w.-]+\/[\w.-]+$/u.test(value.trim());

/**
 * The repositories the assistant and investigations may read on GitHub, chosen apart from the default repository: a
 * list with a field to add one, picked from the token's repositories or typed. One whose contents the saved token could
 * not read says so, since its releases, commits and code are then out of reach.
 */
export function AgentReposField({
  id,
  value,
  onChange,
  disabled,
  invalid,
  options,
}: {
  readonly id: string;
  readonly value: readonly AgentRepo[];
  readonly onChange: (value: readonly AgentRepo[]) => void;
  readonly disabled?: boolean;
  readonly invalid?: boolean;
  readonly options: readonly GithubRepository[];
}): ReactElement {
  const { t } = useTranslation();
  const [adding, setAdding] = useState('');
  // A fresh field after each addition, so its list does not open again on the emptied name.
  const [round, setRound] = useState(0);
  const full = value.length >= MOST_AGENT_REPOS;
  const listed = (name: string) =>
    value.some((repo) => repo.fullName.toLowerCase() === name.toLowerCase());
  const add = () => {
    const name = adding.trim();
    if (!isRepo(name) || full) return;
    if (!listed(name)) onChange([...value, { fullName: name }]);
    setAdding('');
    setRound((n) => n + 1);
  };
  return (
    <div className='flex flex-col gap-2'>
      {value.length ? (
        <ul className='flex flex-col divide-y rounded-md border'>
          {value.map((repo) => (
            <li
              key={repo.fullName}
              className='flex flex-col gap-1 px-3 py-2 text-sm'
            >
              <div className='flex items-center gap-2'>
                <BookIcon className='size-4 shrink-0 text-muted-foreground' />
                <span className='min-w-0 flex-1 truncate'>{repo.fullName}</span>
                {repo.contents === false ? (
                  <StatusBadge size='sm' tone='warning'>
                    {t('github.agentRepoNoContents')}
                  </StatusBadge>
                ) : null}
                {disabled ? null : (
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon-xs'
                    aria-label={t('github.agentRepoRemove', {
                      name: repo.fullName,
                    })}
                    onClick={() =>
                      onChange(value.filter((one) => one !== repo))
                    }
                  >
                    <XIcon />
                  </Button>
                )}
              </div>
              {repo.contents === false ? (
                <p className='text-xs text-muted-foreground'>
                  {t('github.agentRepoNoContentsHint')}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className='text-sm text-muted-foreground'>
          {t('github.agentReposNone')}
        </p>
      )}
      {disabled ? null : (
        <div className='flex items-start gap-2'>
          <div className='min-w-0 flex-1'>
            <RepoField
              key={round}
              id={id}
              value={adding}
              placeholder='owner/repository'
              invalid={invalid}
              disabled={full}
              options={options.filter((repo) => !listed(repo.fullName))}
              unlistedHint={null}
              onChange={setAdding}
            />
          </div>
          <Button
            type='button'
            variant='outline'
            disabled={full || !isRepo(adding) || listed(adding.trim())}
            onClick={add}
          >
            <PlusIcon data-icon='inline-start' />
            {t('github.agentRepoAdd')}
          </Button>
        </div>
      )}
      {full && !disabled ? (
        <p className='text-xs text-muted-foreground'>
          {t('github.agentReposFull', { count: MOST_AGENT_REPOS })}
        </p>
      ) : null}
    </div>
  );
}
