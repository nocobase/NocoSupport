import type { IssueAssignee } from '@nocobase/app-plugin-issue-tracking/server';

/**
 * The people a demo connection says a new issue can be given to, on every platform it plays: made-up engineers, so the
 * demo's form offers someone to pick and nothing reaches a platform.
 */
export const DEMO_ASSIGNEES: readonly IssueAssignee[] = [
  { id: 'lin-hao', name: '林浩', detail: 'lin-hao@perchwood.demo.example' },
  { id: 'zhou-yan', name: '周岩', detail: 'zhou-yan@perchwood.demo.example' },
  { id: 'gu-ning', name: '顾宁', detail: 'gu-ning@perchwood.demo.example' },
];

/** The name a demo issue shows for the person picked on the form, or nobody. */
export const demoAssigneeName = (id: string | undefined): string | null =>
  DEMO_ASSIGNEES.find((person) => person.id === id)?.name ?? null;
