// The shape of the demo dataset's content, one file per language (`zh-CN.ts`, and `en-US.ts`, which tells the same
// story: the same keys, relations and timing, translated). Times are hours relative to the import, so
// SLA timers, due dates and service terms look alive whenever it is imported.

import type { AckLanguage } from '../../acknowledgements.js';
import type { SourceCheck } from '../../../providers/support-agents/investigation.js';
import type { Priority, TagColor } from '../../values.js';

export const DEMO_LANGUAGES = ['zh-CN', 'en-US'] as const;
export type DemoLanguage = (typeof DEMO_LANGUAGES)[number];

/** The demo's colleagues: one supervisor and two agents, each a demo account. */
export type DemoStaffKey = 'supervisor' | 'agentA' | 'agentB';
/** Who tickets can go to: those, and `admin`, the installation's own administrator, not a demo account. */
export type StaffKey = DemoStaffKey | 'admin';

export interface DemoStaff {
  readonly key: DemoStaffKey;
  /** The same in every language: the accounts are found again by it on a later import. */
  readonly username: string;
  readonly name: string;
  readonly permissionSet: 'support-supervisor' | 'support-agent';
}

export type ServiceKey = 'standard' | 'premium' | 'basic';

export interface DemoService {
  readonly key: ServiceKey;
  /** Found by name: a catalog entry of that name, real or not, is used as it is. */
  readonly name: string;
  readonly description: string;
}

export interface DemoTag {
  readonly key: string;
  /** Found by name, as the services are. */
  readonly name: string;
  readonly color: TagColor;
  readonly description: string;
}

export interface DemoCompany {
  readonly key: string;
  readonly name: string;
  /** What the team calls it; lists and ticket rows show it. */
  readonly shortName: string;
  readonly type: 'direct' | 'partner' | 'distributor' | 'other';
  readonly industry: string;
  /** The province, by its ISO 3166-2 code (`CN-32`); the company is in China. */
  readonly state: string;
  readonly city: string;
  readonly address: string;
  readonly website: string | null;
  /** A LinkedIn company page at a made-up name. */
  readonly linkedin: string | null;
  readonly employees: string;
  /** In yuan, as decimal text. */
  readonly annualRevenue: string | null;
  readonly description: string;
  readonly owner: StaffKey;
  readonly shareTickets: boolean;
}

export interface DemoContact {
  readonly key: string;
  readonly company: string;
  readonly name: string;
  readonly jobTitle: string;
  readonly phone: string | null;
  /** At a `.example` domain; a portal contact's is the demo account's sign-in. */
  readonly email: string | null;
  readonly gender: 'unknown' | 'male' | 'female';
  readonly employed: boolean;
  readonly primary: boolean;
  /** Signs in to the customer portal with a demo account. */
  readonly portal: boolean;
}

export interface DemoTerm {
  readonly company: string;
  readonly service: ServiceKey;
  /** Days from the import's day; negative is in the past. */
  readonly startDays: number;
  readonly endDays: number;
}

/** What happens on a ticket, `at` hours after it was created, `by` a colleague (the owner when left out). */
/**
 * A small synthetic file a customer message carries: the company's logo as a PNG (`logos.ts`), or a text file written
 * here, named for what the conversation is about.
 */
export type DemoAttachment =
  | { readonly kind: 'logo'; readonly name: string }
  | {
      readonly kind: 'text';
      readonly name: string;
      readonly mimeType: 'text/csv' | 'text/plain';
      readonly text: string;
    };

