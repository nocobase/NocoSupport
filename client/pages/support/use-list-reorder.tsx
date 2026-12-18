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

import { statusOf } from './errors.js';

interface ListItem {
  readonly id: string;
  readonly name: string;
  readonly version: number;
}

export interface ListReorderOptions<T> {
  readonly rows: readonly T[];
  readonly enabled: boolean;
  readonly reload: () => void;
  readonly replaceData: (data: { data: T[] }) => void;
}

/** Both endpoints save the full versioned order atomically. The page decides when the full list is available. */
export function useListReorder<T extends ListItem>(
  { rows, enabled, reload, replaceData }: ListReorderOptions<T>,
  {
    resource,
    dragType,
    handleClass,
    above,
    below,
  }: {
    readonly resource: 'tags' | 'services';
    readonly dragType: string;
    readonly handleClass: string;
    readonly above: string;
    readonly below: string;
  },
) {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { refresh } = useAuthentication();
  const [pending, setPending] = useState<readonly T[] | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<{
    readonly id: string;
    readonly after: boolean;
  } | null>(null);
  const movingRef = useRef(false);

  const ordered = pending ?? rows;

  const moveTo = useCallback(
    async (row: T, to: number): Promise<void> => {
      if (!enabled || movingRef.current) return;
      const from = rows.findIndex((item) => item.id === row.id);
      if (from < 0 || to < 0 || to >= rows.length || from === to) return;
      const order = [...rows];
      order.splice(from, 1);
      order.splice(to, 0, row);
      movingRef.current = true;
      setPending(order);
      try {
        const { data } = await api.request<{ data: T[] }>({
          path: `${resource}/reorder`,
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
          title: t(`${resource}.reorder.moved`, { name: row.name }),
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
                ? t(`${resource}.reorder.changed`)
                : status === 403
                  ? t('support.error.forbidden')
                  : t(`${resource}.reorder.unknown`),
          });
        reload();
      } finally {
        movingRef.current = false;
        setPending(null);
      }
    },
    [api, enabled, resource, refresh, reload, replaceData, rows, t, toaster],
  );

  const endDrag = useCallback(() => {
    setArmed(null);
    setDragging(null);
    setOver(null);
  }, []);

  const rowProps = (row: T): HTMLAttributes<HTMLElement> => {
    if (!enabled) return {};
    const isOver = over?.id === row.id && dragging !== row.id;
    return {
      draggable: armed === row.id,
      className: cn(
        dragging === row.id && 'opacity-50',
        isOver && (over.after ? below : above),
      ),
      onDragStart: (event: DragEvent<HTMLElement>) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData(dragType, row.id);
        setDragging(row.id);
      },
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!dragging) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        const box = event.currentTarget.getBoundingClientRect();
        const after = event.clientY > box.top + box.height / 2;
        if (over?.id !== row.id || over.after !== after)
          setOver({ id: row.id, after });
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        event.preventDefault();
        const moved = rows.find((item) => item.id === dragging);
        const after = over?.after ?? false;
        endDrag();
        if (!moved) return;
        const from = rows.indexOf(moved);
        const index = rows.findIndex((item) => item.id === row.id);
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
    (row: T): ReactNode =>
      enabled ? (
        // ui-component-exception: A drag grip, not a control: pressing it arms the row's native drag, and the row's menu and the keyboard move the row (Move up, Move down) for touch and assistive technology.
        <span
          role='img'
          aria-label={t(`${resource}.reorder.handle`, { name: row.name })}
          className={cn(
            'flex shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground active:cursor-grabbing',
            handleClass,
          )}
          onPointerDown={() => setArmed(row.id)}
          onPointerUp={() => setArmed(null)}
        >
          <GripVerticalIcon className='size-4' />
        </span>
      ) : null,
    [enabled, handleClass, resource, t],
  );

  const move = useCallback(
    (row: T, by: -1 | 1): void => {
      const index = rows.findIndex((item) => item.id === row.id);
      void moveTo(row, index + by);
    },
    [moveTo, rows],
  );

  return { ordered, rowProps, handle, move };
}
