import type {
  DemoApproval,
  DemoContent,
  DemoMail,
  DemoTask,
  DemoTicket,
} from './content/types.js';

/**
 * The story as it stood the moment one of its tickets came in, for recording what the agents find on it then
 * (`cli/commands/demo-replay.ts`): what happened before, and that ticket as its customer sent it. Everything later is
 * left out, so a run reads no ticket, step, task or approval that did not exist yet. Times stay relative to the
 * import, so `hoursAgo`, the ticket's own, says how far to move the import's moment for the ticket to come in now.
 */
export function storyBefore(
  content: DemoContent,
  key: string,
): { readonly content: DemoContent; readonly hoursAgo: number } {
  const target = content.tickets.find((ticket) => ticket.key === key);
  if (!target) throw new Error(`No demo ticket is called ${key}.`);
  const cutoff = target.createdHoursAgo;
  // Hours ago `at` hours after something created `created` hours ago: before the ticket came in when more than it.
  const before = (created: number, at = 0) => created - at > cutoff;
  const tickets: DemoTicket[] = [];
  for (const ticket of content.tickets) {
    if (ticket.key === key) {
      tickets.push(asSent(ticket));
      continue;
    }
    if (!before(ticket.createdHoursAgo)) continue;
    const created = ticket.createdHoursAgo;
    tickets.push({
      ...ticket,
      steps: ticket.steps.filter((step) => before(created, step.at)),
      triages: ticket.triages?.filter((triage) => before(created, triage.at)),
      investigation:
        ticket.investigation && before(created, ticket.investigation.at)
          ? ticket.investigation
          : undefined,
      noSimilar:
        ticket.noSimilar && before(created, ticket.noSimilar.at)
          ? ticket.noSimilar
          : undefined,
      brief: undefined,
      customerReply:
        ticket.customerReply && before(created, ticket.customerReply.at)
          ? ticket.customerReply
          : undefined,
    });
  }
  const kept = new Set(tickets.map((ticket) => ticket.key));
  const tasks: DemoTask[] = content.tasks
    .filter((task) => before(task.createdHoursAgo))
    .map((task) => ({
      ...task,
      tickets: task.tickets.filter((ticket) => kept.has(ticket)),
      notes: task.notes.filter((note) => before(task.createdHoursAgo, note.at)),
      doneAt:
        task.doneAt !== undefined && before(task.createdHoursAgo, task.doneAt)
          ? task.doneAt
          : undefined,
    }));
  const approvals: DemoApproval[] = content.approvals
    .filter(
      (approval) =>
        kept.has(approval.ticket) &&
        approval.ticket !== key &&
        before(approval.createdHoursAgo),
    )
    .map((approval) => {
      const submitted =
        approval.submitAt !== undefined &&
        before(approval.createdHoursAgo, approval.submitAt);
      const decided =
        approval.decideAt !== undefined &&
        before(approval.createdHoursAgo, approval.decideAt);
      if (approval.outcome === 'draft' || !submitted)
        return {
          ...approval,
          outcome: 'draft' as const,
          submitAt: undefined,
          decideAt: undefined,
          comment: undefined,
        };
      if (approval.outcome === 'pending' || !decided)
        return {
          ...approval,
          outcome: 'pending' as const,
          decideAt: undefined,
          comment: undefined,
        };
      return approval;
    });
  const mails: DemoMail[] = content.mails.filter(
    (mail) =>
      before(mail.receivedHoursAgo) &&
      (mail.answers === undefined ||
        (mail.answers !== key && kept.has(mail.answers))) &&
      (typeof mail.inReplyTo !== 'object' ||
        (mail.inReplyTo.ticket !== key && kept.has(mail.inReplyTo.ticket))) &&
      (mail.case.kind !== 'ignored' || before(mail.case.hoursAgo)),
  );
  return {
    hoursAgo: cutoff,
    content: {
      ...content,
      tickets,
      tasks,
      approvals,
      mails,
      groupings: content.groupings?.filter(
        (grouping) =>
          before(grouping.hoursAgo) &&
          grouping.tickets.every(
            (ticket) => kept.has(ticket) && ticket !== key,
          ),
      ),
      imGroups: content.imGroups.map((group) => ({
        ...group,
        waiting: group.waiting?.filter((message) => before(message.hoursAgo)),
      })),
      formRequests: content.formRequests.filter((request) =>
        before(request.hoursAgo),
      ),
      apiClients: content.apiClients.map((client) => ({
        ...client,
        refusal:
          client.refusal && before(client.refusal.hoursAgo)
            ? client.refusal
            : undefined,
      })),
    },
  };
}

/** The whole story with no summary recorded on one ticket, for a run to write one over its whole timeline. */
export function storyWithoutBrief(
  content: DemoContent,
  key: string,
): DemoContent {
  if (!content.tickets.some((ticket) => ticket.key === key))
    throw new Error(`No demo ticket is called ${key}.`);
  return {
    ...content,
    tickets: content.tickets.map((ticket) =>
      ticket.key === key ? { ...ticket, brief: undefined } : ticket,
    ),
  };
}

/**
 * The whole story with nothing the customer agent prepared on one ticket, for a run to prepare it again after its
 * customer's latest message, which is the newest thing the conversation holds on a ticket nobody has taken up.
 */
export function storyWithoutCustomerReply(
  content: DemoContent,
  key: string,
): DemoContent {
  if (!content.tickets.some((ticket) => ticket.key === key))
    throw new Error(`No demo ticket is called ${key}.`);
  return {
    ...content,
    tickets: content.tickets.map((ticket) =>
      ticket.key === key ? { ...ticket, customerReply: undefined } : ticket,
    ),
  };
}

/**
 * A story with articles left out, as before they were written: a gap the ticket found is filled by them later.
 */
export function storyWithoutArticles(
  story: { readonly content: DemoContent; readonly hoursAgo: number },
  keys: readonly string[],
): { readonly content: DemoContent; readonly hoursAgo: number } {
  const without = new Set(keys.map((key) => key.trim()).filter(Boolean));
  for (const key of without)
    if (!story.content.articles.some((article) => article.key === key))
      throw new Error(`No demo article is called ${key}.`);
  return {
    ...story,
    content: {
      ...story.content,
      articles: story.content.articles.filter(
        (article) => !without.has(article.key),
      ),
    },
  };
}

/**
 * A ticket as its customer sent it: no step after the first message, normal and untagged, with nothing the agents
 * recorded on it, so the triage that runs as it comes in sets its priority and tags itself.
 */
function asSent(ticket: DemoTicket): DemoTicket {
  return {
    ...ticket,
    priority: 'normal',
    tags: [],
    steps: [],
    triages: undefined,
    investigation: undefined,
    noSimilar: undefined,
    brief: undefined,
    customerReply: undefined,
    translatedInto: undefined,
  };
}
