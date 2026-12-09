import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SearchIcon,
  TagsIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { Link, Outlet, useLocation } from 'react-router';

import { ColumnsCard, DataTable } from '#components/data-table';
import { DataTableColumnHeader } from '#components/data-table/column-header';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#components/ui/input-group';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import { useTableUrlState } from '#hooks/use-table-url-state';
import { useUrlSearch } from '#hooks/use-url-search';

import { InlineSwitch } from '../inline-fields.js';
import { InlineTextCell, TagColorPicker } from './inline-cells.js';
import type { TagsOutletContext } from './outlet-context.js';
import { useTagReorder } from './use-tag-reorder.js';
import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import {
  changedRecord,
  reasonOf,
  statusOf,
  violatedFields,
} from '../errors.js';
import { LoadError } from '../load-error.js';
import { NameCounter } from '../name-input.js';
import { nameLimit, nameWidth, TAG_NAME_MAX } from '../name-width.js';
import { TableSkeleton } from '../skeletons.js';
import { TruncatedText } from '../truncated.js';
import type { Tag } from '../tickets/types.js';

const PAGE_SIZES = [10, 20, 50] as const;
// A column shrunk to its content, and the one that takes what is left: `max-w-0` keeps its long text from widening the
// table, which truncates it instead.
const FIT = { className: 'w-px whitespace-nowrap' };
const FILL = { className: 'w-full max-w-0' };
// Without a sort in the URL the list keeps the order set by dragging; these columns sort it for a look.
const SORTABLE = ['ticketCount', 'updatedAt'] as const;
/** The server answers every tag; past this many the page says only part is shown (guideline T1.10). */
const CAP = 1000;

/**
 * Route `/settings/tags`: the tag dictionary, opened with the settings item's `read`; changes need `update`. The
 * whole list loads once and is searched, sorted and paged in the browser, its state in the URL (design §3.7). It
 * keeps the order administrators set by default, a departure from T1.8 recorded in the design.
 */
