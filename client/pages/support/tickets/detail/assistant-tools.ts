/**
 * The ticket assistant's tools the pages have a name for (`ticketAgent.tools.<name>`). An answer's own list and the
 * process drawer read this one list, so a tool added to the assistant is named in both; any other name shows as it is.
 */
export const ASSISTANT_TOOLS = [
  'support_get_ticket',
  'support_company_tickets',
  'support_search_knowledge',
  'support_read_article',
  'support_add_note',
  'support_add_tags',
  'support_draft_task',
  'support_github_search_issues',
  'support_github_read_issue',
  'support_github_changes_since',
  'support_github_search_code',
  'support_github_read_file',
] as const;
