/** Where a gap's answer belongs, as the server's `GapAdvice` says (`server/providers/support-agents/gap-advice.ts`). */
export interface GapAdvice {
  readonly placement: 'existing' | 'external' | 'publish' | 'new';
  /**
   * The article or external page it belongs in, or the internal article to write a public one from; none for a new
   * article.
   */
  readonly target: {
    readonly docId: string;
    readonly title: string;
    readonly scope: string;
    readonly url?: string | null;
  } | null;
  readonly section: string | null;
  readonly title: string | null;
  readonly visibility: 'public' | 'internal' | null;
  readonly reason: string;
  readonly outline: readonly string[];
  /** Text to paste, only when the ticket establishes the answer. */
  readonly content: string | null;
  readonly unknowns: readonly string[];
}

/** One row of `GET /supportKnowledgeGaps`, and `GET /supportKnowledgeGaps/:gapId`. */
export interface KnowledgeGap {
  readonly id: string;
  readonly question: string;
  readonly status: 'open' | 'resolved';
  readonly ticket: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
  } | null;
  /** It came from a ticket the reader may not view, so neither the ticket nor its advice is given. */
  readonly ticketHidden?: boolean;
  readonly createdAt: string;
  readonly advice: GapAdvice | null;
  readonly advisedAt: string | null;
  /** When it was resolved, and by whom. Absent from an older server. */
  readonly resolvedAt?: string | null;
  readonly resolvedBy?: { readonly id: string; readonly name: string } | null;
}

/** Where an article of the knowledge base opens, in its space: the address the draft's citations use. */
export function articlePath(target: NonNullable<GapAdvice['target']>): string {
  const space = target.scope === 'internal' ? 'internal' : 'help';
  return `/knowledge?space=${space}&doc=${encodeURIComponent(target.docId)}`;
}
