import { useTranslation } from '@nocobase/i18n/client';
import { FunnelIcon, XIcon } from 'lucide-react';
import {
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { cn } from 'cn';
import { Hint } from '#components/hint';

/** One value a list filters by. */
export interface FilterOption {
  readonly value: string;
  readonly label: string;
  /** A muted second line under the label in the menu (a mailbox's address); the applied chip shows the label alone. */
  readonly description?: string;
  /** Marks the option where a mark of its own tells it apart faster than its name. */
  readonly icon?: ReactNode;
  /**
   * Narrower values under this one, a level further in the menu (a channel's chat groups): the option itself is then
   * that level's first item, named `allLabel`, and a narrower value's chip wears this option's mark.
   */
  readonly children?: readonly FilterOption[];
  readonly allLabel?: string;
}

/** The option a value is, at either level, with the mark its chip wears. */
function findOption(
  options: readonly FilterOption[],
  value: string | null,
): FilterOption | undefined {
  for (const option of options) {
    if (option.value === value) return option;
    const child = option.children?.find((item) => item.value === value);
    if (child) return { ...child, icon: child.icon ?? option.icon };
  }
  return undefined;
}

/** One thing a list filters by, such as a company's type. */
export interface FilterDimension {
  readonly key: string;
  readonly label: string;
  readonly options: readonly FilterOption[];
  /** The value applied, or null. */
  readonly value: string | null;
  /** The applied value's label when it is not among `options` (a person beyond the first page). */
  readonly valueLabel?: string;
  readonly onChange: (value: string | null) => void;
  /** A search box at the top of the values, for a long list (companies) the caller narrows as it is typed. */
  readonly search?: {
    readonly value: string;
    readonly onChange: (value: string) => void;
    readonly placeholder: string;
  };
}

/** The list's own keyword, typed in a box at the top of the menu and shown as a chip once applied. */
export interface FilterKeyword {
  /** The term in effect, for the chip. */
  readonly applied: string;
  /** Spread onto the box (useUrlSearch's `inputProps`), which runs ahead of the URL while typing. */
  readonly inputProps: Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'onKeyDown' | 'placeholder'
  >;
  readonly onClear: () => void;
  readonly placeholder: string;
}

// Typed letters stay in a box inside the menu rather than moving the menu's highlight; Escape and the arrows still
// reach the menu, the down arrow going on to the first entry under the box.
function keepTyping(event: KeyboardEvent<HTMLInputElement>): void {
  if (event.key === 'ArrowDown') {
    const item = event.currentTarget
      .closest('[role="menu"]')
      ?.querySelector<HTMLElement>('[role^="menuitem"]');
    if (item) {
      event.preventDefault();
      event.stopPropagation();
      item.focus();
    }
    return;
  }
  if (!['Escape', 'ArrowUp', 'Tab'].includes(event.key))
    event.stopPropagation();
}

/**
 * A list's filters as a menu, like Linear's: a funnel button opens the things the list filters by, each opening its
 * values beside it. The button is the funnel alone, with how many filters are applied on it; the applied filters are
 * chips at the top of the list (`AppliedFiltersBar`), which the page places. The menu ends with Clear filters while any
 * is applied. With a `keyword`, the menu starts with the list's search box, which
 * opens with the caret in it, and `/` opens the menu there, as in Linear and GitHub.
 */
export function FilterMenu({
  triggerRef,
  dimensions,
  keyword,
  onClear,
  compact = false,
  edge = false,
}: {
  readonly triggerRef?: Ref<HTMLButtonElement>;
  readonly dimensions: readonly FilterDimension[];
  readonly keyword?: FilterKeyword;
  readonly onClear: () => void;
  /** For a narrow column: the smaller button, as the other tools beside it. */
  readonly compact?: boolean;
  /** Last at the row's right edge: drawn into the padding by its own, so its icon lines up with the edge. */
  readonly edge?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const keywordRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useImperativeHandle(triggerRef, () => buttonRef.current!, []);
  const applied = dimensions.filter((dimension) => dimension.value);
  // The effects below follow whether there is a box, not the props object each render passes anew.
  const hasKeyword = Boolean(keyword);
  const count = applied.length + (keyword?.applied ? 1 : 0);
  const label = count
    ? t('listToolbar.filtersApplied', { count })
    : t('listToolbar.filters');

  // `/` brings the search box up, unless the reader is typing or a dialog is open.
  useEffect(() => {
    if (!hasKeyword) return;
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey)
        return;
      const target = event.target as HTMLElement | null;
      if (
        target?.closest('input,textarea,select,[contenteditable="true"]') ||
        document.querySelector('[role="dialog"]') ||
        // A list kept mounted out of sight, such as another tab's, leaves the key to the one on screen.
        !buttonRef.current?.isConnected ||
        buttonRef.current.closest('[inert],[hidden]')
      )
        return;
      event.preventDefault();
      setOpen(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [hasKeyword]);

  // The menu opens with the caret in the search box, once the menu has placed its own focus.
  useEffect(() => {
    if (!open || !hasKeyword) return;
    const frame = requestAnimationFrame(() => keywordRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, hasKeyword]);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        ref={buttonRef}
        render={
          <Button
            variant='ghost'
            size={compact ? 'icon-sm' : 'icon'}
            // Under the pointer and while open, the light blue-grey of the navigation and table headers. With filters
            // applied it stays filled, in the chips' grey (the tint is near white on a white page), its count on it,
            // so the list reads as filtered at a glance.
            className={cn(
              'relative hover:bg-tint aria-expanded:bg-tint',
              edge && (compact ? '-mr-1.5' : '-mr-2'),
              count > 0 && 'bg-muted hover:bg-muted aria-expanded:bg-muted',
            )}
            aria-label={label}
            title={label}
          />
        }
      >
        <FunnelIcon />
        {count ? (
          <span
            aria-hidden='true'
            className='absolute -top-0.5 -right-0.5 flex size-3.5 items-center justify-center rounded-full bg-primary text-[0.625rem] leading-none text-primary-foreground tabular-nums'
          >
            {count}
          </span>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align='start' className={keyword ? 'w-56' : 'w-44'}>
        {keyword ? (
          <div className='-mx-1 -mt-1 mb-1 border-b p-1.5'>
            <Input
              ref={keywordRef}
              {...keyword.inputProps}
              onKeyDown={(event) => {
                // Enter takes the term and closes the menu, the list showing what it leaves.
                if (event.key === 'Enter') setOpen(false);
                else keepTyping(event);
              }}
              placeholder={keyword.placeholder}
              aria-label={keyword.placeholder}
              className='h-7'
            />
          </div>
        ) : null}
        <DropdownMenuGroup>
          {dimensions.map((dimension) => (
            <DropdownMenuSub key={dimension.key}>
              <DropdownMenuSubTrigger
                // The arrow keeps close to the value, which takes the free space before it.
                className={
                  dimension.value ? '[&>svg:last-child]:ml-1' : undefined
                }
              >
                {dimension.label}
                {/* What it is set to, quieter, before the arrow: which of the counted filters this is. */}
                {dimension.value ? (
                  <span className='ml-auto max-w-32 truncate pl-3 text-xs text-muted-foreground'>
                    {findOption(dimension.options, dimension.value)?.label ??
                      dimension.valueLabel}
                  </span>
                ) : null}
              </DropdownMenuSubTrigger>
              {/* As wide as its longest value (a company's full name), up to a limit past which a value wraps. */}
              <DropdownMenuSubContent className='max-h-72 w-max max-w-80 min-w-44 overflow-y-auto'>
                {dimension.search ? (
                  <div className='sticky -top-1 z-10 -mx-1 -mt-1 mb-1 border-b bg-popover p-1.5'>
                    <Input
                      value={dimension.search.value}
                      onChange={(event) =>
                        dimension.search?.onChange(event.target.value)
                      }
                      onKeyDown={keepTyping}
                      placeholder={dimension.search.placeholder}
                      aria-label={dimension.search.placeholder}
                      className='h-7'
                    />
                  </div>
                ) : null}
                {dimension.search && dimension.options.length === 0 ? (
                  <p className='px-2 py-1.5 text-sm text-muted-foreground'>
                    {t('support.picker.empty')}
                  </p>
                ) : null}
                <DropdownMenuRadioGroup
                  value={dimension.value ?? ''}
                  // The chosen value, chosen again, takes the filter off.
                  onValueChange={(value: string) =>
                    dimension.onChange(
                      value && value !== dimension.value ? value : null,
                    )
                  }
                >
                  {dimension.options.map((option) =>
                    option.children?.length ? (
                      // A level further: the option itself first, then its narrower values.
                      <DropdownMenuSub key={option.value}>
                        <DropdownMenuSubTrigger>
                          {option.icon}
                          {option.label}
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className='max-h-72 w-max max-w-80 min-w-44 overflow-y-auto'>
                          <DropdownMenuRadioGroup
                            value={dimension.value ?? ''}
                            onValueChange={(value: string) =>
                              dimension.onChange(
                                value && value !== dimension.value
                                  ? value
                                  : null,
                              )
                            }
                          >
                            {[
                              {
                                ...option,
                                label: option.allLabel ?? option.label,
                              },
                              ...option.children,
                            ].map((item) => (
                              <DropdownMenuRadioItem
                                key={item.value}
                                value={item.value}
                              >
                                {item.icon}
                                {item.label}
                              </DropdownMenuRadioItem>
                            ))}
                          </DropdownMenuRadioGroup>
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                    ) : (
                      <DropdownMenuRadioItem
                        key={option.value}
                        value={option.value}
                      >
                        {option.icon}
                        {option.description ? (
                          <span className='flex min-w-0 flex-col'>
                            <span>{option.label}</span>
                            <span className='text-xs break-all text-muted-foreground'>
                              {option.description}
                            </span>
                          </span>
                        ) : (
                          option.label
                        )}
                      </DropdownMenuRadioItem>
                    ),
                  )}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ))}
        </DropdownMenuGroup>
        {count ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onClear}>
              {t('support.filters.clear')}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * At the top of a list, the filters applied to it as chips, each with a button that removes it; nothing while none is.
 */
export function AppliedFiltersBar({
  dimensions,
  keyword,
  className,
}: {
  readonly dimensions: readonly FilterDimension[];
  readonly keyword?: FilterKeyword;
  readonly className?: string;
}): ReactElement | null {
  const applied =
    Boolean(keyword?.applied) ||
    dimensions.some((dimension) => dimension.value);
  if (!applied) return null;
  return (
    <div
      // At the list's top left, where the list's rows start, drawn up toward the header so the page's spacing does not
      // stand a whole gap above them.
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-1.5 -mt-2 sm:-mt-4',
        className,
      )}
    >
      <AppliedFilters dimensions={dimensions} keyword={keyword} />
    </div>
  );
}

/** The applied filters as chips, each with a button that removes it. */
export function AppliedFilters({
  dimensions,
  keyword,
}: {
  readonly dimensions: readonly FilterDimension[];
  readonly keyword?: FilterKeyword;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <>
      {keyword?.applied ? (
        <FilterChip
          label={t('listToolbar.keyword')}
          value={keyword.applied}
          onRemove={keyword.onClear}
        />
      ) : null}
      {dimensions
        .filter((dimension) => dimension.value)
        .map((dimension) => {
          const applied = findOption(dimension.options, dimension.value);
          return (
            <FilterChip
              key={dimension.key}
              label={dimension.label}
              icon={applied?.icon}
              value={applied?.label ?? dimension.valueLabel ?? ''}
              onRemove={() => dimension.onChange(null)}
            />
          );
        })}
    </>
  );
}

/** An applied filter after the Filters button, with a button that removes it. */
function FilterChip({
  label,
  icon,
  value,
  onRemove,
}: {
  readonly label: string;
  /** The applied option's mark, as the menu shows it. */
  readonly icon?: ReactNode;
  readonly value: string;
  readonly onRemove: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    // Filled as a tag, so it reads as a filter in force rather than words beside the buttons, on any background.
    <span className='flex h-6 max-w-48 min-w-0 items-center gap-1 rounded-md bg-muted pr-0.5 pl-2 text-xs'>
      <span className='shrink-0 text-muted-foreground'>{label}</span>
      {icon ? (
        // The menu's mark drawn to the chip's text, whatever size the menu gave it: a mark, logo or avatar at 14px, the
        // initials and the glyph inside a logo or avatar smaller with it.
        <span className='flex shrink-0 items-center *:size-3.5! *:text-[0.45rem] [&>*_svg]:size-2.5!'>
          {icon}
        </span>
      ) : null}
      <Hint text={value} render={<span className='truncate font-medium' />}>
        {value}
      </Hint>
      <Button
        variant='ghost'
        size='icon-xs'
        className='size-5 text-muted-foreground'
        aria-label={t('listToolbar.removeFilter', { name: label })}
        onClick={onRemove}
      >
        <XIcon className='size-3' />
      </Button>
    </span>
  );
}
