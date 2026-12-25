import { createHash } from 'node:crypto';
import { HELP_SPACE } from '../../support/knowledge-spaces.js';

export const SEED = 1367;
export const SCALE = {
  companies: 250,
  contacts: 1000,
  tickets: 5000,
  tasks: 1250,
};

// Independent of generation order. Keep the namespace and sequence when extending a table.
const namespace = {
  user: 1,
  service: 2,
  company: 3,
  term: 4,
  contact: 5,
  tag: 6,
  ticket: 7,
  ticketEntry: 8,
  ticketTag: 9,
  participant: 10,
  task: 11,
  link: 12,
  taskEntry: 13,
  // 14 belonged to the application's own approvals, which the approvals plugin replaced.
  approval: 14,
  rule: 15,
  run: 16,
  request: 17,
  space: 18,
  article: 19,
  connection: 20,
  group: 21,
  apiClient: 22,
  articleVersion: 23,
  source: 24,
  gap: 25,
  account: 26,
  identity: 27,
  mailbox: 28,
  message: 29,
  server: 30,
  apiKey: 31,
};
const id = (table: keyof typeof namespace, n = 1) =>
  `0000${SEED}-0000-4000-${8000 + namespace[table]}-${String(n).padStart(12, '0')}`;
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
  // No sign-in credentials or permission grants for the synthetic staff or service identities, users 1 to 23.
  const user = rows(23, (n) => ({
    id: id('user', n),
    name: `Performance user ${n}`,
    email: `user-${n}@performance.example.test`,
    kind: n <= 20 ? 'person' : 'service',
    ...timestamps,
  }));
  const target = { firstResponse: 60, nextResponse: 240, resolution: 1440 };
  const services = rows(4, (n) => ({
    id: id('service', n),
    name: `Support plan ${n}`,
    sort: n,
    isDefault: n === 1,
    targets: { urgent: target, high: target, normal: target, low: target },
    ...timestamps,
  }));
  const companies = rows(SCALE.companies, (n) => ({
    id: id('company', n),
    name: `Performance company ${n}`,
    ownerId: admin,
    ...timestamps,
  }));
  const companyServices = rows(SCALE.companies, (n) => ({
    id: id('term', n),
    companyId: id('company', n),
    serviceId: id('service', 1 + ((n - 1) % 4)),
    startDate: '2025-01-01',
    endDate: '2030-12-31',
    ...timestamps,
  }));
  const contacts = rows(SCALE.contacts, (n) => ({
    id: id('contact', n),
    name: `Contact ${n}`,
    email: `contact-${n}@performance.example.test`,
    companyId: id('company', Math.ceil(n / 4)),
    primary: n % 4 === 1,
    ownerId: admin,
    portalAccess: false,
    userId: null as string | null,
    ...timestamps,
  }));
  const tags = rows(20, (n) => ({
    id: id('tag', n),
    name: `Topic ${n}`,
    sort: n,
    ...timestamps,
  }));
  const tickets = rows(SCALE.tickets, (n) => {
    const contact = n === 1 ? 1 : 1 + pick(SCALE.contacts);
    const term = companyServices[Math.floor((contact - 1) / 4)];
    return {
      id: id('ticket', n),
      number: n,
      title: `Support request #${n}`,
      description: `Account synchronization issue ${n}`,
      companyId: term.companyId,
      contactId: id('contact', contact),
      serviceId: term.serviceId,
      priority: ['low', 'normal', 'high', 'urgent'][pick(4)],
      source: ['portal', 'manual', 'api'][pick(3)],
      ownerId:
        n % 5 === 0 ? null : n % 2 === 1 ? admin : id('user', 1 + pick(20)),
      createdById: admin,
      substatusId: 'substatus-open',
      createdAt: time(n),
      updatedAt: time(n, 4),
      customerActivityAt: time(n, 4),
      firstRespondedAt: time(n, 4),
    };
  });
  // The first portal ticket's contact may sign in to the portal; which contact that is follows from the random choices.
  const portalContact = contacts.find(
    ({ id: contactId }) =>
      contactId ===
      tickets.find(({ source }) => source === 'portal')?.contactId,
  )!;
  const portalUserId = id('user', 24);
  portalContact.portalAccess = true;
  portalContact.userId = portalUserId;
  user.push({
    id: portalUserId,
    name: portalContact.name,
    email: portalContact.email,
    kind: 'person',
    ...timestamps,
  });
  const ticketParticipants = tickets.map(
    ({ id: ticketId, number: n, ownerId }) => ({
      id: id('participant', n),
      ticketId,
      userId: ownerId === admin ? id('user', 1 + pick(20)) : admin,
      createdAt: time(n, 2),
    }),
  );
  const ticketEntries = tickets.flatMap(
    ({ id: ticketId, number: n, contactId }) =>
      ['activity', 'customerMessage', 'note', 'note', 'reply'].map(
        (type, i) => ({
          id: id('ticketEntry', (n - 1) * 5 + i + 1),
          ticketId,
          at: time(n, i),
          type,
          actorType: i === 1 ? 'customer' : 'person',
          actorId:
            i === 1
              ? contactId
              : i === 2
                ? ticketParticipants[n - 1].userId
                : admin,
          content: i === 0 ? null : `Request ${n}, update ${i}`,
          action: i === 0 ? 'created' : null,
          customerVisible: i === 1 || i === 4,
        }),
      ),
  );
  const ticketTags = tickets.map(({ id: ticketId, number: n }) => ({
    id: id('ticketTag', n),
    ticketId,
    tagId: id('tag', 1 + pick(tags.length)),
    createdAt: time(n),
  }));
  const tasks = rows(SCALE.tasks, (n) => ({
    id: id('task', n),
    number: n,
    title: `Investigate request ${n}`,
    ownerId: n % 2 ? admin : id('user', 1 + pick(20)),
    createdById: admin,
    createdAt: time(n, 5),
    updatedAt: time(n, 6),
    dueAt: time(n, 1440),
  }));
  const ticketTaskLinks = rows(SCALE.tasks, (n) => ({
    id: id('link', n),
    ticketId: id('ticket', n),
    taskId: id('task', n),
    createdById: admin,
    createdAt: time(n, 5),
  }));
  const taskEntries = tasks.flatMap(({ id: taskId, number: n }) =>
    ['activity', 'note'].map((type, i) => ({
      id: id('taskEntry', n * 2 - 1 + i),
      taskId,
      type,
      actorType: 'person',
      actorId: admin,
      at: time(n, 5 + i),
      action: i ? null : 'created',
      content: i ? `Checked request ${n}` : null,
    })),
  );
  return {
    user,
    services,
    companies,
    companyServices,
    contacts,
    supportCustomerAccounts: [{ userId: portalUserId, createdAt: time(0) }],
    tags,
    tickets,
    ticketEntries,
    ticketTags,
    ticketParticipants,
    tasks,
    ticketTaskLinks,
    taskEntries,
    ...pageRecords(admin, channels),
  };
}

