// The assistant drafting a task, or an issue on a connected platform, for the ticket a colleague is on. It creates
// nothing: the draft is a tool result the colleague's own conversation shows with a button that opens the ticket's
// existing New task dialog with the words filled in, and only that dialog's Create writes, through `POST /tasks` and
// its permissions. See `.agents/rules/agent-runs.md` ("Drafting a task or an issue").

import type {
  OnlineAgentJson,
  OnlineAgentService,
  OnlineAgentToolContext,
} from '@nocobase/app-plugin-agents/server/online-agent';
import type { DatabaseManager } from '@nocobase/db';
import { z } from 'zod';

import { handleTicketAllowed } from '../../routes/support/ticket-access.js';
import {
  nameWidth,
  REQUEST_TEXT_WIDTH,
  TICKET_TITLE_WIDTH,
} from '../../support/values.js';
import { taskPolicy } from '../../routes/support/task-access.js';
import type { Tracker } from '../../routes/support/task-external.js';

export const DRAFT_TOOL = 'support_draft_task';
/** The platforms a draft issue can be meant for, as the New task dialog names them. */
export const DRAFT_PLATFORMS = ['github', 'linear', 'jira', 'studio'] as const;
/** As long as the New task dialog's own fields take, counted in characters as the dialog counts them. */
export const DRAFT_TITLE_MOST = TICKET_TITLE_WIDTH;
export const DRAFT_DESCRIPTION_MOST = REQUEST_TEXT_WIDTH;

const fits = (most: number) => (value: string) => nameWidth(value) <= most;

/** A draft as the conversation carries it to the page: what the dialog is filled with, nothing else. */
export const AssistantDraft = z.object({
  kind: z.enum(['task', 'issue']),
  platform: z.enum(DRAFT_PLATFORMS).nullable(),
  title: z.string().min(1).refine(fits(DRAFT_TITLE_MOST)),
  description: z.string().refine(fits(DRAFT_DESCRIPTION_MOST)),
});
export type AssistantDraft = z.infer<typeof AssistantDraft>;

/** What in a draft for outside the team would say who the customer is. */
export type PersonalData = 'contactName' | 'email' | 'phone' | 'company';

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/u;
// An international number (the plus not inside a build number such as 2.1.0+20261120), a Chinese mobile, an area code
// in brackets, or groups of digits as a phone number is written: three-three-four, two-digit area code (03-1234-5678), or a landline
// starting with the 0 of its area code. Not a version, a date, a ticket or order number such as 1234-5678-9012, or an error code,
// which a draft needs to keep. Within one line.
const PHONE =
  /(?<![\p{L}\p{N}.])\+\d[\d \t().-]{6,}\d|\b1[3-9]\d{9}\b|\(\d{2,4}\)[ \t.-]?\d{3,4}[ \t.-]?\d{3,4}\b|\b\d{3}[ \t.-]\d{3}[ \t.-]\d{4}\b|\b\d{2}[ \t.-]\d{3,4}[ \t.-]\d{4}\b|\b0\d{2,3}[ \t.-]\d{3,4}[ \t.-]\d{3,4}\b|\b0\d{1,3}-\d{7,8}\b/u;
const VERSIONISH = /^\d+(?:\.\d+)+$/u;

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';
const asJson = (value: unknown): OnlineAgentJson =>
  JSON.parse(JSON.stringify(value)) as OnlineAgentJson;
const digits = (value: string): string => value.replace(/\D/gu, '');
const CLOSE_WRITTEN =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const escape = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

// How Chinese refers to someone by surname: a title after it, or a verb of telling right after it. The surname must
// start the text or follow something that is not a character (a space, a mark), or one of the words that lead into a
// person ("客户王先生", "请联系王女士"), so that "相关经理", "每周总结" and "提高总体" are not taken for a person. A title
// that is hardly ever part of another word ("王先生") is a person wherever it stands.
const SURE_TITLE = '(?:先生|女士|小姐|老师|同学|师傅|老板|工程师)';
const TITLE_AFTER = '(?:总(?![数结体计和量额价览])|经理|主任|姐|哥)';
const TELLS_AFTER =
  '(?:反馈|反映|表示|提到|报告|说|称|来电|致电|询问|咨询|留言|发现|遇到)';