export type DemoStep = { readonly at: number; readonly by?: StaffKey } & (
  | {
      readonly kind: 'customer';
      readonly text: string;
      /** Prewritten translation into the dataset's team language. */
      readonly translation?: string;
      /** Translations into other languages, by target language, as the ticket's `translatedInto` are made. */
      readonly translatedInto?: Readonly<Record<string, DemoTranslatedPiece>>;
      /** On an email ticket: it came as a reply by mail, filed into the ticket by itself. */
      readonly viaMail?: boolean;
      /** Small, local demo files owned by this customer message. */
      readonly attachments?: readonly DemoAttachment[];
      /** On a ticket from a group: another of the group's members wrote it, by contact key, so it is signed. */
      readonly from?: string;
    }
  | {
      readonly kind: 'reply';
      readonly text: string;
      /**
       * To a customer who writes another language: what the colleague wrote in the team's, before translating it into
       * `text`, kept for the team beside what was sent, as the reply box keeps a translated reply's.
       */
      readonly original?: string;
      /**
       * On a ticket from a group: `inChannel`, the colleague wrote it in the group itself, which the ticket took in;
       * `failed`, its send never got through, so it waits to be retried. Otherwise it was sent there.
       */
      readonly chat?: 'inChannel' | 'failed';
    }
  | { readonly kind: 'note'; readonly text: string }
  | { readonly kind: 'assign'; readonly to: StaffKey }
  /** Colleagues brought in to follow the ticket, beside those already on it. */
  | { readonly kind: 'participants'; readonly add: readonly StaffKey[] }
  | {
      readonly kind: 'pause';
      readonly substatus: 'waitingCustomer' | 'scheduled';
      /** For `scheduled`: hours from the import when it wakes. */
      readonly untilHours?: number;
    }
  | { readonly kind: 'complete'; readonly substatus?: 'resolved' | 'closed' }
  | { readonly kind: 'customerResolved' }
  /** Closed by the system for no reply; it must have waited for the customer as long as the installation asks. */
  | { readonly kind: 'autoClose' }
  | { readonly kind: 'reopen' }
);

export interface DemoTicket {
  readonly key: string;
  readonly company: string;
  readonly contact: string;
  /**
   * The service it follows when that is not what a new ticket gets: a term that lapsed or has not begun, which only the
   * catalog's default would otherwise show, whatever the installation has made its default.
   */
  readonly service?: ServiceKey;
  readonly title: string;
  readonly description: string;
  readonly priority: Priority;
  /**
   * `portal`: the contact submitted it and writes their messages themselves; it must be a portal contact. `feishu`: the
   * contact opened a topic in `group`, which every customer message after it was written in. `form`: the contact filled
   * in the web form (`form` says what they typed), answered by mail from the demo mailbox, as the form is. `api`: the
   * company's own system (`apiClient`) created it for the contact and writes their messages, under its `externalId`.
   * `slack`, `discord` and `teams` likewise from a channel; `wechat` and `whatsapp` from the contact's own conversation
   * with the WeCom customer service account or the WhatsApp number (`group`, a person channel's chat).
   */
  readonly source:
    | 'manual'
    | 'portal'
    | 'email'
    | 'feishu'
    | 'slack'
    | 'discord'
    | 'teams'
    | 'wechat'
    | 'whatsapp'
    | 'form'
    | 'api';
  /** The API access an `api` ticket came through, by key, and that system's own number for it. */
  readonly apiClient?: string;
  readonly externalId?: string;
  /**
   * What a `form` ticket's person filled in besides its title and description, as they wrote it: the address is the
   * contact's. `claimedBy` made it a ticket, as every request waits for a person.
   */
  readonly form?: { readonly name: string; readonly company?: string };
  /** The group, channel or person's conversation a ticket from a chat channel came from. */
  readonly group?: string;
  readonly language?: AckLanguage;
  /** A stored translation of the customer's opening message. */
  readonly translation?: { readonly title: string; readonly text: string };
  readonly tags: readonly string[];
  /** The owner it is created with; a portal ticket starts without one. */
  readonly owner: StaffKey | null;
  /** Who entered a manual ticket. */
  readonly createdBy: StaffKey;
  readonly createdHoursAgo: number;
  readonly steps: readonly DemoStep[];
  /**
   * Merged into another ticket of the same contact, by key, after its steps: `at` is hours after this one was created.
   * The other must have come in earlier. Nothing the agents found is recorded on it, as they leave a merged ticket.
   */
  readonly mergedInto?: {
    readonly ticket: string;
    readonly at: number;
    readonly by: StaffKey;
  };
  /**
   * An email ticket's first mail opened it by itself; with this, it waited in pending mail until this colleague made
   * it a ticket by hand. A `form` ticket always has one.
   */
  readonly claimedBy?: StaffKey;
  /**
   * The triage that ran on it as it came in, as a real run of the shipped skill found it: the agent sets the tags and
   * priority itself, and the timeline holds those changes. It sets only what the ticket does not already have.
   */
  readonly triages?: readonly DemoTriage[];
  /**
   * The look into it as it came in, as a real run of the shipped skill found it: an internal note of the agent's on the
   * timeline, with the summary and what to avoid on the ticket's Agent card. A ticket is looked into once.
   */
  readonly investigation?: DemoInvestigation;
  /**
   * Where it stands and what to do next, as a real run of the shipped brief skill wrote them over its whole timeline,
   * so its Agent card shows a summary without a model having to write one when the page opens.
   */
  readonly brief?: DemoBrief;
  /**
   * What the customer agent, on trial, made of its customer's latest message, as a real run of the shipped auto-reply
   * skill did: a draft waiting for a person, or a handover with its reason, and what the help center should have
   * answered as a knowledge gap. Only on a ticket no colleague has taken up, as only those ask it.
   */
  readonly customerReply?: DemoCustomerReply;
  /**
   * Its title and opening translated into languages other than the team's, by target language, as real runs of the
   * shipped translation skill made them, for a colleague reading in that language. The team's is `translation`.
   */
  readonly translatedInto?: Readonly<
    Record<
      string,
      {
        readonly title: DemoTranslatedPiece;
        readonly opening: DemoTranslatedPiece;
      }
    >
  >;
  /**
   * The look for the same problem that ran as it came in and found no ticket it was sure of, as a real run of the
   * shipped skill did, so its Agent card says so rather than that it was never looked for, and shows the tickets it was
   * not sure of for a person to answer. A look that found some is one of `groupings`.
   */
  readonly noSimilar?: DemoNoSimilar;
}

