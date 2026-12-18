import { createHash } from 'node:crypto';
import { HELP_SPACE } from '../../support/knowledge-spaces.js';

export const SEED = 1367;
export const SCALE = {
  companies: 250,
  contacts: 1000,
  tickets: 5000,
  tasks: 1250,
  approvals: 500,
};

// Independent of generation order. Keep the namespace and sequence when extending a table.
const id = (table: number, n = 1) =>
  `0000${SEED}-0000-4000-${8000 + table}-${String(n).padStart(12, '0')}`;
const rows = <T>(count: number, make: (n: number) => T) =>
  Array.from({ length: count }, (_, index) => make(index + 1));
const time = (n: number, minutes = 0) =>
  new Date(Date.UTC(2026, 0, 1, 0, 30 * n + minutes));
const timestamps = { createdAt: time(0), updatedAt: time(0) };

export const platforms = [
  'discord',
  'feishu',
  'slack',
  'teams',
  'wechat',
  'whatsapp',
];

export function records(admin: string, channels: Map<string, string>) {
  let state = SEED;
  const pick = (size: number) => {
    state = (state * 16807) % 2147483647;
    return state % size;
  };
  // No sign-in credentials or permission grants for the synthetic staff or service identities.
  const user = rows(23, (n) => ({
    id: id(1, n),
    name: `Performance user ${n}`,
    email: `user-${n}@performance.example.test`,
    kind: n <= 20 ? 'person' : 'service',
    ...timestamps,
  }));
  const target = { firstResponse: 60, nextResponse: 240, resolution: 1440 };
  const services = rows(4, (n) => ({
    id: id(2, n),
    name: `Support plan ${n}`,
    sort: n,
    isDefault: n === 1,
    targets: { urgent: target, high: target, normal: target, low: target },
    ...timestamps,
  }));
  const companies = rows(SCALE.companies, (n) => ({
    id: id(3, n),
    name: `Performance company ${n}`,
    ownerId: admin,
    ...timestamps,
  }));
  const companyServices = rows(SCALE.companies, (n) => ({
    id: id(4, n),
    companyId: id(3, n),
    serviceId: id(2, 1 + ((n - 1) % 4)),
    startDate: '2025-01-01',
    endDate: '2030-12-31',
    ...timestamps,
  }));
  const contacts = rows(SCALE.contacts, (n) => ({
    id: id(5, n),
    name: `Contact ${n}`,
    email: `contact-${n}@performance.example.test`,
    companyId: id(3, Math.ceil(n / 4)),
    primary: n % 4 === 1,
    ownerId: admin,
    ...timestamps,
  }));
  const tags = rows(20, (n) => ({
    id: id(6, n),
    name: `Topic ${n}`,
    sort: n,
    ...timestamps,
  }));
  const tickets = rows(SCALE.tickets, (n) => {
    const contact = n === 1 ? 1 : 1 + pick(SCALE.contacts);
    const term = companyServices[Math.floor((contact - 1) / 4)];
    return {
      id: id(7, n),
      number: n,
      title: `Support request #${n}`,
      description: `Account synchronization issue ${n}`,
      companyId: term.companyId,
      contactId: id(5, contact),
      serviceId: term.serviceId,
      priority: ['low', 'normal', 'high', 'urgent'][pick(4)],
      source: ['portal', 'manual', 'api'][pick(3)],
      ownerId: n % 5 === 0 ? null : n % 2 === 1 ? admin : id(1, 1 + pick(20)),
      createdById: admin,
      substatusId: 'substatus-open',
      createdAt: time(n),
      updatedAt: time(n, 4),
      customerActivityAt: time(n, 4),
      firstRespondedAt: time(n, 4),
    };
  });
  const ticketEntries = tickets.flatMap(
    ({ id: ticketId, number: n, contactId }) =>
      ['activity', 'customerMessage', 'note', 'note', 'reply'].map(
        (type, i) => ({
          id: id(8, (n - 1) * 5 + i + 1),
          ticketId,
          at: time(n, i),
          type,
          actorType: i === 1 ? 'customer' : 'person',
          actorId: i === 1 ? contactId : admin,
          content: i === 0 ? null : `Request ${n}, update ${i}`,
          action: i === 0 ? 'created' : null,
          customerVisible: i === 1 || i === 4,
        }),
      ),
  );
  const ticketTags = tickets.map(({ id: ticketId, number: n }) => ({
    id: id(9, n),
    ticketId,
    tagId: id(6, 1 + pick(tags.length)),
    createdAt: time(n),
  }));
  const ticketParticipants = tickets.map(
    ({ id: ticketId, number: n, ownerId }) => ({
      id: id(10, n),
      ticketId,
      userId: ownerId === admin ? id(1, 1 + pick(20)) : admin,
      createdAt: time(n, 2),
    }),
  );
  const tasks = rows(SCALE.tasks, (n) => ({
    id: id(11, n),
    number: n,
    title: `Investigate request ${n}`,
    ownerId: n % 2 ? admin : id(1, 1 + pick(20)),
    createdById: admin,
    createdAt: time(n, 5),
    updatedAt: time(n, 6),
    dueAt: time(n, 1440),
  }));
  const ticketTaskLinks = rows(SCALE.tasks, (n) => ({
    id: id(12, n),
    ticketId: id(7, n),
    taskId: id(11, n),
    createdById: admin,
    createdAt: time(n, 5),
  }));
  const taskEntries = tasks.flatMap(({ id: taskId, number: n }) =>
    ['activity', 'note'].map((type, i) => ({
      id: id(13, n * 2 - 1 + i),
      taskId,
      type,
      actorType: 'person',
      actorId: admin,
      at: time(n, 5 + i),
      action: i ? null : 'created',
      content: i ? `Checked request ${n}` : null,
    })),
  );
  const approvals = rows(SCALE.approvals, (n) => ({
    id: id(14, n),
    number: n,
    itemId: 'approval-item-other',
    ticketId: id(7, n),
    applicantId: admin,
    createdById: admin,
    description: `Review request ${n}`,
    createdAt: time(n, 7),
    updatedAt: time(n, 7),
  }));
  return {
    user,
    services,
    companies,
    companyServices,
    contacts,
    tags,
    tickets,
    ticketEntries,
    ticketTags,
    ticketParticipants,
    tasks,
    ticketTaskLinks,
    taskEntries,
    approvals,
    ...pageRecords(admin, channels),
  };
}

