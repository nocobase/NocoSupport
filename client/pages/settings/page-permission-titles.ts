import type { PagePermissionTitles } from '@nocobase/app-plugin-authorization/client/settings';

/** Permission labels for application pages without navigation/breadcrumb titles (including overlays).
 * Keys are existing route names; values are application translation keys.
 * Do not add navigation/breadcrumbs or change authorization ids just to name a permission.
 */
export const pagePermissionTitles: PagePermissionTitles = {
  // Tickets settings: the dialogs have no navigation title of their own.
  ticketTagsNew: 'tags.newTitle',
  // Channel notifications: the dialog that adds a rule.
  channelNotificationsNew: 'channelNotifications.newTitle',
  // The template detail drawer shares the list page grant.
  // The dialog that starts evaluations over the Evaluations page.
  agentEvalRun: 'agentEvals.runDialog.title',
  // A skill a capability follows or a set evaluates, in a drawer over Agent settings, the Evaluations page, a set's
  // drawer or a set's page.
  agentSettingsSkill: 'agentSettings.skills.detailTitle',
  agentEvalSkill: 'agentSettings.skills.detailTitle',
  agentEvalSetDrawerSkill: 'agentSettings.skills.detailTitle',
  agentSettingsEvalSetSkill: 'agentSettings.skills.detailTitle',
  agentEvalSetSkill: 'agentSettings.skills.detailTitle',
  // How a run went, in a drawer over a capability's result page.
  agentResultsRun: 'agentProcess.title',
};