/** A look for the same problem on one ticket, as it came in, that found none it was sure of. */
export interface DemoNoSimilar {
  /** Hours after the ticket was created. */
  readonly at: number;
  /** The other tickets it was compared with, by key, as the run read them. */
  readonly compared: readonly string[];
  /** The model it ran on, as service/model. */
  readonly model: string;
  /** The version of the grouping skill the run followed, as its run records it. */
  readonly skillVersion: string;
  /**
   * The tickets it was not sure report the same problem, as the run answered them: recorded as `maybeSame`
   * suggestions, pending, for a person to say whether they do.
   */
  readonly unsure?: DemoUnsure;
}

/** What a look for the same problem was not sure of. */
export interface DemoUnsure {
  /** The other tickets, by key. */
  readonly tickets: readonly string[];
  /** Why it was not sure, as the run wrote it. */
  readonly reason: string;
  /** What the problem would be called, as the run wrote it, for the group a person makes by saying they are one. */
  readonly theme: string;
}

/**
 * A ticket's summary with its next step, as a real run of the shipped `ticket-brief` skill wrote it once the story's
 * timeline stood whole. `{{task:<key>}}` in it stands for that task's number (`T-<number>`), which an installation
 * gives the demo's tasks as they are made.
 */
/** One piece the customer wrote, as a real run of the translation skill translated it (its `TranslationResult`). */
export interface DemoTranslatedPiece {
  /** The language the customer wrote it in, as the run found it. */
  readonly language: string | null;
  /** A language the customer asked to be answered in, when they did. */
  readonly requested: string | null;
  readonly title: string | null;
  readonly text: string | null;
  /** The model it ran on, as service/model. */
  readonly model: string;
}

