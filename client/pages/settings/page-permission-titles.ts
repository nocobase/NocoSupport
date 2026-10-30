import type { PagePermissionTitles } from './page-permissions.js';

/** Permission labels for application pages without navigation/breadcrumb titles (including overlays).
 * Keys are existing route names; values are application translation keys.
 * Do not add navigation/breadcrumbs or change authorization ids just to name a permission.
 */
export const pagePermissionTitles: PagePermissionTitles = {
  // Tickets settings: the dialogs and the Workflow management tabs have no navigation title of their own.
  ticketTagsNew: 'tags.newTitle',
  ticketTagsEdit: 'tags.editTitle',
  ticketStatusesNew: 'ticketStatuses.newTitle',
  ticketStatusesEdit: 'ticketStatuses.editTitle',
  workflowDefinitions: 'workflows.tabs.definitions',
  workflowExecutions: 'workflows.tabs.executions',
};
