export type Kind = 'page' | 'sitemap';
export type Frequency = 'daily' | 'weekly';

/** One row of `GET /knowledgeSources`. */
export interface Source {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  readonly kind: Kind;
  readonly pathPrefix: string | null;
  /** Folders left out, one per line. */
  readonly excludePaths: string | null;
  readonly frequency: Frequency;
  readonly enabled: boolean;
  readonly status: 'idle' | 'syncing';
  /** While a sync runs, once it has listed its pages: how many there are, and how many it has read. */
  readonly syncTotal: number | null;
  readonly syncDone: number | null;
  readonly lastSyncAt: string | null;
  readonly lastOutcome: 'succeeded' | 'partial' | 'failed' | null;
  readonly lastError: string | null;
  readonly pageCount: number;
  readonly failedCount: number;
}
