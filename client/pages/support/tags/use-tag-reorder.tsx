import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { GripVerticalIcon } from 'lucide-react';
import {
  type DragEvent,
  type HTMLAttributes,
  type ReactNode,
  useCallback,
  useRef,
  useState,
} from 'react';

import { cn } from 'cn';

import { statusOf } from '../errors.js';
import type { Tag } from '../tickets/types.js';

const DRAG_TYPE = 'application/x-nocosupport-tag';

export interface TagReorder {
  /** The tags in the order to show: the one just dropped already in its new place. */
  readonly ordered: readonly Tag[];
  /** What a row takes to be dragged and dropped on. */
  readonly rowProps: (tag: Tag) => HTMLAttributes<HTMLTableRowElement>;
  /** The row's handle, which arms the drag, so clicking a value in the row still edits it. */
  readonly handle: (tag: Tag) => ReactNode;
  /** Moves a tag one place, for the row menu and the keyboard. */
  readonly move: (tag: Tag, by: -1 | 1) => void;
}

/**
 * Drag-to-reorder for the tag list, as the service catalog's cards are reordered, through `POST /tags/reorder`: every
 * tag in its new order with the version read, all moving or none. Only the whole list in its own order can be
 * reordered, so the page passes `enabled` false while it is searched or sorted by another column.
 */
export function useTagReorder({
  rows,
  enabled,
  reload,
  replaceData,
}: {
  readonly rows: readonly Tag[];
  readonly enabled: boolean;
  readonly reload: () => void;
  readonly replaceData: (data: { data: Tag[] }) => void;
}): TagReorder {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { refresh } = useAuthentication();
  const [pending, setPending] = useState<readonly Tag[] | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<{
    readonly id: string;
    readonly after: boolean;
  } | null>(null);
  const movingRef = useRef(false);

  const ordered = pending ?? rows;

  const moveTo = useCallback(
    async (tag: Tag, to: number): Promise<void> => {
      if (movingRef.current) return;
      const from = rows.findIndex((item) => item.id === tag.id);
      if (from < 0 || to < 0 || to >= rows.length || from === to) return;
      const order = [...rows];
      order.splice(from, 1);
      order.splice(to, 0, tag);
      movingRef.current = true;
      setPending(order);
      try {
        const { data } = await api.request<{ data: Tag[] }>({
          path: 'tags/reorder',
          method: 'POST',
          json: {
            order: order.map((item) => ({
              id: item.id,
              version: item.version,
            })),
          },
        });
        replaceData({ data });
        toaster.show({
          type: 'success',
          title: t('tags.reorder.moved', { name: tag.name }),
        });
      } catch (failure: unknown) {
        const status = statusOf(failure);
        if (status === 401)
          toaster.show({
            type: 'error',
            title: t('status.sessionExpired'),
            action: {
              label: t('actions.signInAgain'),
              onClick: () => void refresh(),
            },
          });
        else
          toaster.show({
            type: status === 409 ? 'info' : 'error',
            title:
              status === 409
                ? t('tags.reorder.changed')
                : status === 403
                  ? t('support.error.forbidden')
                  : t('tags.reorder.unknown'),
          });
        reload();
      } finally {
        movingRef.current = false;
        setPending(null);
      }
    },
    [api, refresh, reload, replaceData, rows, t, toaster],
  );

  const endDrag = useCallback(() => {
    setArmed(null);
    setDragging(null);
    setOver(null);
  }, []);

  const rowProps = (tag: Tag): HTMLAttributes<HTMLTableRowElement> => {
    if (!enabled) return {};
    const isOver = over?.id === tag.id && dragging !== tag.id;
    return {
      draggable: armed === tag.id,
      className: cn(
        dragging === tag.id && 'opacity-50',
        // Where the dragged row lands: a line along this row's top or bottom edge.
        isOver &&
          over.after &&
          // ui-component-exception: The drop line along the row's bottom edge: an inset shadow draws it inside the table row without moving the table, which no shadow of the scale does.
          'shadow-[inset_0_-2px_0_var(--primary)]',
        isOver &&
          !over.after &&
          // ui-component-exception: The drop line along the row's top edge: an inset shadow draws it inside the table row without moving the table, which no shadow of the scale does.
          'shadow-[inset_0_2px_0_var(--primary)]',
      ),
      onDragStart: (event: DragEvent<HTMLTableRowElement>) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData(DRAG_TYPE, tag.id);
        setDragging(tag.id);
      },
      onDragOver: (event: DragEvent<HTMLTableRowElement>) => {
        if (!dragging) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        const box = event.currentTarget.getBoundingClientRect();
        const after = event.clientY > box.top + box.height / 2;
        if (over?.id !== tag.id || over.after !== after)
          setOver({ id: tag.id, after });
      },
      onDrop: (event: DragEvent<HTMLTableRowElement>) => {
        event.preventDefault();
        const moved = rows.find((item) => item.id === dragging);
        const after = over?.after ?? false;
        endDrag();
        if (!moved) return;
        const from = rows.indexOf(moved);
        const index = rows.findIndex((item) => item.id === tag.id);
        // The target index once the moved row has left its place.
        let to = index + (after ? 1 : 0);
        if (from < to) to -= 1;
        void moveTo(moved, to);
      },
      onDragEnd: endDrag,
    };
  };

  // `handle` and `move` are stable while the list stays the same: the list's columns use them, and a new column renders
  // its cells anew, which would close a value being edited.
  const handle = useCallback(
    (tag: Tag): ReactNode =>
      enabled ? (
        // ui-component-exception: A drag grip, not a control: pressing it arms the row's native drag, and the row's menu and the keyboard move the tag (Move up, Move down) for touch and assistive technology.
        <span
          role='img'
          aria-label={t('tags.reorder.handle', { name: tag.name })}
          className='flex size-7 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing'
          onPointerDown={() => setArmed(tag.id)}
          onPointerUp={() => setArmed(null)}
        >
          <GripVerticalIcon className='size-4' />
        </span>
      ) : null,
    [enabled, t],
  );

  const move = useCallback(
    (tag: Tag, by: -1 | 1): void => {
      const index = rows.findIndex((item) => item.id === tag.id);
      void moveTo(tag, index + by);
    },
    [moveTo, rows],
  );

  return { ordered, rowProps, handle, move };
}
