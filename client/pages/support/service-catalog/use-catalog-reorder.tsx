import { cn } from 'cn';
import type { Service } from '../types.js';
import {
  useListReorder,
  type ListReorderOptions,
} from '../use-list-reorder.js';

export function useCatalogReorder(options: ListReorderOptions<Service>) {
  const { ordered, rowProps, handle, move } = useListReorder(options, {
    resource: 'services',
    dragType: 'application/x-nocosupport-service',
    handleClass: 'h-7 w-5 hover:bg-hover',
    above:
      'before:absolute before:inset-x-0 before:-top-1.5 before:h-0.5 before:rounded-full before:bg-primary',
    below:
      'after:absolute after:inset-x-0 after:-bottom-1.5 after:h-0.5 after:rounded-full after:bg-primary',
  });
  function itemProps(service: Service, index: number) {
    const props = rowProps(service);
    return {
      wrapper: {
        draggable: false,
        ...props,
        className: cn('relative rounded-lg', props.className),
      },
      reorder: options.enabled
        ? {
            handle: handle(service),
            up: index > 0 ? () => move(service, -1) : undefined,
            down:
              index < ordered.length - 1 ? () => move(service, 1) : undefined,
          }
        : undefined,
    };
  }
  return { ordered, itemProps };
}
