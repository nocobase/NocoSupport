// The shapes the group channels' endpoints answer alike (server/routes/support/im-groups.ts).

import type { CompanySummary } from '../types.js';

export interface ImGroup {
  readonly id: string;
  readonly chatId: string;
  readonly name: string | null;
  readonly external: boolean;
  readonly company: Pick<CompanySummary, 'id' | 'name' | 'logo'> | null;
  readonly contact: { readonly id: string; readonly name: string } | null;
  readonly waiting: number;
  readonly failed: number;
  readonly createdAt: string;
}

export interface ImOutletContext {
  readonly reload: () => void;
  readonly groups: readonly ImGroup[] | undefined;
}