const LEAD_IN =
  '(?<![\\p{Script=Han}])|(?<=联系|客户|用户|联系人|通知|告知|转告|致电|来电|找|问|请|给|向|对|跟|和|与|由|是|的|据|被|让|叫|同|见|天|早|晚|午|刚|已|位|该)';
// After an English name at the start of a sentence, what says it is a person and not a word: it is alone, or it is told.
const ENGLISH_TELLS =
  /^\s+(?:said|says|reported|reports|wrote|writes|asked|asks|called|calls|emailed|mentioned|noted|confirmed|replied|reached|contacted|from)\b/iu;

// What comes before a name in a signature or a greeting.
const SIGN_OFF =
  /(?<!\p{L})(?:thanks|thank you|regards|cheers|best|sincerely|hi|hello|dear|from|by|\u2014|-)[ \t]*,?[ \t]*$/iu;

/**
 * Where `text` names `name`, as the words it wrote; `null` when it does not.
 *
 * A name of two or more Chinese, Japanese or Korean characters, or of several words, is found anywhere (those scripts are
 * written without spaces; and a full name is no common phrase). A Chinese surname (a one-character name, or the first
 * character of a longer one) is found with a title after it ("王先生") or opening a clause with a verb of telling.
 *
 * A one-word name, or one word of a full name, is also an ordinary word, so it is read as a name only as it is
 * capitalized as on record, and not as the first word of a sentence ("Mark the record", "Will the export fail?")
 * unless it stands alone there ("Thanks,\nDana") or is told ("Dana said"). `loose` finds a word as it is written in any
 * case, anywhere, as a company's name is.
 */
function nameIn(text: string, name: string, loose = false): string | null {
  const words = name.trim();
  if (!words) return null;
  if (/^\p{Script=Han}+$/u.test(words)) {
    const surname = escape([...words][0]);
    const called = new RegExp(
      `${surname}${SURE_TITLE}|(?:${LEAD_IN})${surname}(?:${TITLE_AFTER}|${TELLS_AFTER})`,
      'u',
    ).exec(text);
    if (called) return called[0];
  }
  if (CLOSE_WRITTEN.test(words) && [...words].length >= 2) {
    const at = text.toLowerCase().indexOf(words.toLowerCase());
    return at < 0 ? null : text.slice(at, at + words.length);
  }
  const pattern = escape(words).replace(/\s+/gu, '\\s+');
  const several = /\s/u.test(words);
  const cased = !loose && !several && /\p{Lu}/u.test(words);
  const found = new RegExp(
    `(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`,
    'giu',
  );
  for (const match of text.matchAll(found)) {
    if (!cased) return match[0];
    const before = text.slice(0, match.index);
    const after = text.slice(match.index + match[0].length);
    const opens = /(?:^|[\n.!?])[ \t]*$/u.test(before);
    const alone = /^[ \t]*(?:[,.;:!?)\]\u2014-]|\n|$)/u.test(after);
    // As on record: a name anywhere but opening a sentence, or opening one alone or told.
    if (match[0] === words)
      if (!opens || alone || ENGLISH_TELLS.test(after)) return match[0];
    // Written in other case ("mark"): only where a signature or a greeting puts a name, alone.
    if (alone && (opens || SIGN_OFF.test(before))) return match[0];
  }
  return null;
}

interface Known {
  readonly contactName?: string | null;
  readonly email?: string | null;
  readonly phone?: string | null;
  readonly company?: string | null;
}

