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
// An international number, a Chinese mobile, an area code in brackets, or groups of digits as a phone number is
// written; not a version, a date, a ticket number or an error code, which a draft needs to keep. Within one line.
const PHONE =
  /\+\d[\d \t().-]{6,}\d|\b1[3-9]\d{9}\b|\(\d{2,4}\)[ \t.-]?\d{3,4}[ \t.-]?\d{3,4}\b|\b\d{2,4}[ \t.-]\d{3,4}[ \t.-]\d{3,4}\b/u;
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

// How Chinese refers to someone by surname: a title after it, or a verb of telling right after a surname that starts
// the clause. A surname alone inside running text ("提高反馈") is not taken for one.
const TITLE_AFTER =
  '(?:先生|女士|小姐|老师|总|经理|主任|工程师|同学|师傅|老板|姐|哥)';
const TELLS_AFTER =
  '(?:反馈|反映|表示|提到|报告|说|称|来电|致电|询问|咨询|留言|发现|遇到)';

/**
 * Whether `text` names `name`: as a word of its own, so a one-word or one-character name is found in a signature but
 * not inside another word; a name of two or more Chinese, Japanese or Korean characters anywhere, as those are written
 * without spaces; and a Chinese surname (a one-character name, or the first character of a longer one) with a title
 * after it ("王先生") or opening a clause with a verb of telling ("王反馈").
 */
function names(text: string, name: string): boolean {
  const words = name.trim().toLowerCase();
  if (!words) return false;
  const han = /^\p{Script=Han}+$/u.test(words);
  if (han) {
    const surname = escape([...words][0]);
    const called = new RegExp(
      `${surname}${TITLE_AFTER}|(?<!\\p{L})${surname}${TELLS_AFTER}`,
      'u',
    );
    if (called.test(text)) return true;
  }
  if (CLOSE_WRITTEN.test(words) && [...words].length >= 2)
    return text.includes(words);
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escape(words).replace(/\s+/gu, '\\s+')}(?![\\p{L}\\p{N}])`,
    'u',
  ).test(text);
}

/**
 * What in `text` would tell an outsider who the customer is: the ticket's contact by name, email or phone, the company's
 * name, and any email address or phone number at all. Checked rather than cleaned, so the assistant writes it again
 * without them and nothing is quietly cut from the middle of a sentence.
 */
export function personalDataIn(
  text: string,
  known: {
    readonly contactName?: string | null;
    readonly email?: string | null;
    readonly phone?: string | null;
    readonly company?: string | null;
  },
): PersonalData[] {
  const found = new Set<PersonalData>();
  const lower = text.toLowerCase();
  const contact = str(known.contactName).trim();
  // The whole name, or any word of it, as a signature often gives only one.
  if (
    names(lower, contact) ||
    contact.split(/\s+/u).some((word) => contact !== word && names(lower, word))
  )
    found.add('contactName');
  if (names(lower, str(known.company))) found.add('company');
  const email = str(known.email).trim().toLowerCase();
  if ((email && lower.includes(email)) || EMAIL.test(text)) found.add('email');
  const phone = digits(str(known.phone));
  const numbers = text.match(new RegExp(PHONE.source, 'gu')) ?? [];
  if (
    (phone.length >= 6 && digits(text).includes(phone)) ||
    numbers.some((number) => !VERSIONISH.test(number.trim()))
  )
    found.add('phone');
  return [...found];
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
        const found = [
          ...new Set([
            ...personalDataIn(title, known),
            ...personalDataIn(description, known),
          ]),
        ];
        if (found.length)
          return asJson({ ticketId, error: 'PERSONAL_DATA', found });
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
