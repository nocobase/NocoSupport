/** What the tag list gives the dialog that opens over it. */
export interface TagsOutletContext {
  /** Refreshes the list in the background. */
  readonly reload: () => void;
  /** Where a new tag goes in the list's order: last. */
  readonly nextSort: number;
}
