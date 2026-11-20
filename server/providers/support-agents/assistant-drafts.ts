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
import { taskPolicy } from '../../routes/support/task-access.js';
import type { Tracker } from '../../routes/support/task-external.js';

export const DRAFT_TOOL = 'support_draft_task';
/** The platforms a draft issue can be meant for, as the New task dialog names them. */
export const DRAFT_PLATFORMS = ['github', 'linear', 'jira', 'studio'] as const;
/** As long as the dialog's own fields take, counted in characters; the dialog checks their width again. */
export const DRAFT_TITLE_MOST = 160;
export const DRAFT_DESCRIPTION_MOST = 6000;

/** A draft as the conversation carries it to the page: what the dialog is filled with, nothing else. */
export const AssistantDraft = z.object({
  kind: z.enum(['task', 'issue']),
  platform: z.enum(DRAFT_PLATFORMS).nullable(),
  title: z.string().min(1).max(DRAFT_TITLE_MOST),
  description: z.string().max(DRAFT_DESCRIPTION_MOST + 200),
});
export type AssistantDraft = z.infer<typeof AssistantDraft>;

/** What in a draft for outside the team would say who the customer is. */
export type PersonalData = 'contactName' | 'email' | 'phone' | 'company';

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/u;
// An international number, a Chinese mobile, or groups of digits as a phone number is written; not a version, a date
// or an error code, which a draft needs to keep.
const PHONE =
  /\+\d[\d\s().-]{6,}\d|\b1[3-9]\d{9}\b|\b\d{2,4}[\s.-]\d{3,4}[\s.-]\d{3,4}\b/u;
const VERSIONISH = /^\d+(?:\.\d+)+$/u;

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';
const asJson = (value: unknown): OnlineAgentJson =>
  JSON.parse(JSON.stringify(value)) as OnlineAgentJson;
const digits = (value: string): string => value.replace(/\D/gu, '');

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
  const has = (value: string | null | undefined) => {
    const words = str(value).trim().toLowerCase();
    return words.length >= 2 && lower.includes(words);
  };
  if (has(known.contactName)) found.add('contactName');
  if (has(known.company)) found.add('company');
  if (has(known.email) || EMAIL.test(text)) found.add('email');
  const phone = digits(str(known.phone));
  const numbers = text.match(new RegExp(PHONE.source, 'gu')) ?? [];
  if (
    (phone.length >= 6 && digits(text).includes(phone)) ||
    numbers.some((number) => !VERSIONISH.test(number.trim()))
  )
    found.add('phone');
  return [...found];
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
        title: z.string().trim().min(1).max(DRAFT_TITLE_MOST),
        description: z.string().trim().max(DRAFT_DESCRIPTION_MOST),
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
        const found = personalDataIn(`${title}\n${description}`, {
          contactName: str(contact?.name),
          email: str(contact?.email),
          phone: str(contact?.phone),
          company: str(company?.name),
        });
        if (found.length)
          return asJson({ ticketId, error: 'PERSONAL_DATA', found });
        // Which ticket it came from, as this application numbers them, whatever the model wrote.
        const reference = `#${String(ticket.number)}`;
        return asJson({
          ticketId,
          draft: {
            kind,
            platform: where,
            title,
            description: description.includes(reference)
              ? description
              : `${description}\n\nSupport ticket: ${reference}`.trim(),
          },
        });
      },
    },
  });
}
