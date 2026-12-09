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

/**
 * The chat channels, each with its page under Support > Channels: the group chats' groups, and the person channels'
 * customers, each of whom stands as a group.
 */
export const IM_GROUP_PROVIDERS = [
  'discord',
  'slack',
  'teams',
  'whatsapp',
  'feishu',
  'wechat',
] as const;
export type ImGroupProvider = (typeof IM_GROUP_PROVIDERS)[number];
/** Each one's path under the API. */
export const IM_GROUP_BASES: Record<ImGroupProvider, string> = {
  feishu: 'supportFeishu',
  slack: 'supportSlack',
  discord: 'supportDiscord',
  teams: 'supportTeams',
  whatsapp: 'supportWhatsapp',
  wechat: 'supportWechat',
};
/** The channels where a customer talks to you alone: each "group" is one customer, bound to a company and contact. */
export const PERSON_PROVIDERS: ReadonlySet<ImGroupProvider> = new Set([
  'whatsapp',
  'wechat',
]);

export interface ImOutletContext {
  readonly reload: () => void;
  readonly groups: readonly ImGroup[] | undefined;
}
