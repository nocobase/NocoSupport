import type { ListPlaceholderOptions, ListState } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ListFeedback } from '#components/list-feedback';
import { clearFiltersOf } from './clear-filters.js';
import { DataTableToolbar } from './toolbar.js';
import { useColumnLayout } from './column-layout.js';
import type { DataTableConditions } from './conditions.js';
import type { DataTableSearchProps } from './search.js';
import { RefreshIndicator } from '#components/loading';
import {
  type Column,
  type ColumnDef,
  type PaginationState,
  type OnChangeFn,
  type ColumnFiltersState,
  type Row,
  type RowSelectionState,
  type SortingState,
  type Table as TableInstance,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { DataTablePagination } from './pagination.js';
import { DataTableColumnHeader } from './column-header.js';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { cn } from 'cn';

export interface DataTableProps<TData, TValue = unknown> {
  readonly columns: ColumnDef<TData, TValue>[];
  readonly data: readonly TData[];
  readonly manualPagination?: boolean;
  readonly rowCount?: number;
  readonly paginationState?: PaginationState;
  readonly onPaginationChange?: OnChangeFn<PaginationState>;
  readonly manualSorting?: boolean;
  readonly sortingState?: SortingState;
  readonly onSortingChange?: OnChangeFn<SortingState>;
  readonly showSelectedCount?: boolean;
  /**
   * The current request is in flight. With rows of the current query and permission scope this is a background
   * refresh: rows stay and a delayed refresh indicator appears. Without them the body shows the loading state.
   * Explicit false pauses loading feedback for an unresolved, inactive query; omitting it uses listState.
   */
  readonly loading?: boolean;
  /** Said on the pager's left, such as how many records there are (application addition). */
  readonly summary?: ReactNode;
  /**
   * The current query's stable identity, such as its request path. When it
   * changes the loading and refresh feedback restart their display delay;
   * the table, its rows' geometry and its controls stay mounted.
   */
  readonly loadingIdentity?: unknown;
  readonly listState?: ListState;
  readonly onRetry?: () => void;
  readonly onClearFilters?: () => void;
  /**
   * The host's own search or filters are applied, such as `hasFilters` for a
   * list that filters through the URL. With `onClearFilters`, the toolbar then
   * shows "Clear filters" beside the page's controls while results are shown,
   * not only when nothing matched (ui-rules.md T1.2).
   */
  readonly filtered?: boolean;
  readonly emptyAction?: ReactNode;
  /**
   * How the table looks with no records, no matching records or a failed first load. Those states replace the whole
   * frame, header and pagination: `density` is `page` by default, or `inline` for a table inside a card, drawer or
   * panel, and `empty`, `noResults` and `error` take the page's own icon, title and description.
   */
  readonly placeholder?: ListPlaceholderOptions;
  readonly className?: string;
  /**
   * `ruled` draws the table as the ruled-row lists are (`list-row-styles.ts`), for a table that is a page's own list:
   * no frame, small muted titles over a rule, and rules between rows reaching the page's edges, with the content in
   * line with the page's heading. `framed` (the default) is the bordered table, as inside a card.
   */
  readonly variant?: 'framed' | 'ruled';
  /**
   * The list's search box. It leads the toolbar row and takes its remaining width, on phones as on desktop
   * (ui-rules.md T1.13).
   */
  readonly search?: ReactNode;
  /** A search box the table renders itself, in place of `search`, for a host that supplies only its state. */
  readonly searchBox?: DataTableSearchProps;
  /**
   * The table's own filter: a Filter button and one removable tag per applied condition, beside the search. The
   * conditions apply for this visit only; the host keeps them and sends them to its list.
   */
  readonly conditions?: DataTableConditions;
  /**
   * The list's filters, each a `DataTableFilter` with its label. From the `md` breakpoint up they sit inline after
   * the search box; on a phone they collapse into one icon "Filters" button on the search row that opens a bottom
   * sheet, named and badged with `filterCount` (ui-rules.md T1.13). Do not also render filters in `toolbar`.
   */
  readonly filters?: ReactNode;
  /** How many of `filters` are applied, for the phone's "Filters (2)" name and badge. */
  readonly filterCount?: number;
  /**
   * The translated label of a sortable column, as its header shows it. With it, phone cards get the icon "Sort"
   * menu on the search row by themselves (`DataTableSortMenu`), offering the columns `sortableColumns` allows; do
   * not render another one in `toolbar`.
   */
  readonly getColumnLabel?: (column: Column<TData, unknown>) => ReactNode;
  /**
   * Rendered on the toolbar row after the search, filters and phone sort, and handed the table instance, for other
   * list controls such as `DataTableViewOptions`, an export, or bulk actions while rows are selected.
   */
  readonly toolbar?: (table: TableInstance<TData>) => ReactNode;
  /** One sentence shown when the list has no records at all. */
  readonly emptyMessage?: ReactNode;
  /** Set to `false` to render every row and hide the pagination footer. */
  readonly pagination?: boolean;
  readonly pageSize?: number;
  readonly pageSizeOptions?: readonly number[];
  readonly getRowId?: (
    row: TData,
    index: number,
    parent?: Row<TData>,
  ) => string;
  readonly onRowClick?: (row: Row<TData>) => void;
  /**
   * Extra attributes for a body row, such as those that make it draggable (application addition, for a list ordered
   * by dragging). A `className` here joins the row's own. The supplied click handler runs first and can
   * prevent the table's `onRowClick` with `event.preventDefault()`.
   */
  readonly getRowProps?: (
    row: Row<TData>,
  ) => HTMLAttributes<HTMLTableRowElement>;
  /**
   * Renders one row as a compact card. With `views` it is not used: the table's own card shows the view's visible
   * columns in its order under its display names, so phones follow the view as the table does. When given, screens narrower than the
   * `md` breakpoint (768px) show the rows as a list of these cards instead of
   * table rows, keeping the same states, selection and pagination. Sorting has
   * no column headers there: pass `getColumnLabel` for the phone "Sort" menu. A
   * card opens its record through its own link or button; `onRowClick` applies
   * to table rows only.
   *
   * The second argument holds the row's actions: the cell of the
   * `actionsColumnId` column, the same "…" menu the desktop row shows
   * (ui-rules.md M3.2). Place `card.actions` where the card's layout wants it;
   * a card that does not read it gets it in its top-right corner, so a card
   * never silently drops the row's actions.
   */
  readonly renderCard?: (
    row: Row<TData>,
    card: DataTableCardParts,
  ) => ReactNode;
  /**
   * The id of the row actions column, `'actions'` by default, whose cell each
   * phone card shows as well (see `renderCard`). `null` leaves the cards
   * without it, for a list whose cards deliberately carry none: the viewer
   * has no action on its records, every action needs the record's details
   * first, or records are changed through selection and batch actions.
   */
  readonly actionsColumnId?: string | null;
  /**
   * The id of the row selection column, `'select'` by default. Cards have no
   * header row, so on phones its header (the "select all on this page"
   * checkbox the page defines, with its own permission, disabled and
   * indeterminate states) renders above the cards with a visible label.
   */
  readonly selectionColumnId?: string;
  /**
   * The column ids the URL and the endpoint accept for sorting, such as the
   * `sortColumns` given to `useTableUrlState`, which passes this on when its
   * result is spread into the table. Every other column then offers no sort,
   * in its header or in `DataTableSortMenu`, so no control writes a sort the
   * list would ignore. Omit it to keep each column's own `enableSorting`.
   */
  readonly sortableColumns?: readonly string[];
  /**
   * The table-settings extension point, filled by a plugin such as `@nocobase/app-plugin-table-views` (spread its
   * `tableProps`). Off by default: without it the table behaves as before and asks for nothing. With it, the
   * extension's controls sit on the toolbar and its layout decides the columns' order, visibility, names and widths,
   * the frozen leading columns and the row density.
   */
  readonly views?: DataTableViews;
}

/**
 * What a table-settings extension gives the table. The table only lays itself out from it; the settings, their storage
 * and their controls belong to the extension.
 */
export interface DataTableViews {
  /** The layout in effect. Columns it does not list keep their own place. */
  readonly draft: {
    readonly columns: readonly {
      readonly id: string;
      readonly visible: boolean;
      readonly label?: string;
      /** A width in pixels; omitted lets the table size the column to its content. */
      readonly width?: number;
    }[];
    readonly freezeFirst: boolean;
    /** How many leading visible columns stay in place while the table scrolls sideways; wins over `freezeFirst`. */
    readonly freezeCount?: number;
    readonly density: 'compact' | 'standard' | 'comfortable';
  };
  /** Every column's own name, for a phone card. */
  readonly columns: readonly { readonly id: string; readonly label: string }[];
  /** The layout's display name of a column, when it renames it. */
  readonly labelOf: (id: string) => string | undefined;
  /** A column shown or hidden from its header menu. */
  readonly setColumnVisibility: (
    visibility: Readonly<Record<string, boolean>>,
  ) => void;
  /**
   * A column's width dragged on its header's right edge, or undefined after a double click, which sizes it to its
   * content again. Without it the columns cannot be resized.
   */
  readonly setColumnWidth?: (id: string, width: number | undefined) => void;
  /**
   * The extension's controls on the toolbar: `start` after the search and filter (such as a note of the default
   * range), `end` at the row's end (such as Export and Table settings).
   */
  readonly renderToolbar: (options: { readonly phone: boolean }) => {
    readonly start?: ReactNode;
    readonly end?: ReactNode;
  };
}

export interface DataTableCardParts {
  /** The row's actions cell, or `null` when the table has no visible actions column. */
  readonly actions: ReactNode;
}

/** The id TanStack Table gives a column definition. */
function columnId<TData, TValue>(
  column: ColumnDef<TData, TValue>,
): string | undefined {
  if (column.id) return column.id;
  if ('accessorKey' in column && typeof column.accessorKey === 'string')
    return column.accessorKey.replaceAll('.', '_');
  return typeof column.header === 'string' ? column.header : undefined;
}

function limitSorting<TData, TValue>(
  columns: readonly ColumnDef<TData, TValue>[],
  sortable: readonly string[],
): ColumnDef<TData, TValue>[] {
  return columns.map((column) => {
    const id = columnId(column);
    const limited = {
      ...column,
      enableSorting:
        column.enableSorting !== false &&
        id !== undefined &&
        sortable.includes(id),
    };
    return 'columns' in column && column.columns
      ? { ...limited, columns: limitSorting(column.columns, sortable) }
      : limited;
  });
}

/** The view's column layout as TanStack state: order (columns the view does not list keep their place) and visibility. */
function viewLayout<TData, TValue>(
  columns: readonly ColumnDef<TData, TValue>[],
  views: DataTableViews,
): { order: string[]; visibility: VisibilityState } {
  const ids = columns
    .map((column) => columnId(column))
    .filter((id): id is string => id !== undefined);
  const listed = views.draft.columns
    .map((column) => column.id)
    .filter((id) => ids.includes(id));
  const firstListed = ids.findIndex((id) => listed.includes(id));
  const leading = firstListed < 0 ? [] : ids.slice(0, firstListed);
  const rest = ids.filter(
    (id) => !listed.includes(id) && !leading.includes(id),
  );
  return {
    order: [...leading, ...listed, ...rest],
    visibility: Object.fromEntries(
      views.draft.columns.map((column) => [column.id, column.visible]),
    ),
  };
}

/** Columns whose header shows the view's display name instead of their own. */
function relabel<TData, TValue>(
  columns: readonly ColumnDef<TData, TValue>[],
  labelOf: (id: string) => string | undefined,
): ColumnDef<TData, TValue>[] {
  return columns.map((column) => {
    const id = columnId(column);
    const label = id === undefined ? undefined : labelOf(id);
    if (!label) return column;
    return {
      ...column,
      header: ({ column: instance }) => (
        <DataTableColumnHeader column={instance} title={label} />
      ),
    } as ColumnDef<TData, TValue>;
  });
}

/** Below the `md` breakpoint, the width `useIsMobile` and the sidebar also use. */
const PHONE_QUERY = '(max-width: 767px)';

function phoneMedia(): MediaQueryList | undefined {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
    ? window.matchMedia(PHONE_QUERY)
    : undefined;
}

/** Whether the viewport is phone-sized, read on the first render so a phone never flashes the table. */
function useIsPhone(enabled: boolean): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = enabled ? phoneMedia() : undefined;
      if (typeof media?.addEventListener !== 'function') return () => {};
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    [enabled],
  );
  return useSyncExternalStore(
    subscribe,
    () => enabled && phoneMedia()?.matches === true,
    () => false,
  );
}

