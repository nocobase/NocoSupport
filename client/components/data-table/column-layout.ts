import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { Table } from '@tanstack/react-table';
import type { DataTableViews } from './data-table.js';

/** Narrowest and widest a dragged column may be, in pixels. */
const MIN_WIDTH = 48;
const MAX_WIDTH = 1200;

const DENSITY_CELL = {
  compact: 'py-1',
  standard: '',
  comfortable: 'py-3',
} as const;

function useColumnResize(views?: DataTableViews) {
  const cleanup = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => cleanup.current?.(), []);
  // Widths stored by the extension, and the one being dragged right now.
  const [dragging, setDragging] = useState<{
    readonly id: string;
    readonly width: number;
  }>();
  const startResize = (id: string, event: ReactPointerEvent<HTMLElement>) => {
    const setWidth = views?.setColumnWidth;
    const cell = event.currentTarget.closest('th');
    if (!setWidth || !cell) return;
    event.preventDefault();
    event.stopPropagation();
    if (cleanup.current) {
      cleanup.current();
      setDragging(undefined);
    }
    const startX = event.clientX;
    const startWidth = cell.offsetWidth;
    let width = startWidth;
    const move = (next: PointerEvent) => {
      width = Math.round(
        Math.min(
          MAX_WIDTH,
          Math.max(MIN_WIDTH, startWidth + next.clientX - startX),
        ),
      );
      setDragging({ id, width });
    };
    const end = () => {
      detach();
      setDragging(undefined);
      if (width !== startWidth) setWidth(id, width);
    };
    // Unmounting discards the preview. Only a completed gesture writes to the view.
    const detach = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      cleanup.current = undefined;
    };
    cleanup.current = detach;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  return { dragging, startResize };
}

export function useColumnLayout<TData>(
  table: Table<TData>,
  views: DataTableViews | undefined,
) {
  const { dragging, startResize } = useColumnResize(views);
  const freezeCount = views
    ? Math.max(0, views.draft.freezeCount ?? (views.draft.freezeFirst ? 1 : 0))
    : 0;
  const frozenColumns = table
    .getVisibleLeafColumns()
    .slice(0, freezeCount)
    .map((column) => column.id);
  const frozenKey = frozenColumns.join('\u0000');
  // The left offset of each frozen column: the widths of the frozen columns before it, measured from the header.
  const headerRowRef = useRef<HTMLTableRowElement>(null);
  const [frozenOffsets, setFrozenOffsets] = useState<Record<string, number>>(
    {},
  );
  const widthOf = (id: string): number | undefined =>
    dragging?.id === id
      ? dragging.width
      : views?.draft.columns.find((column) => column.id === id)?.width;
  const widthKey = views
    ? JSON.stringify(views.draft.columns.map((column) => column.width ?? 0))
    : '';
  useEffect(() => {
    const row = headerRowRef.current;
    const ids = frozenKey ? frozenKey.split('\u0000') : [];
    if (!row || !ids.length) {
      setFrozenOffsets((old) => (Object.keys(old).length ? {} : old));
      return;
    }
    const measure = () => {
      const next: Record<string, number> = {};
      let left = 0;
      for (const id of ids) {
        next[id] = left;
        const cell = row.querySelector<HTMLElement>(
          `th[data-column="${CSS.escape(id)}"]`,
        );
        left += cell?.offsetWidth ?? 0;
      }
      setFrozenOffsets((old) =>
        JSON.stringify(old) === JSON.stringify(next) ? old : next,
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    for (const cell of row.querySelectorAll('th')) observer.observe(cell);
    return () => observer.disconnect();
  }, [frozenKey, widthKey, dragging]);
  const frozenStyle = (id: string) =>
    frozenColumns.includes(id)
      ? { position: 'sticky' as const, left: frozenOffsets[id] ?? 0 }
      : undefined;
  const sizeStyle = (id: string) => {
    const width = widthOf(id);
    return width === undefined
      ? undefined
      : { width, minWidth: width, maxWidth: width };
  };
  const frozen = 'z-10 bg-background';
  const lastFrozen = frozenColumns.at(-1);
  const densityCell = views ? DENSITY_CELL[views.draft.density] : '';
  return {
    headerRowRef,
    dragging,
    startResize,
    widthOf,
    sizeStyle,
    frozenStyle,
    frozenColumns,
    frozen,
    lastFrozen,
    densityCell,
  };
}