/**
 * What in `text` would tell an outsider who the customer is, and the words of it as `text` wrote them: the ticket's
 * contact by name, email or phone, the company's name, and any email address or phone number at all. Checked rather
 * than cleaned, so the assistant writes it again without them and nothing is quietly cut from the middle of a sentence.
 * A match from the record alone (the contact's number written without its separators) has no words to show.
 */
export function personalMatchesIn(
  text: string,
  known: Known,
): Map<PersonalData, string[]> {
  const found = new Map<PersonalData, string[]>();
  const add = (kind: PersonalData, words: string | null) => {
    const list = found.get(kind) ?? [];
    if (words && !list.includes(words)) list.push(words);
    found.set(kind, list);
  };
  const contact = str(known.contactName).trim();
  // The whole name, or any word of it, as a signature often gives only one.
  for (const part of new Set([contact, ...contact.split(/\s+/u)])) {
    const words = nameIn(text, part);
    if (words) add('contactName', words);
  }
  const company = nameIn(text, str(known.company), true);
  if (company) add('company', company);
  const email = str(known.email).trim().toLowerCase();
  const written = EMAIL.exec(text);
  if (written) add('email', written[0]);
  else if (email && text.toLowerCase().includes(email)) add('email', null);
  const phone = digits(str(known.phone));
  const numbers = (text.match(new RegExp(PHONE.source, 'gu')) ?? []).filter(
    (number) => !VERSIONISH.test(number.trim()),
  );
  for (const number of numbers) add('phone', number.trim());
  if (!numbers.length && phone.length >= 6 && digits(text).includes(phone))
    add('phone', null);
  return found;
}

/** What in `text` would tell an outsider who the customer is; see `personalMatchesIn`. */
export function personalDataIn(text: string, known: Known): PersonalData[] {
  return [...personalMatchesIn(text, known).keys()];
}

const SOURCE_LINE = /^[ \t]*Support ticket:[ \t]*#\d+[ \t]*$/gimu;

/** `description` closed by the line naming the ticket it came from, and no other such line. */
export function withSource(description: string, ticketNumber: number): string {
  const rest = description
    .replace(SOURCE_LINE, '')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
  const source = `Support ticket: #${String(ticketNumber)}`;
  return rest ? `${rest}\n\n${source}` : source;
}

const ticketIdOf = (context: OnlineAgentToolContext): string =>
  str((context.business as { ticketId?: unknown } | undefined)?.ticketId);

interface DraftInput {
  readonly kind: 'task' | 'issue';
  readonly platform?: (typeof DRAFT_PLATFORMS)[number];
  readonly title: string;
  readonly description: string;
}

/** What enters the conversation's history: the ticket it is for, its refusal, or the draft itself, never the input. */
export const draftProjection = {
  input: () => asJson({}),
  output: (value: OnlineAgentJson) => {
    const output = value as Record<string, unknown> | null;
    if (!output || typeof output !== 'object') return {};
    const draft = AssistantDraft.safeParse(output.draft);
    return asJson({
      refs:
        typeof output.ticketId === 'string'
          ? [{ type: 'ticket', id: output.ticketId }]
          : [],
      ...(typeof output.error === 'string' ? { error: output.error } : {}),
      ...(draft.success ? { draft: draft.data } : {}),
    });
  },
};

/** The draft a finished tool call in the history holds, checked again as it is read. */
export function draftOf(part: {
  readonly type: string;
  readonly toolName?: string;
  readonly state?: string;
  readonly output?: unknown;
}): AssistantDraft | null {
  const name = part.toolName ?? part.type.replace(/^tool-/u, '');
  if (name !== DRAFT_TOOL || part.state !== 'output-available') return null;
  const draft = AssistantDraft.safeParse(
    (part.output as { draft?: unknown } | null)?.draft,
  );
  return draft.success ? draft.data : null;
}