/**
 * A column's width class from its `meta.className`, on its header and every cell (application addition): `w-px` with
 * `whitespace-nowrap` shrinks a column to its content, so the columns without one share the rest.
 */
function columnClass(column: { readonly meta?: unknown }): string | undefined {
  const meta = column.meta as { readonly className?: string } | undefined;
  return meta?.className;
}

function useTableModel<TData, TValue>({
  columns,
  data,
  sortableColumns,
  views,
  manualPagination = false,
  manualSorting = false,
  pagination = true,
  paginationState,
  rowCount,
  onPaginationChange,
  sortingState,
  onSortingChange,
  getRowId,
  pageSize = 10,
}: DataTableProps<TData, TValue>) {
  const tableData = useMemo(() => [...data], [data]);
  // Compare by content: hosts usually pass a new array literal on every render.
  const sortableKey = sortableColumns?.join('\u0000');
  // The view's display names by column id, compared by content.
  const labelKey = views
    ? JSON.stringify(
        Object.fromEntries(
          views.draft.columns
            .filter((column) => column.label)
            .map((column) => [column.id, column.label]),
        ),
      )
    : undefined;
  const tableColumns = useMemo(() => {
    const limited =
      sortableKey === undefined
        ? columns
        : limitSorting(columns, sortableKey ? sortableKey.split('\u0000') : []);
    const labels = labelKey
      ? (JSON.parse(labelKey) as Record<string, string>)
      : {};
    return Object.keys(labels).length
      ? relabel(limited, (id) => labels[id])
      : limited;
  }, [columns, sortableKey, labelKey]);
  const layout = views ? viewLayout(columns, views) : undefined;
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  // TanStack Table returns a mutable instance that the React Compiler cannot memoize.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: tableData,
    columns: tableColumns,
    manualPagination,
    // Controlled hosts own URL page resets and correction after writes.
    autoResetPageIndex: paginationState === undefined,
    rowCount,
    manualSorting,
    ...(onPaginationChange ? { onPaginationChange } : {}),
    getRowId,
    state: {
      sorting: sortingState ?? sorting,
      columnFilters,
      columnVisibility: layout?.visibility ?? columnVisibility,
      ...(layout ? { columnOrder: layout.order } : {}),
      rowSelection,
      ...(paginationState ? { pagination: paginationState } : {}),
    },
    initialState: { pagination: { pageSize } },
    onSortingChange: onSortingChange ?? setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: views
      ? (updater) => {
          // A column hidden from its header menu is a change to the view.
          views.setColumnVisibility(
            typeof updater === 'function'
              ? updater(layout?.visibility ?? {})
              : updater,
          );
        }
      : setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    ...(!manualSorting ? { getSortedRowModel: getSortedRowModel() } : {}),
    getFilteredRowModel: getFilteredRowModel(),
    ...(pagination && !manualPagination
      ? { getPaginationRowModel: getPaginationRowModel() }
      : {}),
  });
  return table;
}