function pageRecords(admin: string, channels: Map<string, string>) {
  // The flat params file binds the same name on multiple pages. Reuse an id across the corresponding tables.
  const ruleId = id('rule'),
    runId = id('run'),
    requestId = id('request');
  const companyId = id('company'),
    ticketId = id('ticket'),
    spaceId = id('space'),
    docId = id('article');
  const title = 'Account synchronization',
    content = 'Check the account settings and retry synchronization.';
  const contentHash = createHash('sha256').update(content).digest('hex');
  const connections = ['github', ...platforms].map((platform) => ({
    id: platform === 'github' ? id('connection') : channels.get(platform)!,
    platform,
    name: `Performance ${platform}`,
    enabled: false,
    state: 'off',
    ...timestamps,
  }));
  const messagingChats = platforms.map((platform, i) => ({
    id: id('group', i + 1),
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
    apikey: [admin, id('user', 23), id('user', 21)].map(
      (referenceId, index) => ({
        id: id('apiKey', index + 1),
        referenceId,
        name: `Performance key ${index + 1}`,
        key: `!disabled-${index}`,
        enabled: false,
        ...timestamps,
      }),
    ),
    apiKeySystemKeys: [
      {
        identityId: id('user', 23),
        keyId: id('apiKey', 2),
        ownerId: admin,
        createdById: admin,
        ...timestamps,
      },
    ],
    supportImChatContacts: messagingChats.map(({ id: chatId }) => ({
      id: chatId,
      contactId: id('contact'),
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
        id: id('apiClient'),
        name: 'Performance API',
        createdById: admin,
        companyId,
        serviceUserId: id('user', 21),
        keyId: id('apiKey', 3),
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
        id: id('articleVersion'),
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
        id: id('source'),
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
      id: id('run', n),
      capability: 'triage',
      ticketId: id('ticket', n),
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
        id: id('gap'),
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
  const accountId = id('account'),
    identityId = id('identity'),
    mailboxId = id('mailbox'),
    serviceUserId = id('user', 22);
  const address = 'support@example.test',
    displayName = 'Performance mailbox',
    providerName = 'performance';
  const message = {
    id: id('message'),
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
        id: id('server'),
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
