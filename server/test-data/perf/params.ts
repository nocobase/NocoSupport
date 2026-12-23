export type Entities = Record<
  string,
  Array<Record<string, string | number | null>>
>;

/** Shared names bind to one representative chain, including ticket, task and the customer's details. */
export function routeParams(
  entities: Entities,
  userId: string,
  skillId: string,
) {
  const first = (table: string) => String(entities[table][0].id);
  const evalSet = 'ticket-triage';
  const runId = first('supportAgentRuns');
  const ticketId = first('tickets');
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
    },
    missing: {
      executionId: 'A ticket assistant execution needs a live model session.',
      token: 'An invitation token is a one-time credential.',
      entryId: 'The legacy Foundation page requires a completed source scan.',
      approvalId:
        'Approvals run on the approvals plugin, whose flow must be active; the dataset submits none.',
      version:
        "The approvals plugin's designer names a flow version, which the startup import assigns; the dataset creates no approval flow of its own.",
      tab: "The approvals plugin's designer tab belongs to a flow version, which the dataset does not name.",
      '@nocobase/app-plugin-authorization:settingsDefaultAccessEdit':
        'No global default access rule is installed.',
    },
  };
}
