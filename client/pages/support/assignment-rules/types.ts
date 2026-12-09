import type { Named } from '../types.js';

// The shapes `/assignmentRules` answers (server report, preset workflows): rules in matching order, each naming what a
// ticket must match and whom it goes to.

export const ASSIGNMENT_STRATEGIES = [
  'fixed',
  'roundRobin',
  'leastLoad',
] as const;
export type AssignmentStrategy = (typeof ASSIGNMENT_STRATEGIES)[number];
// In the channels page's order, entered by hand last: the order the filters and pickers list them in.
export const TICKET_SOURCES = [
  // In the order the Connections page shows the channels.
  'portal',
  'email',
  'form',
  'discord',
  'slack',
  'teams',
  'whatsapp',
  'feishu',
  'wechat',
  'api',
  'manual',
] as const;
export type TicketSource = (typeof TICKET_SOURCES)[number];
export const RULE_PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
export type RulePriority = (typeof RULE_PRIORITIES)[number];
/** The most people a group method takes. */
export const ASSIGNEES_MAX = 20;

export interface TimeWindow {
  /** ISO weekdays: 1 Monday … 7 Sunday. */
  readonly weekdays: readonly number[];
  readonly from: string;
  readonly to: string;
  readonly timezone: string;
}

export interface AssignmentRule {
  readonly id: string;
  readonly name: string;
  /** Its place in the matching order, from 1. */
  readonly number: number;
  readonly sort: number;
  readonly enabled: boolean;
  readonly serviceIds: readonly string[];
  readonly services: readonly Named[];
  readonly tagIds: readonly string[];
  readonly tags: readonly Named[];
  readonly sources: readonly TicketSource[];
  readonly priorities: readonly RulePriority[];
  readonly timeWindow: TimeWindow | null;
  readonly strategy: AssignmentStrategy;
  /** In the rule's order; `enabled` false for someone skipped when choosing. */
  readonly assignees: readonly {
    readonly id: string;
    readonly name: string | null;
    readonly enabled: boolean;
  }[];
  readonly updatedAt: string;
  readonly version: number;
}

export interface AssignmentSetting {
  readonly key: 'assignment';
  readonly values: { readonly enabled: boolean };
  readonly version: number;
}
