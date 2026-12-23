// The staff sidebar's counts, each the total of one list (`GET /supportNavigationCounts`). Pure, so the pages' tests
// can answer the request as the server does.

/**
 * Each count the staff sidebar shows, by the name its entry has there, and the list it is the total of: the query that
 * list sends unfiltered, so a count is what the list shows.
 */
export const NAVIGATION_COUNTS = {
  myTickets: { path: 'tickets', query: { view: 'mine' } },
  'tickets-unassigned': {
    path: 'tickets',
    query: { view: 'unassigned', status: 'unfinished' },
  },
  'tickets-awaitingReply': {
    path: 'tickets',
    query: { view: 'awaitingReply' },
  },
  'tickets-breached': { path: 'tickets', query: { view: 'breached' } },
  'tickets-warning': { path: 'tickets', query: { view: 'warning' } },
  tasks: { path: 'tasks', query: { view: 'mine' } },
  approvals: {
    path: 'approvals',
    query: { view: 'approver', status: 'running' },
  },
  pendingMail: { path: 'pendingMail', query: {} },
  formRequests: { path: 'formRequests', query: { view: 'pending' } },
  knowledgeGaps: { path: 'supportKnowledgeGaps', query: {} },
} as const satisfies Record<
  string,
  { path: string; query: Readonly<Record<string, string>> }
>;

export type NavigationCountName = keyof typeof NAVIGATION_COUNTS;