export function registerDraftTool(
  online: OnlineAgentService,
  database: DatabaseManager,
  /** Every platform a task can follow an issue on; absent, an issue cannot be drafted. */
  trackers: () => readonly Tracker[],
): void {
  online.configurator.registerTool<DraftInput, OnlineAgentJson>(DRAFT_TOOL, {
    version: '1',
    definition: {
      description:
        "Drafts a task for this ticket, or an issue on a connected platform, for the colleague to review in the New task dialog. It creates nothing: the colleague opens the draft, edits it and creates it themselves. Use it only when the colleague asks for a task or an issue. An issue leaves the team: never put the customer's name, company, email, phone or other contact details in it.",
      inputSchema: z.object({
        kind: z
          .enum(['task', 'issue'])
          .describe(
            'A task inside the team, or an issue on another platform that a task then follows.',
          ),
        platform: z
          .enum(DRAFT_PLATFORMS)
          .optional()
          .describe('For an issue: where it goes. GitHub unless asked.'),
        title: z
          .string()
          .trim()
          .min(1)
          .max(DRAFT_TITLE_MOST * 4),
        description: z
          .string()
          .trim()
          .max(DRAFT_DESCRIPTION_MOST * 4),
      }),
      public: draftProjection,
      execute: async ({ kind, platform, title, description }, { context }) => {
        const ticketId = ticketIdOf(context);
        // As the New task dialog asks of the person: handle this ticket and create tasks. `POST /tasks` checks again.
        const [handles, creates] = await Promise.all([
          handleTicketAllowed(database, context.authorization, ticketId),
          taskPolicy(context.authorization, 'create'),
        ]);
        if (!handles || !creates) return asJson({ error: 'NOT_ALLOWED' });
        if (
          !fits(DRAFT_TITLE_MOST)(title) ||
          !fits(DRAFT_DESCRIPTION_MOST)(description)
        )
          return asJson({ ticketId, error: 'TOO_LONG' });
        if (kind === 'task')
          return asJson({
            ticketId,
            draft: { kind, platform: null, title, description },
          });

        const where = platform ?? 'github';
        const tracker = trackers().find(
          (service) => service.platform === where,
        );
        if (!tracker || !(await tracker.enabledApp()))
          return asJson({ ticketId, error: 'NOT_CONNECTED' });
        const connection = database.connection();
        const ticket = await connection.query
          .selectFrom('tickets')
          .select(['number', 'companyId', 'contactId'])
          .where('id', '=', ticketId)
          .executeTakeFirst();
        if (!ticket) return asJson({ error: 'NOT_FOUND' });
        const [contact, company] = await Promise.all([
          connection.query
            .selectFrom('contacts')
            .select(['name', 'email', 'phone'])
            .where('id', '=', str(ticket.contactId))
            .executeTakeFirst(),
          connection.query
            .selectFrom('companies')
            .select(['name'])
            .where('id', '=', str(ticket.companyId))
            .executeTakeFirst(),
        ]);
        const known = {
          contactName: str(contact?.name),
          email: str(contact?.email),
          phone: str(contact?.phone),
          company: str(company?.name),
        };
        const hits = [title, description].flatMap((text) => [
          ...personalMatchesIn(text, known),
        ]);
        if (hits.length)
          return asJson({
            ticketId,
            error: 'PERSONAL_DATA',
            found: [...new Set(hits.map(([kind]) => kind))],
            // For the model, which wrote them, to find and replace: never in what the history keeps for the page.
            matched: [...new Set(hits.flatMap(([, words]) => words))],
          });
        // Which ticket it came from, on a line of its own the server writes, in place of any the model wrote.
        const body = withSource(description, Number(ticket.number));
        if (!fits(DRAFT_DESCRIPTION_MOST)(body))
          return asJson({
            ticketId,
            error: 'TOO_LONG',
            descriptionMost:
              DRAFT_DESCRIPTION_MOST - nameWidth(body) + nameWidth(description),
          });
        return asJson({
          ticketId,
          draft: { kind, platform: where, title, description: body },
        });
      },
    },
  });
}