export default function TagsPage(): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const location = useLocation();
  const api = useApiClient();
  const toaster = useToaster();
  const searchRef = useRef<HTMLInputElement>(null);
  const update = useCan({
    resource: { type: 'settings', id: 'support.tags' },
    action: 'update',
  });
  const canUpdate = update.can;

  const { search, text, inputProps, clear } = useUrlSearch({
    resetParams: ['page'],
  });
  const hasFilters = text.trim() !== '';
  function clearFilters(): void {
    clear();
    searchRef.current?.focus();
  }

  const { active } = useListLocation();
  const request = useListData<{ data: Tag[] }>('tags', {
    active,
    keepPreviousData: true,
  });
  const all = request.data?.data;
  const needle = search.trim().toLocaleLowerCase(locale);
  const rows = useMemo(
    () =>
      all && needle
        ? all.filter((tag) =>
            tag.name.toLocaleLowerCase(locale).includes(needle),
          )
        : all,
    [all, needle, locale],
  );
  const tableState = useTableUrlState({
    active,
    revision: request.revision,
    defaultPageSize: 20,
    pageSizeOptions: PAGE_SIZES,
    sortColumns: SORTABLE,
    rowCount: !request.loading && !request.error ? rows?.length : undefined,
  });
  const { reload } = request;
  // Dragging reorders the whole list in its own order: not while it is searched or sorted by another column.
  const reorder = useTagReorder({
    rows: rows ?? [],
    enabled:
      canUpdate &&
      !needle &&
      tableState.sortingState.length === 0 &&
      (all?.length ?? 0) > 1,
    reload,
    replaceData: request.replaceData,
  });
  const loading = request.loading && active;
  const error = tableState.error ?? request.error;

  const focusSearchAfterReloadRef = useRef(false);
  useEffect(() => {
    if (loading || !focusSearchAfterReloadRef.current) return;
    focusSearchAfterReloadRef.current = false;
    searchRef.current?.focus();
  }, [loading]);

  const [deletion, setDeletion] = useState<{
    readonly open: boolean;
    readonly target: DeleteTarget | null;
  }>({ open: false, target: null });

  const toggle = useCallback(
    async (tag: Tag, enabled: boolean): Promise<void> => {
      try {
        await api.request({
          path: `tags/${encodeURIComponent(tag.id)}`,
          method: 'PATCH',
          json: { version: tag.version, enabled },
        });
        toaster.show({
          type: 'success',
          title: enabled
            ? t('tags.enabledToast', { name: tag.name })
            : t('tags.disabledToast', { name: tag.name }),
        });
      } catch (failure: unknown) {
        toaster.show({
          type: 'error',
          title: changedRecord(failure)
            ? t('support.saveError.changed')
            : statusOf(failure) === 403
              ? t('support.saveError.forbidden')
              : t('support.saveError.failed'),
        });
      } finally {
        reload();
      }
    },
    [api, reload, t, toaster],
  );

  // A value changed in its cell: the tag's version guards it, and an error the cell can show keeps it in editing.
  const saveField = useCallback(
    async (
      tag: Tag,
      patch: Partial<Pick<Tag, 'name' | 'color' | 'description' | 'sort'>>,
    ): Promise<string | undefined> => {
      try {
        await api.request({
          path: `tags/${encodeURIComponent(tag.id)}`,
          method: 'PATCH',
          json: { version: tag.version, ...patch },
        });
        reload();
        return undefined;
      } catch (failure: unknown) {
        if (reasonOf(failure) === 'TAG_NAME_TAKEN')
          return t('tags.form.nameTaken');
        if (violatedFields(failure).includes('name'))
          return t('tags.form.nameRequired');
        if (changedRecord(failure) || statusOf(failure) === 404) {
          toaster.show({
            type: 'error',
            title: t('support.saveError.changed'),
          });
          reload();
          return undefined;
        }
        return statusOf(failure) === 403
          ? t('support.saveError.forbidden')
          : t('support.saveError.failed');
      }
    },
    [api, reload, t, toaster],
  );

  const countFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [locale],
  );
  const { handle: reorderHandle } = reorder;
  // Read through a ref, so the columns (whose cells would render anew) do not change with it.
  const moveRef = useRef(reorder.move);
  useEffect(() => {
    moveRef.current = reorder.move;
  }, [reorder.move]);
  const lastIndex = (rows?.length ?? 0) - 1;
  const columns = useMemo<ColumnDef<Tag>[]>(() => {
    const list: ColumnDef<Tag>[] = [
      {
        id: 'handle',
        meta: FIT,
        enableHiding: false,
        enableSorting: false,
        header: () => (
          <span className='sr-only'>{t('tags.reorder.column')}</span>
        ),
        cell: ({ row }) => reorderHandle(row.original),
      },
      {
        accessorKey: 'name',
        meta: FIT,
        enableHiding: false,
        enableSorting: false,
        header: t('tags.fields.name'),
        // Edited in place (no dialog): a click on the name opens it.
        cell: ({ row }) => (
          <span className='flex min-w-0 items-center'>
            <InlineTextCell
              width='w-44'
              value={row.original.name}
              label={t('tags.fields.name')}
              editable={canUpdate}
              counter={(text) => (
                <NameCounter max={TAG_NAME_MAX} value={text} />
              )}
              onSave={(name) =>
                !name
                  ? Promise.resolve(t('tags.form.nameRequired'))
                  : nameWidth(name) > TAG_NAME_MAX
                    ? Promise.resolve(
                        t('support.nameTooLong', nameLimit(TAG_NAME_MAX)),
                      )
                    : saveField(row.original, { name })
              }
            />
          </span>
        ),
      },
      {
        accessorKey: 'color',
        meta: FIT,
        enableSorting: false,
        header: t('tags.fields.color'),
        // The swatch and its colour code; who may edit clicks either to pick another.
        cell: ({ row }) => (
          <TagColorPicker
            color={row.original.color}
            label={t('tags.fields.color')}
            editable={canUpdate}
            withCode
            onChange={(color) => void saveField(row.original, { color })}
          />
        ),
      },
      {
        accessorKey: 'description',
        meta: FILL,
        enableSorting: false,
        header: t('tags.fields.description'),
        cell: ({ row }) =>
          canUpdate ? (
            <div>
              <InlineTextCell
                width='w-full'
                value={row.original.description ?? ''}
                label={t('tags.fields.description')}
                placeholder={t('tags.fields.descriptionPlaceholder')}
                editable
                onSave={(description) =>
                  saveField(row.original, { description: description || null })
                }
              />
            </div>
          ) : (
            <TruncatedText
              className='max-w-full'
              value={row.original.description}
            />
          ),
      },
      {
        accessorKey: 'ticketCount',
        meta: FIT,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('tags.fields.ticketCount')}
            className='justify-end text-right'
          />
        ),
        cell: ({ row }) => (
          <div className='text-right tabular-nums'>
            {countFormat.format(row.original.ticketCount)}
          </div>
        ),
      },
      {
        accessorKey: 'enabled',
        meta: FIT,
        enableSorting: false,
        header: t('tags.fields.enabled'),
        cell: ({ row }) => (
          <InlineSwitch
            id={`tag-enabled-${row.original.id}`}
            label={t('tags.fields.enabled')}
            checked={row.original.enabled}
            editable={canUpdate}
            onSave={(checked) => toggle(row.original, checked)}
          />
        ),
      },
      {
        accessorKey: 'updatedAt',
        meta: FIT,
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
      },
    ];
    if (canUpdate)
      list.push({
        id: 'actions',
        meta: FIT,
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
                    className='-mr-1.5'
                    aria-label={t('support.actions.more', {
                      name: row.original.name,
                    })}
                  />
                }
              >
                <MoreHorizontalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end' className='w-auto min-w-40'>
                {/* The handle's moves for the keyboard, while the list can be reordered. */}
                {reorderHandle(row.original) ? (
                  <>
                    <DropdownMenuGroup>
                      <DropdownMenuItem
                        disabled={row.index === 0}
                        onClick={() => moveRef.current(row.original, -1)}
                      >
                        <ArrowUpIcon />
                        {t('tags.reorder.moveUp')}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={row.index === lastIndex}
                        onClick={() => moveRef.current(row.original, 1)}
                      >
                        <ArrowDownIcon />
                        {t('tags.reorder.moveDown')}
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                  </>
                ) : null}
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    variant='destructive'
                    onClick={() =>
                      setDeletion({
                        open: true,
                        target: {
                          name: row.original.name,
                          path: `tags/${encodeURIComponent(row.original.id)}`,
                        },
                      })
                    }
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
    return list;
  }, [
    canUpdate,
    countFormat,
    dateFormat,
    lastIndex,
    reorderHandle,
    saveField,
    t,
    toggle,
  ]);

  // A new tag is created in a dialog over the list; everything is edited in place afterwards.
  const createButton = (
    <Button
      nativeButton={false}
      render={<Link to={{ pathname: 'new', search: location.search }} />}
    >
      <PlusIcon data-icon='inline-start' />
      {t('tags.new')}
    </Button>
  );
  const nextSort = (all ?? []).reduce(
    (largest, tag) => Math.max(largest, tag.sort + 10),
    10,
  );
  const outletContext = useMemo<TagsOutletContext>(
    () => ({ reload, nextSort }),
    [reload, nextSort],
  );

  const filtered = needle !== '';
  let content: ReactElement;
  if (error) {
    content = (
      <LoadError
        error={error}
        onRetry={() => {
          focusSearchAfterReloadRef.current = true;
          reload();
        }}
      />
    );
  } else if (rows === undefined) {
    content = <TableSkeleton />;
  } else if (all?.length === 0) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <TagsIcon />
          </EmptyMedia>
          <EmptyTitle>{t('tags.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {canUpdate
              ? t('tags.empty.description')
              : t('support.noCreatePermission')}
          </EmptyDescription>
        </EmptyHeader>
        {canUpdate ? <EmptyContent>{createButton}</EmptyContent> : null}
      </Empty>
    );
  } else {
    content = (
      <DataTable
        {...tableState}
        columns={columns}
        data={reorder.ordered}
        getRowId={(row) => row.id}
        getRowProps={(row) => reorder.rowProps(row.original)}
        // A dictionary short enough to show whole, so a tag can be dragged anywhere in it.
        pagination={false}
        showSelectedCount={false}
        loading={loading}
        // On a phone each tag is a card, its name heading it and the other columns as lines, each still edited in
        // place: the table's Description column shrank to nothing there, its title over the next. Its order is moved
        // from the actions menu, as there is no room to drag.
        renderCard={(row, card) => (
          <ColumnsCard
            row={row}
            card={{ actions: card.actions }}
            omit={['handle']}
            labels={{
              ticketCount: t('tags.fields.ticketCount'),
              updatedAt: t('support.fields.updatedAt'),
            }}
          />
        )}
        // Only a search can empty a list that has tags: the standard "no results" line; Clear is beside the search.
        listState={rows.length === 0 ? 'no-results' : undefined}
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('tags.title')}
        description={
          <>
            {t('tags.description')}
            {!update.isPending && !canUpdate ? (
              <span className='block'>{t('tags.readOnly')}</span>
            ) : null}
          </>
        }
        // The search sits in the title row, before New tag.
        actions={
          <div className='flex flex-wrap items-center justify-end gap-2'>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {hasFilters ? (
              <Button variant='ghost' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            ) : null}
            {/* White, as the list's rows are, rather than the page's patterned ground showing through. */}
            <InputGroup className='w-full bg-card sm:w-64'>
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                ref={searchRef}
                {...inputProps}
                placeholder={t('tags.search.placeholder')}
                aria-label={t('tags.search.label')}
              />
            </InputGroup>
            {canUpdate &&
            all !== undefined &&
            !error &&
            (all.length > 0 || filtered)
              ? createButton
              : null}
          </div>
        }
      />
      {all && all.length >= CAP ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {t('tags.capNotice', { count: CAP })}
        </p>
      ) : null}
      {content}

      <DeleteDialog
        open={deletion.open}
        onOpenChange={(open) =>
          setDeletion((current) => ({ ...current, open }))
        }
        target={deletion.target}
        title={(name) => t('tags.delete.title', { name })}
        description={t('tags.delete.description')}
        success={(name) => t('tags.delete.success', { name })}
        refusals={{ TAG_IN_USE: t('tags.delete.inUse') }}
        onDeleted={() => {
          setDeletion((current) => ({ ...current, open: false }));
          reload();
        }}
        onUncertain={reload}
        deletedFocusRef={searchRef}
      />

      {/* The new-tag dialog opens over the list, its search kept in the URL. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