function pageRecords(admin: string, channels: Map<string, string>) {
  // The flat params file binds the same name on multiple pages. Reuse an id across the corresponding tables.
  const ruleId = id(15),
    runId = id(16),
    requestId = id(17);
  const companyId = id(3),
    ticketId = id(7),
    spaceId = id(18),
    docId = id(19);
  const title = 'Account synchronization',
    content = 'Check the account settings and retry synchronization.';
  const contentHash = createHash('sha256').update(content).digest('hex');
  const connections = ['github', ...platforms].map((platform) => ({
    id: platform === 'github' ? id(20) : channels.get(platform)!,
    platform,
    name: `Performance ${platform}`,
    enabled: false,
    state: 'off',
    ...timestamps,
  }));
  const messagingChats = platforms.map((platform, i) => ({
    id: id(21, i + 1),
    platform,
    connectionId: channels.get(platform)!,
    chatId: `group-${i + 1}`,
    name: `Support ${platform}`,
    external: true,
    subjectType: 'company',
    subjectId: companyId,
    locale: 'en-US',
    ...timestamps,
  }));
  return {
    assignmentRules: [
      {
        id: ruleId,
        sort: 1,
        name: 'Performance routing',
        strategy: 'fixed',
        enabled: false,
        serviceIds: [],
        tagIds: [],
        sources: [],
        priorities: [],
        assigneeIds: [admin],
        ...timestamps,
      },
    ],
    connections,
    messagingChats,
    // Disabled metadata only. These invalid digests cannot authenticate or disclose a working key.
    apikey: [admin, id(1, 23), id(1, 21)].map((referenceId, index) => ({
      id: id(31, index + 1),
      referenceId,
      name: `Performance key ${index + 1}`,
      key: `!disabled-${index}`,
      enabled: false,
      ...timestamps,
    })),
    apiKeySystemKeys: [
      {
        identityId: id(1, 23),
        keyId: id(31, 2),
        ownerId: admin,
        createdById: admin,
        ...timestamps,
      },
    ],
    supportImChatContacts: messagingChats.map(({ id: chatId }) => ({
      id: chatId,
      contactId: id(5),
      updatedAt: time(0),
    })),
    channelNotificationRules: [
      {
        id: ruleId,
        event: 'ticketCreated',
        connectionId: channels.get('discord')!,
        channelId: '100000000000000001',
        enabled: false,
        ...timestamps,
      },
    ],
    supportApiClients: [
      {
        id: id(22),
        name: 'Performance API',
        createdById: admin,
        companyId,
        serviceUserId: id(1, 21),
        keyId: id(31, 3),
        webhookEnabled: false,
        ...timestamps,
      },
    ],
    kbSpaces: [{ id: spaceId, ...HELP_SPACE, ...timestamps }],
    kbDocs: [
      {
        id: docId,
        spaceId,
        title,
        slug: 'account-sync',
        contentHash,
        createdById: admin,
        updatedByKind: 'user',
        updatedById: admin,
        ...timestamps,
      },
    ],
    kbDocVersions: [
      {
        id: id(23),
        docId,
        version: 1,
        title,
        content,
        contentHash,
        authorKind: 'user',
        authorId: admin,
        createdAt: time(0),
      },
    ],
    supportKnowledgeSources: [
      {
        id: id(24),
        title,
        url: 'https://docs.example.test/performance',
        kind: 'page',
        frequency: 'weekly',
        enabled: false,
        authorId: admin,
        status: 'idle',
        ...timestamps,
      },
    ],
    supportAgentRuns: rows(500, (n) => ({
      id: id(16, n),
      capability: 'triage',
      ticketId: id(7, n),
      status: 'succeeded',
      settingVersion: 1,
      authorizedById: admin,
      attempts: 1,
      nextAttemptAt: time(n),
      createdAt: time(n),
      startedAt: time(n),
      finishedAt: time(n, 1),
      result: { tags: [], reason: 'Account settings' },
    })),
    supportKnowledgeGaps: [
      {
        id: id(25),
        ticketId,
        runId,
        question: 'How do I synchronize accounts?',
        status: 'open',
        createdAt: time(1, 2),
      },
    ],
    supportEvalRuns: [
      {
        id: runId,
        evalSet: 'ticket-triage',
        environment: 'performance',
        runs: 1,
        cases: 1,
        minPass: 100,
        passOnce: 1,
        passAll: 1,
        passedGate: true,
        status: 'passed',
        startedAt: time(2),
        finishedAt: time(2, 1),
        outcomes: JSON.stringify([
          {
            id: 'sync',
            passed: 1,
            runs: 1,
            problems: [],
            attempts: [{ attempt: 1, problems: [] }],
          },
        ]),
        startedById: admin,
      },
    ],
    supportFormRequests: [
      {
        id: requestId,
        name: 'Visitor',
        email: 'visitor@example.test',
        title,
        description: content,
        state: 'pending',
        createdAt: time(1),
      },
    ],
    ...mail(requestId),
  };
}

