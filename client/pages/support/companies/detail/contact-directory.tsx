import { useTranslation } from '@nocobase/i18n/client';
import {
  ChevronRightIcon,
  EllipsisVerticalIcon,
  Trash2Icon,
} from 'lucide-react';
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
// The columns by the directory's own width, not the screen's (the company's details may sit beside it): stacked below
// 40rem; the name, phone and email from 40rem, the job title then a line under the name; the gender and job title
// columns too from 60rem. Shared by the rows and the titles over them: the email, the longest, takes what is left.
// Below 60rem the name, with its job title under it, and the email start from 12rem and 16rem and share what is left
// evenly, rather than the title truncating beside a half-empty email column; from 60rem the title has its own column.
const NAME_COLUMN =
  '@[40rem]:min-w-0 @[40rem]:grow @[40rem]:basis-48 @[60rem]:grow-0 @[60rem]:shrink-0';
const GENDER_COLUMN = '@[60rem]:w-14 @[60rem]:shrink-0';
const TITLE_COLUMN = '@[60rem]:w-48 @[60rem]:shrink-0';
// Room for a whole number beside its copy button.
const PHONE_COLUMN = '@[40rem]:w-40 @[40rem]:shrink-0';
const EMAIL_COLUMN = '@[40rem]:min-w-0 @[40rem]:grow @[40rem]:basis-64';

/** The titles over the rows' columns, from 40rem of the directory's width, where the parts sit side by side. */
function ContactTitles({
  withMenu,
}: {
  readonly withMenu: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div
      data-ruled-pad=''
      className='hidden items-center gap-3 border-b pt-3 pb-2 text-xs font-medium text-muted-foreground @[40rem]:flex'
    >
      {/* Over the avatar. */}
      <span aria-hidden className='w-8 shrink-0' />
      <div className='flex min-w-0 flex-1 items-center gap-4'>
        <span className={NAME_COLUMN}>{t('contacts.fields.name')}</span>
        <span className={cn(GENDER_COLUMN, '@max-[60rem]:hidden')}>
          {t('contacts.fields.gender')}
        </span>
        <span className={cn(TITLE_COLUMN, '@max-[60rem]:hidden')}>
          {t('contacts.fields.jobTitle')}
        </span>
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
    <div className='@container flex flex-col gap-3'>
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
              !ruledAbove && '@max-[40rem]:border-t',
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
        'relative flex items-start gap-3 py-3 transition-colors hover:bg-tint @[40rem]:items-center',
        !contact.employed && 'text-muted-foreground',
      )}
    >
      {/* The tint marks the circle, so it needs no ring. */}
      <InitialAvatar
        id={contact.id}
        name={contact.name}
        className='mt-0.5 @[40rem]:mt-0'
      />
      {/* From 40rem the name, phone and email (from 60rem the job title too) are columns under the list's titles; narrower, lines. */}
      <div className='flex min-w-0 flex-1 flex-col gap-1 @[40rem]:flex-row @[40rem]:items-center @[40rem]:gap-4'>
        <div className={cn(NAME_COLUMN, 'flex min-w-0 flex-col gap-0.5')}>
          {/* The name and its badges keep to one line, the name giving way first; the job title, until it has a
              column of its own, a line under them. */}
          <div className='flex min-w-0 items-center gap-2'>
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
          </div>
          {contact.jobTitle ? (
            <span className='truncate text-sm text-muted-foreground @[40rem]:text-xs @[60rem]:hidden'>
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
        {/* From 60rem only, as the job title's column: an unknown gender says nothing. */}
        <span
          className={cn(
            GENDER_COLUMN,
            'hidden text-sm text-muted-foreground @[60rem]:block',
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
            'hidden truncate text-sm text-muted-foreground @[60rem]:block',
          )}
        >
          {contact.jobTitle}
        </span>
        {contact.phone || contact.email ? (
          // On a phone the phone and the email each on a line of their own, named by their icons; the copy buttons, shown
          // on hover, take no room there.
          <div className='flex min-w-0 flex-col items-start gap-y-1 text-sm @[40rem]:contents'>
            <span
              className={cn(
                PHONE_COLUMN,
                'relative z-10 min-w-0 @max-[40rem]:max-w-full',
                !contact.phone && '@max-[40rem]:hidden',
              )}
            >
              {contact.phone ? (
                <ContactReach
                  kind='phone'
                  value={contact.phone}
                  // Its icon names the line on a phone, where there are no column titles.
                  className='@[40rem]:[&>[data-slot=reach-icon]]:hidden'
                />
              ) : null}
            </span>
            <span
              className={cn(
                EMAIL_COLUMN,
                'relative z-10 min-w-0 @max-[40rem]:max-w-full',
                !contact.email && '@max-[40rem]:hidden',
              )}
            >
              {contact.email ? (
                <ContactReach
                  kind='email'
                  value={contact.email}
                  // Its icon names the line on a phone, where there are no column titles.
                  className='@[40rem]:[&>[data-slot=reach-icon]]:hidden'
                />
              ) : null}
            </span>
          </div>
        ) : (
          <span aria-hidden className='hidden @[40rem]:contents'>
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
            <EllipsisVerticalIcon />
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
