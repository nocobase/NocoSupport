// The checkbox of a task that another platform completes, beside `TASK_CHECKBOX` (task-mark.tsx).

/**
 * Added to the checkbox of a task another platform says is done, such as a GitHub issue's: grey, as it cannot be
 * ticked here, and green once done as any other.
 */
const EXTERNAL_TASK_CHECKBOX =
  'border-muted-foreground/40 hover:bg-transparent data-checked:hover:bg-(--status-success)';

/** Its issue cannot be read (gone, or out of the token's reach): red until it can be again. */
const FAILED_TASK_CHECKBOX =
  'border-destructive hover:bg-transparent data-checked:hover:bg-(--status-success)';

/** The checkbox classes of a task by where it lives: ours, another platform's, or one whose issue cannot be read. */
export function externalCheckbox(
  external: { readonly syncStatus: 'synced' | 'failed' } | null | undefined,
): string | undefined {
  if (!external) return undefined;
  return external.syncStatus === 'failed'
    ? FAILED_TASK_CHECKBOX
    : EXTERNAL_TASK_CHECKBOX;
}