function useCards<TData, TValue>({
  views,
  conditions,
  filters,
  renderCard,
  actionsColumnId = 'actions',
  selectionColumnId = 'select',
}: DataTableProps<TData, TValue>) {
  const phone = useIsPhone(
    renderCard !== undefined ||
      filters !== undefined ||
      views !== undefined ||
      conditions !== undefined,
  );
  // With saved views a phone card is built from the view's columns, never from the host's free-form card.
  const viewCard = useMemo(
    () =>
      views
        ? (row: Row<TData>, card: DataTableCardParts) => (
            <TableViewCard
              row={row}
              actions={card.actions}
              skip={[actionsColumnId, selectionColumnId]}
              labelOf={(column) =>
                views.labelOf(column.id) ??
                views.columns.find((spec) => spec.id === column.id)?.label ??
                column.id
              }
            />
          )
        : undefined,
    [views, actionsColumnId, selectionColumnId],
  );
  const cards = phone && (viewCard ?? renderCard);
  return { phone, cards };
}

function resolveState<TData, TValue>(
  table: TableInstance<TData>,
  {
    listState,
    loading,
    data,
    manualPagination = false,
    rowCount,
    filtered = false,
    conditions,
  }: DataTableProps<TData, TValue>,
): ListState {
  const { columnFilters } = table.getState();
  const rows = table.getRowModel().rows;
  // Zero rows under any applied condition mean nothing matched, never that the collection is empty.
  const noRows =
    columnFilters.length || filtered || conditions?.value.length
      ? 'no-results'
      : 'empty';
  if (listState === undefined && loading && !data.length) return 'loading';
  const requestedState = listState ?? 'ready';
  if (requestedState === 'ready' && rows.length) return 'ready';
  if (!['ready', 'empty', 'no-results'].includes(requestedState))
    return requestedState;
  const hasResults = manualPagination
    ? !columnFilters.length && (rowCount ?? 0) > 0
    : table.getPrePaginationRowModel().rows.length > 0;
  if (hasResults) return 'loading';
  return requestedState === 'no-results' ? 'no-results' : noRows;
}

