import { flexRender, type Row } from '@tanstack/react-table';
import type { ReactElement, ReactNode } from 'react';

import { cn } from 'cn';

import type { DataTableCardParts } from './data-table.js';

/**
 * A phone card read from a table's own columns, for a list whose rows have no card of their own (an application
 * addition, `.agents/rules/components.md`): the first column as the card's heading with the row's actions beside it,
 * then each other column as a line of its header and its cell, those with no header text, or the actions, left out.
 * Pass it as `DataTable`'s `renderCard`, reading the actions there:
 * `renderCard={(row, card) => <ColumnsCard row={row} card={{ actions: card.actions }} />}`. The table knows the card
 * placed them only when they are read as it is made; a component reads them later, and they would show twice.
 */
export function ColumnsCard<TData>({
  row,
  card,
  className,
  onOpen,
  omit = [],
  labels = {},
}: {
  readonly row: Row<TData>;
  readonly card: DataTableCardParts;
  readonly className?: string;
  /** What a tap on the card opens, as the table row's `onRowClick` does; links and buttons inside keep their own. */
  readonly onOpen?: () => void;
  /** Columns with no place on a card, such as a drag handle, which a phone has no room to drag by. */
  readonly omit?: readonly string[];
  /** Line titles for columns whose header is not text, such as a sortable one's, keyed by column id. */
  readonly labels?: Readonly<Record<string, ReactNode>>;
}): ReactElement {
  const cells = row
    .getVisibleCells()
    .filter(
      (cell) =>
        cell.column.id !== 'actions' &&
        cell.column.id !== 'select' &&
        !omit.includes(cell.column.id),
    );
  const [first, ...rest] = cells;
  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-lg border bg-card px-4 py-3 text-sm',
        onOpen && 'cursor-pointer transition-colors hover:bg-hover',
        className,
      )}
      onClick={
        onOpen
          ? (event) => {
              if (
                (event.target as HTMLElement).closest(
                  'a,button,[role=menuitem]',
                )
              )
                return;
              onOpen();
            }
          : undefined
      }
    >
      <div className='flex min-w-0 items-start gap-2'>
        <div className='min-w-0 flex-1 font-medium'>
          {first
            ? flexRender(first.column.columnDef.cell, first.getContext())
            : null}
        </div>
        {card.actions}
      </div>
      {rest.length > 0 ? (
        <dl className='grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5'>
          {rest.map((cell) => {
            const header = cell.column.columnDef.header;
            const label: ReactNode =
              labels[cell.column.id] ??
              (typeof header === 'string' ? header : null);
            if (label === null) return null;
            return (
              <div key={cell.id} className='contents'>
                <dt className='text-muted-foreground'>{label}</dt>
                {/* A number right-aligned in its column reads from the left beside its title. */}
                <dd className='min-w-0 [&_.text-right]:text-left'>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : null}
    </div>
  );
}
