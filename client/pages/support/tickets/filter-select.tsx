/** Every `SelectContent` grows with its options and wraps a long one (guideline I12). */
export const SELECT_CONTENT =
  'w-auto max-w-[min(var(--container-sm),var(--available-width))] min-w-(--anchor-width) [&_[data-slot=select-item]>:first-child]:whitespace-normal';

export interface FilterOption {
  readonly value: string;
  readonly label: string;
}