/** What the customer agent prepared on trial: the run's result, with the articles it cites by the story's keys. */
export interface DemoCustomerReply {
  /** Hours after the ticket was created: just after its customer's latest message, which it answers. */
  readonly at: number;
  /** The reply, without the help center links the import adds for what it cites; empty when it handed over. */
  readonly text: string;
  readonly answerable: boolean;
  /** What the help center should have answered, noted as a knowledge gap. */
  readonly gap: string | null;
  /** The demo articles it rests on, by key. */
  readonly citations: readonly string[];
  readonly handoff: { readonly reason: string; readonly note: string } | null;
  readonly courtesy?: boolean;
  readonly asks?: boolean;
  /** Why its words kept it for a person (`heldByItsWords`), which made it a handover. */
  readonly held?: string;
  /** The model it ran on, as service/model. */
  readonly model: string;
  /** The version of the auto-reply skill the run followed. */
  readonly skillVersion: string;
  /** Where the gap it noted belongs and what to write, as the supervisor asked on the Knowledge gaps page. */
  readonly advice?: DemoGapAdvice;
  /**
   * The gap it noted was filled later: the article it lacked was written (the replay left that article out), and the
   * supervisor marked it resolved. The ticket was long taken up then, so its owner hears nothing of the handover.
   */
  readonly resolved?: {
    /** Hours after the ticket was created. */
    readonly at: number;
    /** The article that answers it now, by key. */
    readonly article: string;
  };
}

/** A recorded real run of the knowledge-gap-advice skill (`GapAdvice`), its article named by key. */
export interface DemoGapAdvice {
  /** Hours after the ticket was created. */
  readonly at: number;
  readonly placement: 'existing' | 'external' | 'publish' | 'new';
  /** The demo article it names, by key; none for a new article. */
  readonly target: string | null;
  readonly section: string | null;
  readonly title: string | null;
  readonly visibility: 'public' | 'internal' | null;
  /** `{{ticket:key}}` and `{{task:key}}` stand for the story's records, read as their numbers. */
  readonly reason: string;
  readonly outline: readonly string[];
  readonly content: string | null;
  readonly unknowns: readonly string[];
  /** The model it ran on, as service/model. */
  readonly model: string;
  /** The version of the knowledge-gap-advice skill the run followed. */
  readonly skillVersion: string;
}

export interface DemoBrief {
  /** Hours after the ticket was created; after everything on its timeline. */
  readonly at: number;
  readonly summary: string;
  /** The model it ran on, as service/model. */
  readonly model: string;
  /** The version of the brief skill the run followed, as its run records it. */
  readonly skillVersion: string;
}

/**
 * Tickets of the story that report the same problem, as the look for it found when the last of them came in. Recorded
 * from a real run of the shipped skill, so the story shows it without waiting for a model to find it again. No task is
 * named: each ticket's card shows the tasks the others are linked to.
 */
export interface DemoGrouping {
  /** Hours before the import that the run finished. */
  readonly hoursAgo: number;
  /** The problem's name. */
  readonly theme: string;
  readonly reason: string;
  /** The tickets that report it, by key, in the order they came in: the look is the last one's. */
  readonly tickets: readonly string[];
  /** The model it ran on, as service/model. */
  readonly model: string;
  /**
   * What the group's tickets share, written again once this look's ticket joined a group that was there (`groupBrief`),
   * as a real run of the shipped skill wrote it: the import finishes the run the join queues with it, so no model is
   * asked. Only for a look that joins a group.
   */
  readonly brief?: {
    readonly text: string;
    /** The model it ran on, as service/model. */
    readonly model: string;
  };
}

/**
 * The story's last seven days summed up as a real run of the shipped `weekly-insight` skill did it, so Insights › Themes
 * has a week at once rather than when the agent next runs. The import counts the week and finds its jumps as a run does
 * (`insightSubject`); only the themes are recorded.
 */
export interface DemoInsight {
  /** The model it ran on, as service/model. */
  readonly model: string;
  /** The version of the weekly-insight skill the run followed. */
  readonly skillVersion: string;
  readonly themes: readonly {
    readonly theme: string;
    /** What the team could do about it. */
    readonly note: string;
    /** The tickets it was found in, by key. */
    readonly tickets: readonly string[];
  }[];
}

export interface DemoTriage {
  /** Hours after the ticket was created. */
  readonly at: number;
  readonly priority: Priority;
  /** Tag keys. */
  readonly tags: readonly string[];
  readonly reason: string;
  /** The model it ran on, as service/model. */
  readonly model: string;
  /** The version of the triage skill the run followed, as its run records it. */
  readonly skillVersion: string;
}

