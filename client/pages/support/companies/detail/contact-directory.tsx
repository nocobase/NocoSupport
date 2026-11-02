import { copyText } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  CheckIcon,
  ChevronRightIcon,
  CopyIcon,
  MailIcon,
  MoreHorizontalIcon,
  PhoneIcon,
  Trash2Icon,
} from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';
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

import { ContactFlagBadge, ContactPortalBadge } from '../../badges.js';
import { InitialAvatar } from '../../initial-avatar.js';
import type { ContactSummary } from '../../types.js';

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
export function ContactDirectory({
  contacts,
  onDelete,
}: {
  readonly contacts: readonly ContactSummary[];
  /** Given to who may delete contacts: the row's menu offers it. */
  readonly onDelete?: (contact: ContactSummary) => void;
}): ReactElement {
  const { t, i18n } = useTranslation();
  const sort = byPrimaryThenName(i18n.language);
  const current = contacts.filter((contact) => contact.employed).sort(sort);
  const former = contacts.filter((contact) => !contact.employed).sort(sort);
  return (
    <div className='flex flex-col gap-3'>
      {current.length > 0 ? (
        <ul className='divide-y rounded-lg border bg-card'>
          {current.map((contact) => (
            <ContactRow
              key={contact.id}
              contact={contact}
              onDelete={onDelete}
            />
          ))}
        </ul>
      ) : null}
      {former.length > 0 ? (
        <Collapsible>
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
            <ul className='mt-2 divide-y rounded-lg border bg-card'>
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

function ContactRow({
  contact,
  onDelete,
}: {
  readonly contact: ContactSummary;
  readonly onDelete?: (contact: ContactSummary) => void;
}): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  // The drawer is declared under the tab, so the link is relative and keeps the query (I9).
  const open = {
    pathname: encodeURIComponent(contact.id),
    search: location.search,
  };
  return (
    <li
      className={cn(
        'flex items-start gap-3 px-4 py-3',
        !contact.employed && 'text-muted-foreground',
      )}
    >
      {/* The tint marks the circle, so it needs no ring. */}
      <InitialAvatar id={contact.id} name={contact.name} className='mt-0.5' />
      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        <div className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
          <Link
            to={open}
            className='truncate font-medium text-foreground underline-offset-4 hover:underline focus-visible:underline'
          >
            {contact.name}
          </Link>
          {contact.primary ? (
            <ContactFlagBadge kind='primary' size='sm' />
          ) : null}
          {contact.portal.enabled ? (
            <ContactPortalBadge portal={contact.portal} size='sm' />
          ) : null}
          {contact.jobTitle ? (
            <span className='truncate text-sm text-muted-foreground'>
              {contact.jobTitle}
            </span>
          ) : null}
        </div>
        {contact.phone || contact.email ? (
          <div className='flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-sm'>
            {contact.phone ? (
              <Reach
                kind='phone'
                value={contact.phone}
                href={`tel:${contact.phone.replace(/[^\d+]/gu, '')}`}
              />
            ) : null}
            {contact.email ? (
              <Reach
                kind='email'
                value={contact.email}
                href={`mailto:${contact.email}`}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {/* The name opens the contact, so the menu holds only what it cannot: Delete, for who may. */}
      {onDelete ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant='ghost'
                size='icon-sm'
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

/** A phone number or an address: a link that calls or writes, and a copy button beside it on hover. */
function Reach({
  kind,
  value,
  href,
}: {
  readonly kind: 'phone' | 'email';
  readonly value: string;
  readonly href: string;
}): ReactElement {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const Icon = kind === 'phone' ? PhoneIcon : MailIcon;
  const copyLabel = copied
    ? t('support.copied')
    : t('contacts.directory.copy', {
        field: t(`contacts.fields.${kind}`),
      });
  return (
    <span className='group/reach inline-flex min-w-0 items-center gap-1.5'>
      <Icon aria-hidden className='size-3.5 shrink-0 text-muted-foreground' />
      <a
        href={href}
        className='truncate text-foreground underline-offset-4 hover:underline'
        aria-label={`${t(`contacts.fields.${kind}`)} ${value}`}
      >
        {value}
      </a>
      <button
        type='button'
        aria-label={copyLabel}
        title={copyLabel}
        onClick={() => void copyText(value).then(setCopied)}
        className='invisible grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors group-focus-within/reach:visible group-hover/reach:visible hover:bg-hover hover:text-foreground'
      >
        {copied ? (
          <CheckIcon aria-hidden className='size-3.5' />
        ) : (
          <CopyIcon aria-hidden className='size-3.5' />
        )}
      </button>
    </span>
  );
}