function useReservedSpace(
  showRows: boolean,
  showPagination: boolean,
  cards: boolean,
  state: ListState,
) {
  // A new query hides the previous rows at once; keep their body and footer
  // geometry while it loads so the page below does not jump.
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const cardListRef = useRef<HTMLUListElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const [reserved, setReserved] = useState<{
    readonly body: number;
    readonly footer: number;
  }>();
  if (!showRows && state !== 'loading' && reserved !== undefined)
    setReserved(undefined);
  useEffect(() => {
    const body = bodyRef.current ?? cardListRef.current;
    if (!showRows || !body || typeof ResizeObserver === 'undefined') return;
    const footer = footerRef.current;
    const observer = new ResizeObserver(() => {
      const next = {
        body: body.offsetHeight,
        footer: footer?.offsetHeight ?? 0,
      };
      setReserved((old) =>
        old?.body === next.body && old.footer === next.footer ? old : next,
      );
    });
    observer.observe(body);
    if (footer) observer.observe(footer);
    return () => observer.disconnect();
  }, [showRows, showPagination, cards]);
  const reserving = state === 'loading' && reserved !== undefined;
  return {
    bodyRef,
    cardListRef,
    footerRef,
    reserving,
    height: reserving && reserved.body > 0 ? reserved.body : undefined,
  };
}

