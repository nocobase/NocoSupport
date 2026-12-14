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
import type { Service } from '../types.js';

const DRAG_TYPE = 'application/x-nocosupport-service';

export interface CatalogReorder {
  /** The services in the order to show: the one just dropped already in its new place. */
  readonly ordered: readonly Service[];
  /** What a card's wrapper takes to be dragged and dropped on, and what its card takes to move. */
  readonly itemProps: (
    service: Service,
    index: number,
  ) => {
    readonly wrapper: HTMLAttributes<HTMLDivElement> & { draggable: boolean };
    readonly reorder?: {
      readonly handle: ReactNode;
      readonly up?: () => void;
      readonly down?: () => void;
    };
  };
}

/**
 * Drag-to-reorder for the catalog's cards, through `POST /services/reorder`: every service in its new order with the
 * version read, all moving or none. The handle arms the drag, so selecting and double-clicking in a card still work;
 * the card's menu moves it up or down for the keyboard. Only the whole, unfiltered catalog can be reordered.
 */
export function useCatalogReorder({
  rows,
  enabled,
  reload,
  replaceData,
}: {
  readonly rows: readonly Service[];
  readonly enabled: boolean;
  readonly reload: () => void;
  readonly replaceData: (data: { data: Service[] }) => void;
}): CatalogReorder {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { refresh } = useAuthentication();
  // Shown until the server answers: the order the person dropped.
  const [pending, setPending] = useState<readonly Service[] | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<{
    readonly id: string;
    readonly after: boolean;
  } | null>(null);
  const movingRef = useRef(false);

  const ordered = pending ?? rows;

  const move = useCallback(
    async (service: Service, to: number): Promise<void> => {
      // One move at a time: the next waits for this one's answer.
      if (movingRef.current) return;
      const from = rows.findIndex((item) => item.id === service.id);
      if (from < 0 || to < 0 || to >= rows.length || from === to) return;
      const order = [...rows];
      order.splice(from, 1);
      order.splice(to, 0, service);
      movingRef.current = true;
      setPending(order);
      try {
        const { data } = await api.request<{ data: Service[] }>({
          path: 'services/reorder',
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
          title: t('services.reorder.moved', { name: service.name }),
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
                ? t('services.reorder.changed')
                : status === 403
                  ? t('support.error.forbidden')
                  : t('services.reorder.unknown'),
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

  const itemProps: CatalogReorder['itemProps'] = (service, index) => {
    const isOver = over?.id === service.id && dragging !== service.id;
    const wrapper: HTMLAttributes<HTMLDivElement> & { draggable: boolean } = {
      draggable: enabled && armed === service.id,
      className: cn(
        'relative rounded-lg',
        dragging === service.id && 'opacity-50',
        // Where the dragged card lands: a line above or below this one.
        isOver &&
          (over.after
            ? 'after:absolute after:inset-x-0 after:-bottom-1.5 after:h-0.5 after:rounded-full after:bg-primary'
            : 'before:absolute before:inset-x-0 before:-top-1.5 before:h-0.5 before:rounded-full before:bg-primary'),
      ),
      onDragStart: (event: DragEvent<HTMLDivElement>) => {
        if (!enabled) return;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData(DRAG_TYPE, service.id);
        setDragging(service.id);
      },
      onDragOver: (event: DragEvent<HTMLDivElement>) => {
        if (!dragging) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        const box = event.currentTarget.getBoundingClientRect();
        const after = event.clientY > box.top + box.height / 2;
        if (over?.id !== service.id || over.after !== after)
          setOver({ id: service.id, after });
      },
      onDrop: (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        const moved = rows.find((item) => item.id === dragging);
        const after = over?.after ?? false;
        endDrag();
        if (!moved) return;
        const from = rows.indexOf(moved);
        // The target index once the moved card has left its place.
        let to = index + (after ? 1 : 0);
        if (from < to) to -= 1;
        void move(moved, to);
      },
      onDragEnd: endDrag,
    };
    if (!enabled) return { wrapper };
    return {
      wrapper,
      reorder: {
        handle: (
          // ui-component-exception: A drag grip, not a control: pressing it arms the card's native drag, and the card's Move up and Move down (`up`, `down`) move it for touch, keyboard and assistive technology.
          <span
            role='img'
            aria-label={t('services.reorder.handle', { name: service.name })}
            className='flex h-7 w-5 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-hover active:cursor-grabbing'
            onPointerDown={() => setArmed(service.id)}
            onPointerUp={() => setArmed(null)}
          >
            <GripVerticalIcon className='size-4' />
          </span>
        ),
        up: index > 0 ? () => void move(service, index - 1) : undefined,
        down:
          index < rows.length - 1
            ? () => void move(service, index + 1)
            : undefined,
      },
    };
  };

  return { ordered, itemProps };
}
