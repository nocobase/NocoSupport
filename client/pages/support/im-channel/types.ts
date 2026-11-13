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
  /** Tickets opened from the group, in any status, and of those the ones not yet done. */
  readonly tickets: number;
  readonly openTickets: number;
  readonly createdAt: string;
}

/** The channels whose groups are group chats, each with its groups page under Service > Channels. */
export const IM_GROUP_PROVIDERS = [
  'feishu',
  'slack',
  'discord',
  'teams',
] as const;
export type ImGroupProvider = (typeof IM_GROUP_PROVIDERS)[number];
/** Each one's path under the API. */
export const IM_GROUP_BASES: Record<ImGroupProvider, string> = {
  feishu: 'supportFeishu',
  slack: 'supportSlack',
  discord: 'supportDiscord',
  teams: 'supportTeams',
};

export interface ImOutletContext {
  readonly reload: () => void;
  readonly groups: readonly ImGroup[] | undefined;
}
