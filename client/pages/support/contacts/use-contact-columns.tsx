import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { ExternalLinkIcon, MoreHorizontalIcon, Trash2Icon } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useLocation } from 'react-router';

import { DataTableColumnHeader } from '#components/data-table/column-header';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';

import { ContactFlagBadge, ContactPortalBadge } from '../badges.js';
import { TruncatedLink, TruncatedText } from '../truncated.js';
import type { ContactSummary } from '../types.js';

export interface ContactColumnsOptions {
  /** The contacts list shows the company; a company's tab does not. */
  readonly withCompany: boolean;
  /** The contacts list shows the update time; a company's tab leaves it out. */
  readonly withUpdatedAt: boolean;
  /** Opens the delete confirmation; without it the row has no menu, its name opens the drawer. */
  readonly onDelete?: (contact: ContactSummary) => void;
}

/** The contact columns the contacts list and a company's Contacts tab share (design §3). */
export function useContactColumns({
  withCompany,
  withUpdatedAt,
  onDelete,
}: ContactColumnsOptions): ColumnDef<ContactSummary>[] {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const location = useLocation();
  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [locale],
  );

  return useMemo<ColumnDef<ContactSummary>[]>(() => {
    // The drawer is declared under the view that opens it, so the link is relative and keeps the query (I9).
    const open = (contact: ContactSummary) => ({
      pathname: encodeURIComponent(contact.id),
      search: location.search,
    });
    const columns: ColumnDef<ContactSummary>[] = [
      {
        accessorKey: 'name',
        enableHiding: false,
        enableSorting: false,
        header: t('contacts.fields.name'),
        cell: ({ row }) => (
          <TruncatedLink
            className='max-w-48'
            value={row.original.name}
            to={open(row.original)}
          />
        ),
      },
    ];
    if (withCompany)
      columns.push({
        id: 'company',
        enableSorting: false,
        // Plain text: the company's page belongs to the companies module (design §12, I9).
        header: t('contacts.columns.company'),
        cell: ({ row }) => (
          <TruncatedText
            className='max-w-48'
            value={row.original.company?.name}
          />
        ),
      });
    columns.push(
      {
        accessorKey: 'jobTitle',
        enableSorting: false,
        header: t('contacts.fields.jobTitle'),
        cell: ({ row }) => (
          <TruncatedText className='max-w-40' value={row.original.jobTitle} />
        ),
      },
      {
        accessorKey: 'phone',
        enableSorting: false,
        header: t('contacts.fields.phone'),
        cell: ({ row }) =>
          row.original.phone ? (
            <span className='whitespace-nowrap tabular-nums'>
              {row.original.phone}
            </span>
          ) : (
            <span className='text-muted-foreground'>—</span>
          ),
      },
      {
        accessorKey: 'email',
        enableSorting: false,
        header: t('contacts.fields.email'),
        cell: ({ row }) => (
          <TruncatedText className='max-w-56' value={row.original.email} />
        ),
      },
      {
        accessorKey: 'primary',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('contacts.fields.primary')}
          />
        ),
        cell: ({ row }) =>
          row.original.primary ? <ContactFlagBadge kind='primary' /> : null,
      },
      {
        accessorKey: 'employed',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('contacts.fields.employed')}
          />
        ),
        cell: ({ row }) =>
          row.original.employed ? null : <ContactFlagBadge kind='left' />,
      },
      {
        // Who can sign in to the customer portal, including a departed contact whose access is still on.
        id: 'portal',
        enableSorting: false,
        header: t('contacts.columns.portal'),
        cell: ({ row }) => <ContactPortalBadge portal={row.original.portal} />,
      },
    );
    if (withUpdatedAt)
      columns.push({
        accessorKey: 'updatedAt',
        enableHiding: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('support.fields.updatedAt')}
          />
        ),
        cell: ({ row }) => (
          <span className='whitespace-nowrap text-muted-foreground'>
            {dateFormat.format(new Date(row.original.updatedAt))}
          </span>
        ),
      });
    if (onDelete)
      columns.push({
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => (
          <span className='sr-only'>{t('support.actions.label')}</span>
        ),
        cell: ({ row }) => (
          <div className='flex justify-end'>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant='ghost'
                    size='icon-sm'
                    aria-label={t('support.actions.more', {
                      name: row.original.name,
                    })}
                  />
                }
              >
                <MoreHorizontalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end' className='w-auto min-w-40'>
                <DropdownMenuGroup>
                  <DropdownMenuItem render={<Link to={open(row.original)} />}>
                    <ExternalLinkIcon />
                    {t('support.actions.open')}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    variant='destructive'
                    onClick={() => onDelete(row.original)}
                  >
                    <Trash2Icon />
                    {t('support.actions.delete')}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      });
    return columns;
  }, [withCompany, withUpdatedAt, onDelete, location.search, dateFormat, t]);
}
