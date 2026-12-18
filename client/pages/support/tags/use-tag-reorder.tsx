import {
  useListReorder,
  type ListReorderOptions,
} from '../use-list-reorder.js';
import type { Tag } from '../tickets/types.js';

export function useTagReorder(options: ListReorderOptions<Tag>) {
  return useListReorder(options, {
    resource: 'tags',
    dragType: 'application/x-nocosupport-tag',
    handleClass: 'size-7 hover:bg-muted',
    // Inset lines mark the drop edge without changing table row height.
    above: 'shadow-[inset_0_2px_0_var(--primary)]',
    below: 'shadow-[inset_0_-2px_0_var(--primary)]',
  });
}
