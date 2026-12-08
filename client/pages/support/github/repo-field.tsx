import { Autocomplete } from '@base-ui/react';
import { useTranslation } from '@nocobase/i18n/client';
import { BookIcon, CheckIcon, ChevronDownIcon, LockIcon } from 'lucide-react';
import { type ReactElement, useEffect, useRef, useState } from 'react';

import { ComboboxContent, ComboboxList } from '#components/ui/combobox';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '#components/ui/input-group';
import { useListData } from '#hooks/use-list-data';

import {
  type GithubRepository,
  useRememberedRepositories,
} from './remembered-repositories.js';

// The look of the application's combobox item; Autocomplete has its own item part, so the shared one cannot be used.
const ITEM_CLASS =
  "relative flex w-full whitespace-nowrap cursor-default items-center gap-2 rounded-md py-1 pr-8 pl-1.5 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

/**
 * Where a new GitHub issue goes: typed as `owner/repository`, or picked from the repositories the saved token can read
 * that take issues, so a name is not misspelt. The list opens whole as the field is clicked and narrows as one types; the
 * value stays free text, as Base UI's Autocomplete keeps it, rather than a choice a combobox would hold. Whether one
 * takes a new issue only opening one tells; one typed that is not among them is less likely to, which a line under the
 * field says.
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
  options,
  platform = 'github',
  unlistedHint,
  pickOnly,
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
  /** The list to offer, when its owner reads it some other way, as settings do with a token not saved yet. */
  readonly options?: readonly GithubRepository[];
  /** Whose containers to offer: GitHub's repositories, Linear's teams by name, Studio's projects. */
  readonly platform?: string;
  /** What to say under a name typed that is not listed; null says nothing. Left out, that a new issue may be refused. */
  readonly unlistedHint?: string | null;
  /** Fill an empty field with the list's one entry, when the list holds only one: there is nothing else to choose. */
  readonly pickOnly?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const source =
    platform === 'github'
      ? 'taskGithubRepositories'
      : `taskExternalContainers?platform=${encodeURIComponent(platform)}`;
  const repos = useListData<{ data: readonly GithubRepository[] }>(source, {
    active: !disabled && !options,
  });
  const fetched = useRememberedRepositories(source, repos.data?.data);
  const listed = options ?? fetched;
  // Once only: a field the person empties afterwards stays empty.
  const pickedRef = useRef(false);
  const only = pickOnly && listed.length === 1 ? listed[0].fullName : null;
  useEffect(() => {
    if (!only || pickedRef.current) return;
    pickedRef.current = true;
    if (!value.trim()) onChange(only);
  }, [only, value, onChange]);
  // A NocoBase Studio project is known by a long id that means nothing to read: the field shows and takes its name,
  // and the value it hands on is the id behind the name picked.
  const byName = platform === 'studio';
  const nameOf = (repo: GithubRepository): string =>
    byName ? (repo.name ?? repo.fullName) : repo.fullName;
  const shownValue = byName
    ? (listed.find((repo) => repo.fullName === value.trim())?.name ?? value)
    : value;
  const typed = shownValue.trim().toLowerCase();
  const chosen = listed.find((repo) => nameOf(repo).toLowerCase() === typed);
  const exact = Boolean(chosen);
  // Only said once the list is known and has something: GitHub away, or nothing listed, says nothing either way.
  const unlisted = listed.length > 0 && typed.includes('/') && !exact;
  const offered = listed.length > 0 && !disabled;
  // The list narrows by what is typed once it is open. Until then it is whole, whatever the field already holds: a
  // name already chosen, so another can be picked without clearing it first, or one the list does not have, as the
  // repository of the connection before when another token is typed, which would otherwise match nothing and leave
  // the field looking as if no repository had been read.
  const [open, setOpen] = useState(false);
  const [edited, setEdited] = useState(false);
  const shown =
    exact || !edited
      ? listed
      : listed.filter((repo) => nameOf(repo).toLowerCase().includes(typed));
  const listOpen = open && shown.length > 0;
  return (
    <div className='flex flex-col gap-1'>
      <Autocomplete.Root
        items={listed}
        value={shownValue}
        onValueChange={(next) => {
          setEdited(true);
          onChange(
            byName
              ? (listed.find((repo) => nameOf(repo) === next)?.fullName ?? next)
              : next,
          );
        }}
        disabled={disabled}
        openOnInputClick={offered}
        // Nothing to suggest leaves the field a plain input rather than an empty list over the form.
        open={listOpen}
        onOpenChange={(next) => {
          setOpen(next);
          // Closed: the next opening starts from the whole list again.
          if (!next) setEdited(false);
        }}
        filteredItems={shown}
        itemToStringValue={nameOf}
      >
        <InputGroup className={className} data-disabled={disabled || undefined}>
          {/* A listed name keeps its mark from the list: private or not. */}
          {chosen ? (
            <InputGroupAddon align='inline-start'>
              {chosen.private ? <LockIcon /> : <BookIcon />}
            </InputGroupAddon>
          ) : null}
          <Autocomplete.Input
            id={id}
            autoComplete='off'
            placeholder={placeholder}
            aria-label={ariaLabel}
            aria-required={required || undefined}
            aria-invalid={invalid || undefined}
            // Base UI empties the field on Escape with no list open; here the name is the value, and Escape is left
            // to close the dialog the field is in.
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !listOpen)
                event.preventBaseUIHandler();
            }}
            render={<InputGroupInput disabled={disabled} />}
          />
          {offered ? (
            <InputGroupAddon align='inline-end'>
              <Autocomplete.Trigger
                aria-label={t('github.pickRepo')}
                render={
                  <InputGroupButton
                    size='icon-xs'
                    variant='ghost'
                    className='data-popup-open:bg-transparent'
                  />
                }
              >
                <ChevronDownIcon className='text-muted-foreground' />
              </Autocomplete.Trigger>
            </InputGroupAddon>
          ) : null}
        </InputGroup>
        {offered ? (
          // As wide as the longest name, so none wraps, within the screen: a narrow field still lists whole names.
          <ComboboxContent
            align='start'
            className='w-max max-w-(--available-width) min-w-(--anchor-width)'
          >
            <ComboboxList>
              {(repo: GithubRepository) => (
                <Autocomplete.Item
                  key={repo.fullName}
                  value={repo}
                  className={ITEM_CLASS}
                >
                  {repo.private ? <LockIcon /> : <BookIcon />}
                  {/* A Linear team reads by its name, its key beside it: the key is what the field takes. */}
                  {repo.name && repo.name !== repo.fullName && !byName ? (
                    <>
                      {repo.name}
                      <span className='text-muted-foreground'>
                        {repo.fullName}
                      </span>
                    </>
                  ) : (
                    nameOf(repo)
                  )}
                  {nameOf(repo).toLowerCase() === typed ? (
                    <span className='pointer-events-none absolute right-2 flex size-4 items-center justify-center'>
                      <CheckIcon />
                    </span>
                  ) : null}
                </Autocomplete.Item>
              )}
            </ComboboxList>
          </ComboboxContent>
        ) : null}
      </Autocomplete.Root>
      {unlisted && !invalid && unlistedHint !== null ? (
        <p className='text-xs text-muted-foreground'>
          {unlistedHint ?? t('github.repoUnlisted')}
        </p>
      ) : null}
    </div>
  );
}