/**
 * An investigation that ran on a demo ticket as it came in: what it concluded, the note it left, and which sources it
 * accounted for. Recorded from a real run of the shipped skill on the ticket as its customer submitted it, so the story
 * shows one without waiting for a model, and nothing of it reads what colleagues wrote on the ticket afterwards.
 */
export interface DemoInvestigation {
  /** Hours after the ticket was created. */
  readonly at: number;
  /**
   * One or two sentences, shown on the ticket as where it stands, as a run of an earlier skill gave them. A run of the
   * current skill gives none: its note's first section is its conclusion.
   */
  readonly summary?: string;
  /** What the team should not do on this ticket, given what was found. */
  readonly avoid: readonly string[];
  /** The internal note, in Markdown under the four headings an investigation writes. */
  readonly note: string;
  /**
   * Each source with whether it was checked, how many records it found, or why it was not. The count of the company's
   * other tickets is left out: the import counts the ones the story has in the days before.
   */
  readonly sources: readonly SourceCheck[];
  /** The model it ran on, as service/model. */
  readonly model: string;
  /** The version of the investigation skill the run followed, as its run records it. */
  readonly skillVersion: string;
}

/** The demo's support mailbox: it has no real account behind it, so it never checks for mail and sends nothing. */
export interface DemoMailbox {
  readonly address: string;
  readonly displayName: string;
  /**
   * The acknowledgement a new ticket from mail is sent, in the languages the demo words its own; the others are as
   * shipped. `{{number}}` is its number.
   */
  readonly acks: Readonly<Partial<Record<AckLanguage, string>>>;
  /** Senders whose mail goes straight to ignored mail: addresses, or `@domain`. */
  readonly ignoredSenders: readonly string[];
}

/** What became of a mail that did not simply open or join a ticket. */
export type DemoMailCase =
  /** Waiting for a person, for this reason, as the mailbox's processing leaves it. */
  | {
      readonly kind: 'pending';
      readonly reason:
        | 'MAIL_SENDER_UNKNOWN'
        | 'MAIL_CONTACT_INACTIVE'
        | 'MAIL_TICKET_CLOSED'
        | 'MAIL_THREAD_NOT_FOUND'
        | 'MAIL_THREAD_CONFLICT'
        | 'MAIL_THREAD_FORBIDDEN';
    }
  /** Waiting to be processed again. */
  | {
      readonly kind: 'retry';
      readonly reason: 'MAIL_CONTENT_INCOMPLETE' | 'MAIL_PROCESSING_FAILED';
    }
  /** Set aside by a colleague `hoursAgo` before the import, keeping why it waited. */
  | { readonly kind: 'ignored'; readonly hoursAgo: number }
  /** Set aside by the automatic filter: a bounce, an automatic reply. */
  | { readonly kind: 'filtered' }
  /** Set aside because its sender is on the mailbox's ignored senders. */
  | { readonly kind: 'blocked' };

/** A mail in the demo's mailbox beside those of the email tickets, each showing one case of pending mail. */
export interface DemoMail {
  readonly key: string;
  readonly from: { readonly name: string; readonly address: string };
  /** Whom it was copied to besides the mailbox. */
  readonly cc?: readonly { readonly name: string; readonly address: string }[];
  /** Left out when it answers a ticket: then `Re: [#number] title`. */
  readonly subject?: string;
  /** The email ticket whose mail it answers, by the number in its subject and its reference. */
  readonly answers?: string;
  /** What it says it replies to besides: another email ticket's first mail, or a mail the mailbox never had. */
  readonly inReplyTo?: { readonly ticket: string } | 'elsewhere';
  /** Left out when its body has not been fetched; `preview` then says what it begins with, when the provider gave one. */
  readonly text?: string;
  readonly preview?: string;
  readonly receivedHoursAgo: number;
  readonly case: DemoMailCase;
}

/**
 * A group the bot of the demo's channel is in, or on a person channel (`wechat`, `whatsapp`) one customer's conversation
 * with the account or number, its one member that customer. None is a real chat: it is tracked, so nothing about it is
 * asked of the channel and what is owed to it is recorded as sent.
 */