type Layout = ReturnType<typeof useColumnLayout>;

function ColumnHeaders<TData>({
  table,
  layout,
  views,
}: {
  table: TableInstance<TData>;
  layout: Layout;
  views?: DataTableViews;
}) {
  const { t } = useTranslation();
  const {
    headerRowRef,
    sizeStyle,
    frozenStyle,
    frozenColumns,
    frozen,
    lastFrozen,
    dragging,
    startResize,
  } = layout;
  return (
    <TableHeader>
      {table.getHeaderGroups().map((headerGroup) => (
        <TableRow key={headerGroup.id} ref={headerRowRef}>
          {headerGroup.headers.map((header) => (
            <TableHead
              key={header.id}
              colSpan={header.colSpan}
              className={columnClass(header.column.columnDef)}
              // Without views the header cell renders exactly as it did before the extension point.
              {...(views
                ? {
                    'data-column': header.column.id,
                    style: {
                      ...sizeStyle(header.column.id),
                      ...frozenStyle(header.column.id),
                    },
                    className: cn(
                      columnClass(header.column.columnDef),
                      views.setColumnWidth && 'relative',
                      frozenColumns.includes(header.column.id) && frozen,
                      header.column.id === lastFrozen && 'border-r',
                    ),
                  }
                : {})}
              aria-sort={
                header.column.getCanSort()
                  ? header.column.getIsSorted() === 'asc'
                    ? 'ascending'
                    : header.column.getIsSorted() === 'desc'
                      ? 'descending'
                      : 'none'
                  : undefined
              }
            >
              {header.isPlaceholder
                ? null
                : flexRender(
                    header.column.columnDef.header,
                    header.getContext(),
                  )}
              {views?.setColumnWidth && !header.isPlaceholder ? (
                <div
                  role='separator'
                  aria-orientation='vertical'
                  aria-label={t('dataTable.resizeColumn', {
                    defaultValue:
                      'Drag to resize; double-click to fit the content',
                  })}
                  data-slot='data-table-resize-handle'
                  className={cn(
                    'absolute top-0 right-0 z-20 h-full w-2 cursor-col-resize touch-none select-none after:absolute after:inset-y-2 after:right-0 after:w-px after:bg-border hover:after:w-0.5 hover:after:bg-primary',
                    dragging?.id === header.column.id &&
                      'after:w-0.5 after:bg-primary',
                  )}
                  onPointerDown={(event) =>
                    startResize(header.column.id, event)
                  }
                  onClick={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    views.setColumnWidth?.(header.column.id, undefined);
                  }}
                />
              ) : null}
            </TableHead>
          ))}
        </TableRow>
      ))}
    </TableHeader>
  );
}

