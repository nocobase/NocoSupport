import type { PagePermissionTitles } from '@nocobase/app-plugin-authorization/client/settings';

/** Permission labels for application pages without navigation/breadcrumb titles (including overlays).
 * Keys are existing route names; values are application translation keys.
 * Do not add navigation/breadcrumbs or change authorization ids just to name a permission.
 */
export const pagePermissionTitles: PagePermissionTitles = {
  // Tickets settings: the dialogs and the Workflow management tabs have no navigation title of their own.
  ticketTagsNew: 'tags.newTitle',
  workflowDefinitions: 'workflows.tabs.definitions',
  workflowExecutions: 'workflows.tabs.executions',
  // The Agents plugin's skill library: its covering pages for a new skill and for one skill.
  'skills-new': 'agentSettings.skills.newTitle',
  'skills-detail': 'agentSettings.skills.detailTitle',
  // The template detail drawer shares the list page grant.
  notificationTemplate: 'settings.notificationTemplates',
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
