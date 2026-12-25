import { SUPPORT_APPROVAL_KEY } from '../../support/approval-flow.js';

export type Entities = Record<
  string,
  Array<Record<string, string | number | null>>
>;

/** Shared names bind to one representative chain, including ticket, task and the customer's details. */
export function routeParams(
  entities: Entities,
  userId: string,
  skillId: string,
  /** What the installation numbers or the random choices decide. */
  installed: { version: string; portalTicketId: string },
) {
  const first = (table: string) => String(entities[table][0].id);
  const evalSet = 'ticket-triage';
  const runId = first('supportAgentRuns');
  const ticketId = first('tickets');
  const approvalId = first('approvalFlowDocuments');
  // The support approval as its designer opens it: the installed version, on the tab of its form.
  const designer = {
    key: SUPPORT_APPROVAL_KEY,
    version: installed.version,
    tab: 'fields',
  };
  const portal = { scope: 'mine', ticketId: installed.portalTicketId };
  const params = {
    userId,
    skillId,
    ticketId,
    runId,
    evalSet,
    contactId: first('contacts'),
    companyId: first('companies'),
    companyServiceId: first('companyServices'),
    taskId: first('tasks'),
    articleId: first('kbDocs'),
    gapId: first('supportKnowledgeGaps'),
    sourceId: first('supportKnowledgeSources'),
    clientId: first('supportApiClients'),
    ruleId: first('assignmentRules'),
    id: first('supportFormRequests'),
    mailboxId: first('supportMailboxes'),
    serverId: first('supportMailServers'),
    groupId: first('messagingChats'),
    connectionId: first('connections'),
    platform: 'github',
    keyId: first('apikey'),
    identityId: first('apiKeySystemKeys'),
    scope: 'mine',
    view: 'all',
    key: 'support-agent',
    capability: 'triage',
    lifecycle: 'tickets',
    recordId: ticketId,
    legacyTicketId: ticketId,
    a: 'sets',
    b: evalSet,
    c: 'history',
    d: 'runs',
    e: runId,
    approvalId,
    version: designer.version,
    tab: designer.tab,
    // The page only sends its visitor on to the Plugins page, whatever entry it names.
    entryId: 'foundation',
  };
  return {
    params,
    // A group belongs to exactly one platform. Pass these overrides to the page collector alongside paramsFile.
    routeBindings: {
      ...Object.fromEntries(
        entities.messagingChats.map((chat) => [
          `nocosupport:${chat.platform}GroupsBinding`,
          { groupId: chat.id },
        ]),
      ),
      'nocosupport:agentEvalsLegacy0': { a: 'run' },
      'nocosupport:agentEvalsLegacy3': {
        a: 'history',
        b: evalSet,
        c: 'runs',
        d: runId,
      },
      // `key` is a role on the role editor, `id` a form request: these pages name something else by them.
      '@nocobase/app-plugin-approvals:approvals-designer-home': {
        key: designer.key,
      },
      '@nocobase/app-plugin-approvals:approvals-designer-version': {
        key: designer.key,
        version: designer.version,
      },
      '@nocobase/app-plugin-approvals:approvals-designer': designer,
      '@nocobase/app-plugin-approvals:approvals-admin-item': { id: approvalId },
      '@nocobase/app-plugin-authz-default-access:settingsDefaultAccessEdit': {
        key: String(entities.authorizationDefaultAccessRules[0].key),
      },
      // Opened as the portal contact, whose ticket is not the staff pages' one.
      'nocosupport:portal-tickets-view': { scope: portal.scope },
      'nocosupport:portal-tickets-view-new': { scope: portal.scope },
      'nocosupport:portal-ticket': portal,
      'nocosupport:portal-ticket-new': portal,
    },
    missing: {
      executionId:
        'A ticket assistant execution is read from the conversation a model wrote through the Agents plugin, which keeps it in its own format and offers no way to import one.',
      token: 'An invitation token is a one-time credential.',
    },
  };
}