function DataRow<TData, TValue>({
  row,
  options,
  layout,
}: {
  row: Row<TData>;
  options: DataTableProps<TData, TValue>;
  layout: Layout;
}) {
  const { views, getRowProps, onRowClick } = options;
  const {
    sizeStyle,
    frozenStyle,
    frozenColumns,
    frozen,
    lastFrozen,
    widthOf,
    densityCell,
  } = layout;
  const props = getRowProps?.(row);
  return (
    <TableRow
      data-state={row.getIsSelected() ? 'selected' : undefined}
      {...props}
      className={cn(onRowClick && 'cursor-pointer', props?.className)}
      onClick={
        onRowClick
          ? (event) => {
              props?.onClick?.(event);
              if (!event.defaultPrevented) onRowClick(row);
            }
          : props?.onClick
      }
    >
      {row.getVisibleCells().map((cell) => (
        <TableCell
          key={cell.id}
          style={
            views
              ? {
                  ...sizeStyle(cell.column.id),
                  ...frozenStyle(cell.column.id),
                }
              : undefined
          }
          className={
            views
              ? cn(
                  columnClass(cell.column.columnDef),
                  densityCell,
                  widthOf(cell.column.id) !== undefined &&
                    'overflow-hidden text-ellipsis',
                  frozenColumns.includes(cell.column.id) && frozen,
                  cell.column.id === lastFrozen && 'border-r',
                )
              : columnClass(cell.column.columnDef)
          }
        >
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </TableCell>
      ))}
    </TableRow>
  );
}

function CardRows<TData, TValue>({
  table,
  options,
  render,
  cardListRef,
  showFeedback,
}: {
  table: TableInstance<TData>;
  options: DataTableProps<TData, TValue>;
  render: NonNullable<DataTableProps<TData, TValue>['renderCard']>;
  cardListRef: ReturnType<typeof useReservedSpace>['cardListRef'];
  showFeedback: boolean;
}) {
  const { t } = useTranslation();
  const {
    actionsColumnId = 'actions',
    selectionColumnId = 'select',
    variant = 'framed',
    loading,
  } = options;
  const rows = table.getRowModel().rows;
  const selectionHeader = table
    .getHeaderGroups()
    .at(-1)
    ?.headers.find(
      (header) =>
        header.column.id === selectionColumnId && header.column.getIsVisible(),
    );

  return (
    <>
      {selectionHeader ? (
        // Select all on this page stays available without the table header (ui-rules.md M3.2).
        <label
          data-slot='data-table-card-select-all'
          className='mb-2 flex items-center gap-3 rounded-lg border px-4 py-2 text-sm'
        >
          {flexRender(
            selectionHeader.column.columnDef.header,
            selectionHeader.getContext(),
          )}
          {/* Visible and clickable, but not read out: the header checkbox carries its own name, and a label's text
                  would be added to it (Base UI names a checkbox by its enclosing label), reading it twice. */}
          <span aria-hidden='true'>
            {t('dataTable.selectPage', {
              defaultValue: 'Select all on this page',
            })}
          </span>
        </label>
      ) : null}
      <ul
        ref={cardListRef}
        aria-busy={loading}
        // Ruled, the cards are rows edge to edge with a rule above the first, as the ruled-row lists are on a phone;
        // framed, they are cards apart (application change).
        className={cn(
          'flex flex-col',
          variant === 'ruled' ? '-mx-4 border-t sm:-mx-6' : 'gap-2',
          showFeedback && 'mt-2',
        )}
      >
        {rows.map((row) => (
          <DataTableCard
            key={row.id}
            row={row}
            render={render}
            actionsColumnId={actionsColumnId}
          />
        ))}
      </ul>
    </>
  );
}