export interface DemoImGroup {
  readonly key: string;
  readonly provider:
    'feishu' | 'slack' | 'discord' | 'teams' | 'wechat' | 'whatsapp';
  readonly name: string;
  /** Its customers are of another organization than the team: the team's colleagues there answer in it. */
  readonly external: boolean;
  /** A topic group, where a new topic opens a ticket; elsewhere the bot must be mentioned. */
  readonly topic: boolean;
  /** The company it is bound to; left out, it waits to be bound, with `waiting` kept until then. */
  readonly company?: string;
  /** Contacts in it, by key: the channel names them, so what they write goes under them. */
  readonly members: readonly string[];
  /**
   * A WhatsApp customer who is none of the contacts: the number they write from, with its country code. A member's
   * conversation is their contact's phone instead.
   */
  readonly number?: string;
  /** What was said in an unbound group, kept until it is bound: by whom, as the channel names them. */
  readonly waiting?: readonly {
    readonly name: string;
    readonly text: string;
    readonly hoursAgo: number;
  }[];
}

/** The demo's channel connection, made only where the installation has none. */
export interface DemoChannel {
  /** The name its bot posts under in the groups. */
  readonly botName: string;
}

export interface DemoTask {
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly owner: StaffKey;
  readonly createdBy: StaffKey;
  readonly tickets: readonly string[];
  readonly createdHoursAgo: number;
  /** Hours from the import; negative is overdue. */
  readonly dueHours: number | null;
  /**
   * Its comments, in order: `at` hours after it was created, by `by` (its owner when left out). `@{agentA}` in the text
   * mentions that colleague, as the comment box writes a mention; mention demo colleagues only, so inbox notices reach
   * demo accounts only.
   */
  readonly notes: readonly {
    readonly at: number;
    readonly text: string;
    readonly by?: StaffKey;
  }[];
  /** Completed this many hours after it was created; for a task on GitHub, when GitHub closed or merged it. */
  readonly doneAt?: number;
  /**
   * The issue or pull request it follows from its creation, in the made-up repository the import names
   * (`DEMO_GITHUB_REPO`): its title and description are the task's. GitHub is never asked about it, so it stays as the
   * story says; `lost` is an issue that went out of reach, which the task says.
   */
  readonly github?: {
    readonly number: number;
    readonly pull?: boolean;
    readonly lost?: boolean;
    /** Who it is assigned to there, as the platform names them. */
    readonly assignee?: string;
  };
  /** The same on Linear, in the made-up team `DEMO_LINEAR_TEAM`: `DEMO-<number>`. */
  readonly linear?: {
    readonly number: number;
    readonly lost?: boolean;
    readonly assignee?: string;
  };
  /** The same on Jira, in the made-up project `DEMO_JIRA_PROJECT`: `SUP-<number>`. */
  readonly jira?: {
    readonly number: number;
    readonly lost?: boolean;
    readonly assignee?: string;
  };
  /** The same on NocoBase Studio, in the made-up project `DEMO_STUDIO_PROJECT`: `NB-<number>`. */
  readonly studio?: {
    readonly number: number;
    readonly lost?: boolean;
    readonly assignee?: string;
  };
}

export interface DemoApproval {
  readonly key: string;
  readonly ticket: string;
  /** A built-in approval item's key; an approval whose item is missing or disabled is left out. */
  readonly item:
    'refund' | 'discount' | 'extendService' | 'outOfScope' | 'other';
  readonly amount: number | null;
  readonly description: string;
  readonly applicant: StaffKey;
  readonly approver: StaffKey;
  readonly createdHoursAgo: number;
  readonly outcome: 'draft' | 'pending' | 'approved' | 'rejected' | 'withdrawn';
  /** Hours after creation it was submitted, and decided or withdrawn. */
  readonly submitAt?: number;
  readonly decideAt?: number;
  readonly comment?: string;
}

/** A knowledge base article: in the help space any customer reads, or the team's internal one. */
export interface DemoArticle {
  readonly key: string;
  readonly space: 'help' | 'internal';
  /** Found by title in its space: a later import updates the article rather than adding another. */
  readonly title: string;
  /** Markdown. */
  readonly content: string;
}

