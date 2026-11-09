import { useTranslation } from '@nocobase/i18n/client';
import { BookIcon, CheckIcon, ChevronDownIcon, LockIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '#components/ui/input-group';
import { useListData } from '#hooks/use-list-data';

interface GithubRepository {
  readonly fullName: string;
  readonly private: boolean;
}

/**
 * Where a new GitHub issue goes: typed as `owner/repository`, or picked from the repositories the saved token can read
 * that take issues, so a name is not misspelt. Whether one takes a new issue only opening one tells; one typed that is
 * not among them is less likely to, which a line under the field says.
 */
export function RepoField({
  id,
  value,
  onChange,
  invalid,
  disabled,
  placeholder,
  ariaLabel,
  required,
  className,
}: {
  readonly id: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly invalid?: boolean;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  /** For a field whose label is not on the page. */
  readonly ariaLabel?: string;
  readonly required?: boolean;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const repos = useListData<{ data: readonly GithubRepository[] }>(
    'taskGithubRepositories',
    { active: !disabled },
  );
  const listed = repos.data?.data ?? [];
  const typed = value.trim().toLowerCase();
  // Only said once the list is known and has something: GitHub away, or nothing listed, says nothing either way.
  const unlisted =
    listed.length > 0 &&
    typed.includes('/') &&
    !listed.some((repo) => repo.fullName.toLowerCase() === typed);
  return (
    <div className='flex flex-col gap-1'>
      <InputGroup className={className} data-disabled={disabled || undefined}>
        <InputGroupInput
          id={id}
          value={value}
          autoComplete='off'
          disabled={disabled}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        {listed.length > 0 && !disabled ? (
          <InputGroupAddon align='inline-end'>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <InputGroupButton
                    size='icon-xs'
                    aria-label={t('github.pickRepo')}
                  />
                }
              >
                <ChevronDownIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end' className='w-auto min-w-56'>
                {listed.map((repo) => (
                  <DropdownMenuItem
                    key={repo.fullName}
                    onClick={() => onChange(repo.fullName)}
                  >
                    {repo.private ? <LockIcon /> : <BookIcon />}
                    {repo.fullName}
                    {repo.fullName.toLowerCase() === typed ? (
                      <CheckIcon className='ml-auto' />
                    ) : null}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
      {unlisted && !invalid ? (
        <p className='text-xs text-muted-foreground'>
          {t('github.repoUnlisted')}
        </p>
      ) : null}
    </div>
  );
}