function DesktopTable<TData, TValue>({
  options,
  table,
  bodyRef,
  showRows,
  indicator,
  feedback,
  height,
}: {
  options: DataTableProps<TData, TValue>;
  table: TableInstance<TData>;
  bodyRef: ReturnType<typeof useReservedSpace>['bodyRef'];
  showRows: boolean;
  indicator: ReactElement;
  feedback: ReactElement | null | undefined;
  height: number | undefined;
}) {
  const { variant = 'framed', views, loading } = options;
  const rows = table.getRowModel().rows;
  const layout = useColumnLayout(table, views);
  const feedbackColumnCount = Math.max(1, table.getVisibleLeafColumns().length);
  return (
    <div
      // The ruled table's look is in styles.css, beside the shared table rules it overrides, which are unlayered.
      data-table-variant={variant}
      className={
        variant === 'ruled'
          ? // Drawn up toward what is above it, as the ruled lists' title row is (`RowTitles`).
            'relative -mx-4 sm:-mx-6 md:-mx-8 md:-mt-4'
          : 'relative overflow-hidden rounded-lg border'
      }
    >
      {/* A retry after a refresh failure is announced by its own toolbar button. */}
      {indicator}
      {/* Only retained rows are busy; a loading body owns its own busy region and status. */}
      <Table aria-busy={loading && showRows}>
        <ColumnHeaders table={table} layout={layout} views={views} />
        {/* Rows on white, whatever the page behind: a list reads as one surface (application change). */}
        <TableBody
          ref={bodyRef}
          className={variant === 'ruled' ? undefined : 'bg-card'}
        >
          {feedback !== undefined ? (
            <TableRow>
              <TableCell
                colSpan={feedbackColumnCount}
                className='p-0'
                style={{ height }}
              >
                {feedback}
              </TableCell>
            </TableRow>
          ) : null}
          {showRows
            ? rows.map((row) => (
                <DataRow
                  key={row.id}
                  row={row}
                  options={options}
                  layout={layout}
                />
              ))
            : null}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * A table driven by TanStack Table with client-side sorting, filtering, column
 * visibility, row selection and pagination, composed from the shadcn `Table`
 * primitive the way the shadcn Data Table guide describes.
 *
 * Column definitions decide what each feature does: sort through
 * `DataTableColumnHeader`, filter from the `toolbar` with
 * `table.getColumn(id)?.setFilterValue(...)`, and select rows with a display
 * column that renders a `Checkbox`.
 */
export function DataTable<TData, TValue = unknown>(
  options: DataTableProps<TData, TValue>,
): ReactElement {
  const {
    className,
    loading,
    loadingIdentity,
    emptyMessage,
    emptyAction,
    placeholder,
    onRetry,
    pagination = true,
    pageSizeOptions,
    summary,
    showSelectedCount = true,
  } = options;
  const { phone, cards } = useCards(options);
  const table = useTableModel(options);
  const rows = table.getRowModel().rows;

  const state = resolveState(table, options);
  const showRows =
    rows.length > 0 && (state === 'ready' || state === 'refresh-failed');
  const showFeedback = !showRows || state === 'refresh-failed';
  // These states replace the table and carry their own Clear filters or Retry.
  const replaced =
    state === 'empty' || state === 'no-results' || state === 'failed';

  const showPagination =
    pagination &&
    (state === 'ready' || (state === 'refresh-failed' && rows.length > 0));

  const { bodyRef, cardListRef, footerRef, reserving, height } =
    useReservedSpace(showRows, showPagination, Boolean(cards), state);
  const feedback =
    state !== 'loading' || loading !== false ? (
      <ListFeedback state={state} identity={loadingIdentity} />
    ) : null;
  const indicator = (
    <RefreshIndicator
      pending={Boolean(loading && showRows && state !== 'refresh-failed')}
      identity={loadingIdentity}
    />
  );
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <DataTableToolbar
        options={options}
        table={table}
        phone={phone}
        cards={Boolean(cards)}
        state={state}
      />
      {replaced ? (
        <ListFeedback
          state={state}
          empty={emptyMessage}
          emptyAction={emptyAction}
          placeholder={placeholder}
          onClear={clearFiltersOf(table, options)}
          onRetry={onRetry}
          busy={loading}
        />
      ) : cards ? (
        <div className='relative'>
          {indicator}
          {showFeedback ? (
            <div className='rounded-lg border' style={{ height }}>
              {feedback}
            </div>
          ) : null}
          {showRows ? (
            <CardRows
              table={table}
              options={options}
              render={cards}
              cardListRef={cardListRef}
              showFeedback={showFeedback}
            />
          ) : null}
        </div>
      ) : (
        <DesktopTable
          options={options}
          table={table}
          bodyRef={bodyRef}
          showRows={showRows}
          indicator={indicator}
          feedback={showFeedback ? feedback : undefined}
          height={height}
        />
      )}
      {/* The summary stays on the pager's left (application addition), in place of the template's toolbar note. */}
      {showPagination || (pagination && reserving) ? (
        <div ref={footerRef} data-slot='data-table-footer'>
          <DataTablePagination
            table={table}
            pageSizeOptions={pageSizeOptions}
            summary={summary}
            showSelectedCount={showSelectedCount}
            disabled={loading || !showPagination}
            countPending={!showPagination}
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * One phone card: the host's `renderCard` and the row's actions cell (ui-rules.md M3.2). Actions the card does not
 * place itself go to its top-right corner, with room kept for them so they never cover its text.
 */
function DataTableCard<TData>({
  row,
  render,
  actionsColumnId,
}: {
  readonly row: Row<TData>;
  readonly render: NonNullable<DataTableProps<TData>['renderCard']>;
  readonly actionsColumnId: string | null;
}): ReactElement {
  const cell =
    actionsColumnId === null
      ? undefined
      : row
          .getVisibleCells()
          .find((candidate) => candidate.column.id === actionsColumnId);
  // Phone tap targets are at least 32px (M8.1), even when the row's cell uses a smaller icon button.
  const actions = cell ? (
    <div
      data-slot='data-table-card-actions'
      className='flex shrink-0 items-center gap-1 [&_button]:min-h-8 [&_button]:min-w-8 [&_a]:min-h-8'
    >
      {flexRender(cell.column.columnDef.cell, cell.getContext())}
    </div>
  ) : null;
  let placed = actions === null;
  const content = render(row, {
    get actions() {
      placed = true;
      return actions;
    },
  });
  return (
    <li
      data-slot='data-table-card'
      data-state={row.getIsSelected() ? 'selected' : undefined}
      className={placed ? undefined : 'relative [&>*:first-child]:pr-14'}
    >
      {content}
      {placed ? null : <div className='absolute top-2 right-2'>{actions}</div>}
    </li>
  );
}

/**
 * A phone card of a table with saved views: the first visible column as its title and the others as label and value
 * pairs, in the view's order and under its display names; hidden columns are left out, as on desktop.
 */
function TableViewCard<TData>({
  row,
  actions,
  skip,
  labelOf,
}: {
  readonly row: Row<TData>;
  readonly actions: ReactNode;
  readonly skip: readonly (string | null)[];
  readonly labelOf: (column: Column<TData, unknown>) => string;
}): ReactElement {
  const [title, ...rest] = row
    .getVisibleCells()
    .filter((cell) => !skip.includes(cell.column.id));
  return (
    <div
      data-slot='table-view-card'
      className='flex flex-col gap-2 rounded-lg border p-3 text-sm'
    >
      <div className='flex items-start justify-between gap-2'>
        {title ? (
          <div className='min-w-0'>
            <div className='text-xs text-muted-foreground'>
              {labelOf(title.column)}
            </div>
            <div className='font-medium break-words'>
              {flexRender(title.column.columnDef.cell, title.getContext())}
            </div>
          </div>
        ) : null}
        {actions}
      </div>
      {rest.length ? (
        <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-1'>
          {rest.map((cell) => (
            <div key={cell.id} className='contents'>
              <dt className='text-muted-foreground'>{labelOf(cell.column)}</dt>
              <dd className='min-w-0 break-words'>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