function mail(requestId: string) {
  const accountId = id(26),
    identityId = id(27),
    mailboxId = id(28),
    serviceUserId = id(1, 22);
  const address = 'support@example.test',
    displayName = 'Performance mailbox',
    providerName = 'performance';
  const message = {
    id: id(29),
    accountId,
    subject: 'Account synchronization',
    from: { address: 'sender@example.test' },
    to: [{ address }],
    cc: [],
    bcc: [],
    replyTo: [],
    references: [],
    folderIds: [],
    attachments: [],
    text: 'Please help.',
    receivedAt: time(1),
  };
  return {
    supportMailServers: [
      {
        id: id(30),
        key: providerName,
        name: 'Performance mail',
        imapHost: 'imap.example.test',
        imapPort: 993,
        imapSecure: true,
        smtpHost: 'smtp.example.test',
        smtpPort: 465,
        smtpSecure: true,
        sentCopyMode: 'server',
        ...timestamps,
      },
    ],
    mailAccounts: [
      {
        id: accountId,
        userId: serviceUserId,
        providerType: 'imap-smtp',
        providerName,
        address,
        displayName,
        credentialReference: 'unconfigured',
        scopes: [],
        status: 'disabled',
        ...timestamps,
      },
    ],
    mailIdentities: [
      {
        id: identityId,
        accountId,
        address,
        displayName,
        primaryForAccountId: accountId,
        canSend: false,
      },
    ],
    supportMailboxes: [
      {
        id: mailboxId,
        serviceUserId,
        accountId,
        identityId,
        address,
        displayName,
        enabled: false,
        priority: 'normal',
        tagIds: [],
        ...timestamps,
      },
    ],
    supportMailMessages: [
      {
        id: requestId,
        mailboxId,
        dedupKey: message.id,
        messageId: message.id,
        state: 'pending',
        reason: 'MAIL_SENDER_UNKNOWN',
        snapshot: { message, ready: true },
        createdAt: time(1),
      },
    ],
  };
}