/**
 * A site whose pages the agents answer from (.agents/rules/knowledge-sources.md), such as a vendor's own
 * documentation. The dataset brings none: its how-to questions are answered from help articles.
 */
export interface DemoSource {
  readonly key: string;
  readonly title: string;
  readonly url: string;
  readonly kind: 'sitemap' | 'page';
  /** Folders kept, one per line; none keeps every page. */
  readonly pathPrefix?: string;
  readonly frequency: 'daily' | 'weekly';
}

/** A customer's system given API access: its tickets are the ones with `source: 'api'` naming it. */
export interface DemoApiClient {
  readonly key: string;
  readonly name: string;
  readonly company: string;
  /** Where its webhook goes: under `*.demo.example`, which nothing is ever sent to. */
  readonly webhookUrl: string;
  /** Its last notice failed for good, so the list says so and the delivery log offers to send it again. */
  readonly lastDeliveryFailed?: boolean;
  /** A request of its that the API refused, so the list shows one. */
  readonly refusal?: {
    readonly hoursAgo: number;
    readonly operation: 'createTicket' | 'createMessage' | 'uploadFile';
    readonly status: number;
    readonly reason: string;
    readonly field?: string;
  };
}

export interface DemoContent {
  readonly language: DemoLanguage;
  readonly staff: readonly DemoStaff[];
  readonly services: readonly DemoService[];
  readonly tags: readonly DemoTag[];
  readonly companies: readonly DemoCompany[];
  readonly contacts: readonly DemoContact[];
  readonly terms: readonly DemoTerm[];
  readonly tickets: readonly DemoTicket[];
  readonly tasks: readonly DemoTask[];
  /** The same problem from several companies, as a grouping run found it. */
  readonly groupings?: readonly DemoGrouping[];
  /** The last seven days summed up for the team, as the weekly insight run found them (Insights › Themes). */
  readonly insight?: DemoInsight;
  readonly approvals: readonly DemoApproval[];
  readonly articles: readonly DemoArticle[];
  readonly sources: readonly DemoSource[];
  readonly mailbox: DemoMailbox;
  readonly mails: readonly DemoMail[];
  readonly discord: DemoChannel;
  /** The customers' own systems that reach support through the API. */
  readonly apiClients: readonly DemoApiClient[];
  readonly feishu: DemoChannel;
  readonly slack: DemoChannel & { readonly teamName: string };
  /**
   * The ticket push the team set up (.agents/rules/channel-notifications.md), each rule posting to the demo Slack
   * bot's channel; only where the demo made that connection, whose notifications are on as Slack's are by default.
   */
  readonly channelPushes?: readonly DemoChannelPush[];
  /** The Teams bot's name, which is its connection's: Teams has none of its own to read. */
  readonly teams: DemoChannel;
  /** The WeCom customer service account's name. */
  readonly wechat: DemoChannel;
  /** The WhatsApp number's verified display name. */
  readonly whatsapp: DemoChannel;
  readonly imGroups: readonly DemoImGroup[];
  /**
   * A customer's words on a ticket they cannot write on themselves (one entered by hand, with no portal account): a
   * colleague's note of what they said, `{{text}}` standing for it, as colleagues no longer write as the customer.
   */
  readonly relayedCustomer: string;
  /** What the web form brought in that is not a ticket: waiting for a person, or set aside. */
  readonly formRequests: readonly DemoFormRequest[];
}

/** A ticket push rule: its event, and for `ticketUnassigned` the minutes it waits. */
export interface DemoChannelPush {
  readonly event: 'ticketCreated' | 'ticketSlaBreached' | 'ticketUnassigned';
  readonly delayMinutes?: number;
  readonly enabled: boolean;
  /** Hours before the import that it was added. */
  readonly hoursAgo: number;
}

/** A web form request that did not become a ticket, as the person filled it in. */
export interface DemoFormRequest {
  readonly name: string;
  readonly email: string;
  readonly company?: string;
  readonly title: string;
  readonly description: string;
  readonly hoursAgo: number;
  /** Waiting for a person, or set aside by `decidedBy` an hour after it came. */
  readonly state: 'pending' | 'ignored';
  readonly decidedBy?: StaffKey;
}
