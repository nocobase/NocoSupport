import { useTranslation } from '@nocobase/i18n/client';
import { ChevronRightIcon, MoreHorizontalIcon, Trash2Icon } from 'lucide-react';
import { type ReactElement, type ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router';

import { Button } from '#components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { cn } from 'cn';

import { ContactFlagBadge } from '../../badges.js';
import { ContactReach } from '../../contact-reach.js';
import { InitialAvatar } from '../../initial-avatar.js';
import type { ContactSummary } from '../../types.js';

/**
 * Whether a contact's name, job title, phone or email contains the search, ignoring case; a phone number also by its
 * digits alone, so "138 0000" finds 13800001234.
 */
function matches(contact: ContactSummary, query: string): boolean {
  const search = query.trim().toLowerCase();
  if (!search) return true;
  const digits = search.replace(/\D/gu, '');
  return (
    [contact.name, contact.jobTitle, contact.email, contact.phone].some(
      (value) => value?.toLowerCase().includes(search),
    ) ||
    (digits.length >= 3 &&
      (contact.phone?.replace(/\D/gu, '') ?? '').includes(digits))
  );
}

/** Primary first, then by name in the reader's language. */
function byPrimaryThenName(locale: string) {
  const collator = new Intl.Collator(locale);
  return (a: ContactSummary, b: ContactSummary): number =>
    Number(b.primary) - Number(a.primary) || collator.compare(a.name, b.name);
}

/**
 * A company's contacts as an address book rather than a table: one row each, with an initial, the name that opens the
 * contact, the job title, and the phone and email to call, write or copy. A company has a handful of contacts, so they
 * are read whole and sorted here; those who have left fold away under the rest.
 */
// The columns from md up, shared by the rows and the titles over them: the email, the longest, takes what is left.
const NAME_COLUMN = 'md:w-48 md:shrink-0';
const GENDER_COLUMN = 'md:w-14 md:shrink-0';
const TITLE_COLUMN = 'md:w-36 md:shrink-0';
const PHONE_COLUMN = 'md:w-36 md:shrink-0';
const EMAIL_COLUMN = 'md:min-w-0 md:flex-1';

/** The titles over the rows' columns, from md up where the parts sit side by side. */
function ContactTitles({
  withMenu,
}: {
  readonly withMenu: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div
      data-ruled-pad=''
      className='hidden items-center gap-3 border-b pt-3 pb-2 text-xs font-medium text-muted-foreground md:flex'
    >
      {/* Over the avatar. */}
      <span aria-hidden className='w-8 shrink-0' />
      <div className='flex min-w-0 flex-1 items-center gap-4'>
        <span className={NAME_COLUMN}>{t('contacts.fields.name')}</span>
        <span className={GENDER_COLUMN}>{t('contacts.fields.gender')}</span>
        <span className={TITLE_COLUMN}>{t('contacts.fields.jobTitle')}</span>
        <span className={PHONE_COLUMN}>{t('contacts.fields.phone')}</span>
        <span className={EMAIL_COLUMN}>{t('contacts.fields.email')}</span>
      </div>
      {withMenu ? <span aria-hidden className='w-8 shrink-0' /> : null}
    </div>
  );
}

export function ContactDirectory({
  contacts,
  query = '',
  onClearQuery,
  header,
  onDelete,
  ruledAbove = false,
}: {
  readonly contacts: readonly ContactSummary[];
  /** What the tab's search box holds: the contacts whose name, job title, phone or email contain it. */
  readonly query?: string;
  readonly onClearQuery?: () => void;
  /** The card's head above the rows: the tab's search and its New contact. */
  readonly header?: ReactNode;
  /** Given to who may delete contacts: the row's menu offers it. */
  readonly onDelete?: (contact: ContactSummary) => void;
  /** Something ruled sits right above, such as the New contact row: the list draws no rule of its own there. */
  readonly ruledAbove?: boolean;
}): ReactElement {
  const { t, i18n } = useTranslation();
  const [formerOpen, setFormerOpen] = useState(false);
  const sort = byPrimaryThenName(i18n.language);
  const searching = query.trim() !== '';
  const shown = contacts.filter((contact) => matches(contact, query));
  const current = shown.filter((contact) => contact.employed).sort(sort);
  const former = shown.filter((contact) => !contact.employed).sort(sort);
  return (
    <div className='flex flex-col gap-3'>
      {/* Ruled, as the company's tickets are: its head (the search and New contact), then the contacts, or why there
          are none to show, each a row edge to edge. */}
      {/* Right under the tabs' rule (the column's gap taken back), as the company's tickets are. */}
      <div data-ruled-list='' className='-mt-4'>
        {header ? (
          <div
            data-ruled-pad=''
            className='flex h-12 items-center gap-2 border-b'
          >
            {header}
          </div>
        ) : null}
        {current.length > 0 ? (
          <ContactTitles withMenu={Boolean(onDelete)} />
        ) : null}
        {searching && shown.length === 0 ? (
          <div className='flex min-h-24 flex-col items-center justify-center gap-1 px-4 py-6 text-sm text-muted-foreground'>
            <span>{t('contacts.directory.noMatch')}</span>
            {onClearQuery ? (
              <Button variant='link' size='sm' onClick={onClearQuery}>
                {t('support.filters.clear')}
              </Button>
            ) : null}
          </div>
        ) : current.length > 0 ? (
          // On a phone, where the titles are not shown, a rule above the first contact too, unless one is there.
          <ul
            className={cn(
              'divide-y border-b',
              !ruledAbove && 'max-md:border-t',
            )}
          >
            {current.map((contact) => (
              <ContactRow
                key={contact.id}
                contact={contact}
                onDelete={onDelete}
              />
            ))}
          </ul>
        ) : null}
      </div>
      {former.length > 0 ? (
        // A search shows the former contacts it finds without a click.
        <Collapsible
          open={searching || formerOpen}
          onOpenChange={setFormerOpen}
        >
          <CollapsibleTrigger
            render={
              <Button
                variant='ghost'
                size='sm'
                className='group -ml-2 text-muted-foreground'
              />
            }
          >
            <ChevronRightIcon className='transition-transform group-data-[panel-open]:rotate-90' />
            {t('contacts.directory.former', { count: former.length })}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul data-ruled-list='' className='mt-2 divide-y border-y'>
              {former.map((contact) => (
                <ContactRow
                  key={contact.id}
                  contact={contact}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}

/**
 * One contact of an address book: the initial, the name that opens the contact, its badges and job title, then the
 * phone and email to call, write or copy, and the row's menu. The contacts page, across companies, adds the company
 * (opening in a drawer for who may view companies) and marks those who have left.
 */
export function ContactRow({
  contact,
  onDelete,
  company,
  flagLeft = false,
}: {
  readonly contact: ContactSummary;
  readonly onDelete?: (contact: ContactSummary) => void;
  /** The company after the job title: a link where it opens, or its name. */
  readonly company?: 'link' | 'text';
  /** Badge a contact who has left, where they are not folded away under their own heading. */
  readonly flagLeft?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  // The drawer is declared under the tab, so the link is relative and keeps the query (I9).
  const open = {
    pathname: encodeURIComponent(contact.id),
    search: location.search,
  };
  return (
    // The whole row opens the contact: the name's link stretches over it (its ::after), and the controls inside the
    // row (call, write, the company, the menu) sit above that so they keep their own clicks.
    <li
      data-ruled-pad=''
      className={cn(
        // Padded to the page's heading by `data-ruled-pad` (styles.css).
        'relative flex items-start gap-3 py-3 transition-colors hover:bg-tint md:items-center',
        !contact.employed && 'text-muted-foreground',
      )}
    >
      {/* The tint marks the circle, so it needs no ring. */}
      <InitialAvatar
        id={contact.id}
        name={contact.name}
        className='mt-0.5 md:mt-0'
      />
      {/* From md up the name, job title, phone and email are columns under the list's titles; on a phone, lines. */}
      <div className='flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:gap-4'>
        <div
          className={cn(
            NAME_COLUMN,
            'flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 md:flex-nowrap',
          )}
        >
          <Link
            to={open}
            className='truncate font-medium text-foreground after:absolute after:inset-0 focus-visible:text-primary'
          >
            {contact.name}
          </Link>
          {contact.primary ? (
            <ContactFlagBadge kind='primary' size='sm' />
          ) : null}
          {flagLeft && !contact.employed ? (
            <ContactFlagBadge kind='left' size='sm' />
          ) : null}
          {contact.jobTitle ? (
            <span className='truncate text-sm text-muted-foreground md:hidden'>
              {contact.jobTitle}
            </span>
          ) : null}
          {company && contact.company ? (
            company === 'link' ? (
              <Link
                to={{
                  pathname: `companies/${encodeURIComponent(contact.company.id)}`,
                  search: location.search,
                }}
                className='relative z-10 truncate text-sm text-muted-foreground hover:text-primary'
              >
                {contact.company.name}
              </Link>
            ) : (
              <span className='truncate text-sm text-muted-foreground'>
                {contact.company.name}
              </span>
            )
          ) : null}
        </div>
        {/* From md up only, as the job title's column: an unknown gender says nothing. */}
        <span
          className={cn(
            GENDER_COLUMN,
            'hidden text-sm text-muted-foreground md:block',
          )}
        >
          {/* Absent from an older answer: said as unknown. */}
          {!contact.gender || contact.gender === 'unknown'
            ? '—'
            : t(`contacts.gender.${contact.gender}`)}
        </span>
        <span
          className={cn(
            TITLE_COLUMN,
            'hidden truncate text-sm text-muted-foreground md:block',
          )}
        >
          {contact.jobTitle}
        </span>
        {contact.phone || contact.email ? (
          // On a phone the phone and the email each on a line of their own, named by their icons; the copy buttons, shown
          // on hover, take no room there.
          <div className='flex min-w-0 flex-col items-start gap-y-1 text-sm md:contents'>
            <span
              className={cn(
                PHONE_COLUMN,
                'relative z-10 min-w-0 max-md:max-w-full',
                !contact.phone && 'max-md:hidden',
              )}
            >
              {contact.phone ? (
                <ContactReach
                  kind='phone'
                  value={contact.phone}
                  // Its icon names the line on a phone, where there are no column titles.
                  className='max-md:[&>button]:hidden md:[&>svg]:hidden'
                />
              ) : null}
            </span>
            <span
              className={cn(
                EMAIL_COLUMN,
                'relative z-10 min-w-0 max-md:max-w-full',
                !contact.email && 'max-md:hidden',
              )}
            >
              {contact.email ? (
                <ContactReach
                  kind='email'
                  value={contact.email}
                  // Its icon names the line on a phone, where there are no column titles.
                  className='max-md:[&>button]:hidden md:[&>svg]:hidden'
                />
              ) : null}
            </span>
          </div>
        ) : (
          <span aria-hidden className='hidden md:contents'>
            <span className={PHONE_COLUMN} />
            <span className={EMAIL_COLUMN} />
          </span>
        )}
      </div>
      {/* The name opens the contact, so the menu holds only what it cannot: Delete, for who may. */}
      {onDelete ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant='ghost'
                size='icon-sm'
                className='-mr-1.5 relative z-10'
                aria-label={t('support.actions.more', { name: contact.name })}
              />
            }
          >
            <MoreHorizontalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' className='w-auto min-w-40'>
            <DropdownMenuGroup>
              <DropdownMenuItem
                variant='destructive'
                onClick={() => onDelete(contact)}
              >
                <Trash2Icon />
                {t('support.actions.delete')}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </li>
  );
}
