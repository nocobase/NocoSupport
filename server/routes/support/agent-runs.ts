import {
  summaryOf,
  nextStepOf,
  investigationOf,
  firstSection,
} from '../../support/ai-state.js';
import {
  INVESTIGATION_SOURCES,
  SKIP_REASONS,
} from '../../providers/support-agents/investigation.js';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import {
  AGENT_TRIGGERS,
  GROUPING_CONFIDENCES,
  groupingConfidence,
} from '../../support/ai-values.js';

import type { SupportAgentService } from '../../providers/support-agents/service.js';
import {
  agentRunResult,
  GapAdviceFailed,
  ReplyTranslationFailed,
} from '../../providers/support-agents/service.js';
import {
  type GapAdvice,
  GapAdviceSchema,
} from '../../providers/support-agents/gap-advice.js';
import { foundCustomerLanguage } from '../../providers/support-agents/translate.js';
import { MAILBOX_SETTINGS } from '../../providers/support-mail/contracts.js';
import { ACK_LANGUAGES, AckTexts } from '../../support/acknowledgements.js';
import {
  NEXT_STEP_KINDS,
  type NextStepKind,
} from '../../providers/support-agents/next-step.js';
import {
  AGENT_ACTIONS,
  AGENT_CAPABILITIES,
  AGENT_RUN_STATUSES,
  customerTrustOf,
  heldByItsWords,
  HANDOFF_REASONS,
  queueInvestigationAgain,
  queueGroupBrief,
  queueSimilar,
  APPROVAL_REQUESTS,
  HELD_REASONS,
  queueTranslation,
  REPLY_ACTIONS,
  SUGGESTION_STATUSES,
  type SuggestionStatus,
  writeSimilarOutcome,
  PREPARED_DRAFT_TRIGGERS,
} from '../../support/agent-runs.js';
import {
  AGENT_SETTINGS,
  TICKETS_RESOURCE,
  WEB_FORM_SETTINGS,
} from '../../support/resources.js';
import { agentWorking, readSetting } from '../../support/settings.js';
import { parseJson, sortableId, toDate } from '../../support/ticket-rows.js';
import { companyLogos } from '../../support/files.js';
import { wordsLanguage } from '../../support/im-auto-replies.js';
import { byIds, substatusesById, userNames } from '../../support/tickets.js';
import { CompanyLogo } from './schemas.js';
import { SubstatusRef } from './ticket-schemas.js';
import { PRIORITIES } from '../../support/values.js';
import {
  CountOnly,
  Page,
  PageSize,
  requireAction,
  str,
  SUPPORT_DOMAIN,
  userIdOf,
  type SupportEnv,
} from './shared.js';
import {
  handleDenied,
  reachesTicket,
  ticketNotFound,
  ticketPolicy,
} from './ticket-access.js';

// What the agents did and proposed. A ticket's page reads its summary and suggestions here; accepting one goes through the
// ticket's ordinary update, so its SLA, timeline and webhooks stay one rule.

const tags = ['Agents'];
/** What a row of the card of tickets reporting one problem shows of a ticket, as the page's other ticket rows do. */
const GroupRowState = {
  companyShortName: z.string().nullable().meta({
    description: 'The name the team uses for the company, shown in its place.',
  }),
  status: z.enum(['open', 'paused', 'done']),
  substatus: SubstatusRef.nullable(),
  updatedAt: z.string().meta({ description: 'When the ticket last changed.' }),
};

function rowState(
  row: Record<string, unknown>,
  companies: ReadonlyMap<string, Record<string, unknown>>,
  substatuses: Awaited<ReturnType<typeof substatusesById>>,
) {
  return {
    companyShortName: str(companies.get(str(row.companyId))?.shortName) || null,
    status: str(row.status) as 'open' | 'paused' | 'done',
    substatus: substatuses.get(str(row.substatusId)) ?? null,
    updatedAt: toDate(row.updatedAt)?.toISOString() ?? '',
  };
}

/**
 * How many of a group's other tickets are answered for a ticket's page, which lists the first few and unfolds the rest;
 * more than that are only counted.
 */
const MOST_GROUP_TICKETS = 50;
/** A ticket's place in a group while it stands (`IN_GROUP` in `agent-runs.ts`). */
const IN_GROUP = ['pending', 'accepted'] as const;
const Id = z.string().min(1).max(36);

const TagView = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
});
const Citation = z.object({
  docId: z.string(),
  title: z.string(),
  version: z.number().int(),
  scope: z.string(),
  /** The page an external document was read from. */
  url: z.string().optional(),
});
/**
 * What a run sets by itself, so that what a person takes back of it is a suggestion `rejected`: the tags and the
 * priority of triage, and a ticket's place in the group a look for the same problem put it in.
 */

const SET_BY_ITSELF = [
  'addTag',
  'setPriority',
  'linkTask',
] as const satisfies readonly (typeof AGENT_ACTIONS)[number][];

const AgentRun = z
  .object({
    id: z.string(),
    capability: z.enum(AGENT_CAPABILITIES),
    status: z.enum(AGENT_RUN_STATUSES),
    ticket: z
      .object({ id: z.string(), number: z.number(), title: z.string() })
      .nullable(),
    authorizedBy: z
      .object({ id: z.string(), name: z.string() })
      .nullable()
      .meta({
        description:
          'On whose word it ran: who turned the agents on, or who asked for it.',
      }),
    model: z.string().nullable(),
    trigger: z.enum(AGENT_TRIGGERS).nullable(),
    skillVersion: z.string().nullable(),
    attempts: z.number().int(),
    failureCode: z.string().nullable().meta({
      description:
        'Why it failed or was skipped; while queued, why the last attempt failed. A code, never a provider’s words.',
    }),
    result: z
      .object({
        tags: z.array(TagView).optional(),
        priority: z.enum(PRIORITIES).optional(),
        reason: z.string().optional(),
        text: z.string().optional(),
        answerable: z.boolean().optional(),
        citations: z.array(Citation).optional(),
        handoff: z
          .object({ reason: z.enum(HANDOFF_REASONS), note: z.string() })
          .nullable()
          .optional(),
        mode: z.enum(['test', 'suggest', 'auto']).optional(),
        groups: z
          .array(z.object({ theme: z.string(), tickets: z.number().int() }))
          .optional()
          .meta({
            description:
              'For a grouping, the problem it found the ticket to share, with how many tickets report it; none when no other ticket does. `proposed` tickets joined the group.',
          }),
        proposed: z.number().int().optional(),
        found: z
          .array(
            z.object({ id: z.string(), number: z.number(), title: z.string() }),
          )
          .optional()
          .meta({
            description:
              'For one ticket’s look for the same problem, the other tickets it named as reporting it; absent from a look made before these were recorded.',
          }),
        doubted: z.number().int().optional().meta({
          description:
            'For one ticket’s look for the same problem, how many tickets it was not sure of; `left` when it took the ticket out of a group it no longer found.',
        }),
        left: z.boolean().optional(),
        themes: z
          .array(z.object({ theme: z.string(), tickets: z.number().int() }))
          .optional()
          .meta({
            description:
              'For a weekly summary, its themes; `spikes` companies jumped.',
          }),
        spikes: z.number().int().optional(),
        steps: z
          .array(
            z.object({ kind: z.enum(NEXT_STEP_KINDS), reason: z.string() }),
          )
          .optional()
          .meta({ description: 'For a next step, the actions it proposed.' }),
        sent: z.boolean().optional().meta({
          description: 'Whether the customer agent sent the reply itself.',
        }),
        language: z.string().nullable().optional().meta({
          description:
            'For a translation, the language the customer wrote their own words in (null for none), and `requested`, one they asked to be answered in; `text` is the translation, absent when none was needed.',
        }),
        requested: z.string().nullable().optional(),
        group: z
          .object({
            theme: z.string(),
            tickets: z.array(
              z.object({
                id: z.string(),
                number: z.number(),
                title: z.string(),
              }),
            ),
          })
          .nullable()
          .optional()
          .meta({
            description:
              "For a group's description written again, the group as it stands, its tickets by number; null once it is gone. `kept` where the description there still fitted, `renamed` the name it gave the group.",
          }),
        kept: z.boolean().optional(),
        renamed: z.string().optional(),
        target: z.string().optional().meta({
          description:
            "For a colleague's reply translated, the language it was put into; `text` is the translation.",
        }),
        summary: z.string().optional().meta({
          description:
            "For an investigation made before its conclusion became its note's first section, that conclusion; `note` is the internal note it wrote, and `avoid` what not to do.",
        }),
        note: z.string().optional(),
        avoid: z.array(z.string()).optional(),
        held: z.enum(HELD_REASONS).optional().meta({
          description:
            'Why a reply it was allowed to send waited for a person: the figures fell short (`trust`), a person had already answered (`personReplied`), or it did not rest on the help center (`notGrounded`).',
        }),
      })
      .nullable()
      .meta({
        description:
          'Tags, priority and reason for a triage; the text of a summary.',
      }),
    changed: z
      .array(
        z.object({
          id: z.string().meta({
            description: 'The suggestion it is: one tag, or the priority.',
          }),
          tag: TagView.nullable().meta({
            description:
              'The tag it added that was taken off; null for a priority, and for a tag deleted since.',
          }),
          priority: z.enum(PRIORITIES).nullable().meta({
            description: 'The priority it set that was changed.',
          }),
          ticket: z
            .object({ id: z.string(), number: z.number(), title: z.string() })
            .nullable()
            .meta({
              description:
                'For a look for the same problem, the ticket a person took out of the group it put it in; null for what triage set, and for a ticket deleted since.',
            }),
          reason: z.string(),
          decidedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
          decidedAt: z.iso.datetime().nullable(),
        }),
      )
      .meta({
        description:
          'What a person took back of what this run set by itself: a tag triage added, the priority it set, or a ticket a look put in a group. Empty for a run nothing of which was taken back.',
      }),
    doubts: z
      .array(
        z.object({
          id: z.string(),
          other: z
            .object({ id: z.string(), number: z.number(), title: z.string() })
            .nullable()
            .meta({
              description:
                'The ticket it was not sure reports the same problem; null once deleted.',
            }),
          status: z.enum(SUGGESTION_STATUSES).meta({
            description:
              '`pending` until a person answers; `accepted` the same problem, `rejected` not.',
          }),
          reason: z.string(),
          decidedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
          decidedAt: z.iso.datetime().nullable(),
        }),
      )
      .meta({
        description:
          'For a look for the same problem, the tickets it was not sure of, each with how a person answered. Empty for any other run.',
      }),
    reply: z
      .object({
        status: z.enum(SUGGESTION_STATUSES),
        decidedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
        decidedAt: z.iso.datetime().nullable(),
        cause: z.enum(['flagged', 'handedOver']).nullable().meta({
          description:
            'For a reply it sent itself that was counted against it: marked wrong by a person, or followed by the customer asking for a person. Null otherwise.',
        }),
      })
      .nullable()
      .optional()
      .meta({
        description:
          'For a reply it drafted or sent, what became of it: `pending` while it waits, `accepted` sent as written, `edited` sent changed, `rejected` set aside (a draft), marked wrong or followed by a handover (a reply it sent, the latter with no one deciding), `sent` standing, `expired` overtaken. Null for any other run.',
      }),
    createdAt: z.iso.datetime(),
    finishedAt: z.iso.datetime().nullable(),
  })
  .meta({ ref: 'SupportAgentRun' });

/** A triage as the ticket's timeline tells it: what was proposed, why, and what became of each proposal. */
const Triage = z.object({
  runId: z.string(),
  trigger: z.string().nullable().optional(),
  authorizedBy: z
    .object({ id: z.string(), name: z.string() })
    .nullable()
    .optional(),
  at: z.string().meta({ description: 'When it finished.' }),
  sourceEntryId: z.string().nullable(),
  applied: z.boolean().meta({
    description:
      'It set the tags and priority itself: the timeline holds those changes as the agent’s entries.',
  }),
  priority: z.enum(PRIORITIES).nullable().meta({
    description: 'The priority it judged, whether or not that was proposed.',
  }),
  reason: z.string(),
  suggestions: z
    .array(
      z.object({
        id: z.string(),
        action: z.enum(['addTag', 'setPriority']),
        value: z.string(),
        tag: TagView.nullable(),
        status: z.enum(SUGGESTION_STATUSES),
        decidedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
        decidedAt: z.string().nullable(),
      }),
    )
    .meta({
      description:
        'What it proposed; none when the ticket already had what it judged, or a person had turned it down.',
    }),
});

const Source = z.object({
  runId: z.string(),
  trigger: z.string().nullable(),
  authorizedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
});

/** A task as a grouping's card shows it. */
const GroupTask = z.object({
  id: z.string(),
  number: z.number(),
  title: z.string(),
  done: z.boolean(),
  external: z.boolean().meta({
    description:
      'Whether it follows an issue on another platform, which is what completes it.',
  }),
});

const Insights = z
  .object({
    enabled: z.boolean().meta({ description: 'Whether the agents are on.' }),
    draft: z.boolean().meta({
      description:
        'Whether a colleague may ask for a draft reply: the agents are on and drafting is.',
    }),
    assistant: z.boolean().meta({
      description:
        'Whether a colleague may ask the ticket assistant: the agents are on and the assistant is.',
    }),
    investigation: z
      .object({
        state: z.enum(['off', 'none', 'pending', 'ready', 'failed']).meta({
          description:
            '`off`: investigation is not on and none was made. `none`: none was made for this ticket. `pending`: one is on its way. `failed`: the latest attempt failed (see `failure`).',
        }),
        runId: z.string().nullable(),
        trigger: z.string().nullable(),
        authorizedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
        at: z.iso.datetime().nullable(),
        avoid: z.array(z.string()),
        sources: z.array(
          z.object({
            source: z.enum(INVESTIGATION_SOURCES),
            status: z.enum(['checked', 'skipped']),
            reason: z.enum(SKIP_REASONS).optional(),
            count: z.number().int().optional(),
            syncedAt: z.string().nullable().optional(),
          }),
        ),
        waiting: z.enum(['afterOthers', 'queued']).nullable().meta({
          description:
            'While the newest is queued and not yet taken up: `afterOthers` for a new ticket’s, which waits for its triage and its look for the same problem; `queued` for one asked for again, which waits for the next pass.',
        }),
        noteEntryId: z.string().nullable().meta({
          description: 'The internal note it wrote on the timeline.',
        }),
        stale: z.boolean().meta({
          description: 'Entries came after its note.',
        }),
        failure: z.object({ runId: z.string(), code: z.string() }).nullable(),
        on: z.boolean().meta({
          description:
            'Whether one can be asked for now with `agentInvestigation`: investigation is on and a model is chosen.',
        }),
      })
      .meta({
        description:
          'The latest look into the ticket, made as it arrived or asked for since: its conclusion, which sources it checked and why it skipped the others.',
      }),
    summary: z.object({
      state: z
        .enum(['off', 'none', 'needed', 'pending', 'ready', 'failed'])
        .meta({
          description:
            '`off`: summaries are not on. `none`: the ticket is too short to need one. `needed`: ask for one. `failed`: the latest attempt on this conversation failed; asking again is up to the person.',
        }),
      text: z.string().nullable().meta({
        description:
          'The latest summary, also while a newer one is on its way.',
      }),
      at: z.iso.datetime().nullable(),
      runId: z.string().nullable(),
      trigger: z.string().nullable(),
      authorizedById: z.string().nullable(),
      authorizedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
      readUpTo: z.string().nullable(),
      stale: z.boolean(),
    }),
    nextStep: z.object({
      state: z
        .enum(['off', 'none', 'needed', 'pending', 'ready', 'failed'])
        .meta({
          description:
            '`off`: next steps are not on. `none`: the ticket is resolved or closed. `needed`: ask for one. `ready` with no actions: nothing needs doing now.',
        }),
      at: z.iso.datetime().nullable(),
      runId: z.string().nullable(),
      trigger: z.string().nullable(),
      authorizedById: z.string().nullable(),
      authorizedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
      readUpTo: z.string().nullable(),
      stale: z.boolean(),
      actions: z
        .array(
          z.object({
            suggestionId: z.string(),
            kind: z.enum(NEXT_STEP_KINDS),
            reason: z.string(),
            text: z.string().optional(),
            title: z.string().optional(),
            task: z
              .object({ id: z.string(), number: z.number().int() })
              .optional(),
            item: z.enum(APPROVAL_REQUESTS).optional(),
            amount: z.number().optional(),
          }),
        )
        .meta({
          description:
            'The latest next step’s actions nobody has taken or dismissed, also while a newer one is on its way.',
        }),
    }),
    triagePending: z.boolean(),
    followUp: Source.nullable().meta({
      description:
        'A follow-up drafted once a task was done, waiting in the reply box for someone to use.',
    }),
    customerReply: z
      .object({
        runId: z.string(),
        trigger: z.string().nullable().optional(),
        authorizedBy: z
          .object({ id: z.string(), name: z.string() })
          .nullable()
          .optional(),
        status: z.enum(AGENT_RUN_STATUSES),
        waiting: z.boolean().meta({
          description: 'Its draft waits in the reply box for someone to use.',
        }),
        sent: z.boolean().meta({
          description: 'It sent the reply to the customer itself.',
        }),
        flagged: z.boolean().meta({
          description:
            'What it sent was marked wrong, or the customer asked for a person after it.',
        }),
        handoff: z
          .object({ reason: z.enum(HANDOFF_REASONS), note: z.string() })
          .nullable(),
      })
      .nullable()
      .meta({
        description:
          'What the customer agent prepared for the latest customer message; null while it is off or trying.',
      }),
    groups: z
      .array(
        z.object({
          ...Source.shape,
          suggestionId: z.string(),
          theme: z.string(),
          reason: z.string().meta({
            description:
              'What the group’s tickets share, written again whenever a ticket joins or leaves it. Empty for a group a person just made by their word, until it is written.',
          }),
          describing: z.boolean().meta({
            description:
              'Its tickets changed and what they share is being written again: `reason` is what was said of the tickets before, and a page shows that one is on its way instead.',
          }),
          confirmedBy: z
            .array(z.object({ id: z.string(), name: z.string().nullable() }))
            .meta({
              description:
                'The people whose word put tickets in the group, by saying a ticket a look doubted reports the same problem. Empty where every ticket was found by a look.',
            }),
          confidence: z.enum(GROUPING_CONFIDENCES),
          at: z.string().nullable().meta({
            description:
              'When the group was found, by the run `runId` names: tickets may have joined it since.',
          }),
          others: z.number().int().meta({
            description:
              'How many other tickets report it, whether or not the viewer may see them.',
          }),
          own: z
            .object({
              id: z.string(),
              number: z.number(),
              title: z.string(),
              company: z.string().nullable(),
              companyId: z.string().nullable(),
              companyLogo: CompanyLogo.nullable(),
              ...GroupRowState,
              done: z.boolean(),
              tasks: z.array(GroupTask),
            })
            .meta({
              description:
                'This ticket itself as one of the group, so a card can list the whole group and take this one out from its own row.',
            }),
          tickets: z
            .array(
              z.object({
                id: z.string(),
                number: z.number(),
                title: z.string(),
                company: z.string().nullable(),
                companyId: z.string().nullable(),
                companyLogo: CompanyLogo.nullable().meta({
                  description:
                    'The company’s logo, shown before its name as every list that names a company does.',
                }),
                ...GroupRowState,
                sameCompany: z.boolean().meta({
                  description:
                    'From this ticket’s own company: likely the same report sent twice rather than a fault others share.',
                }),
                done: z.boolean(),
                tasks: z.array(GroupTask).meta({
                  description: 'The tasks that ticket is linked to.',
                }),
              }),
            )
            .meta({
              description:
                'Those of the other tickets the viewer may see, by number, fifty at most; the rest are only counted in `others`. A card lists the first five and unfolds the rest.',
            }),
        }),
      )
      .meta({
        description:
          'The other tickets found to report the same problem as this one, each with the tasks it is linked to. Any of them can be taken out with `agentGroups/:suggestionId/exclude`, and this ticket with `agentGroups/:suggestionId/leave`.',
      }),
    maybeSame: z
      .object({
        runId: z.string().meta({ description: 'The look that doubted.' }),
        reason: z.string().nullable().meta({
          description:
            'Why the look was not sure, which speaks of every ticket it doubted: null unless the viewer may see them all.',
        }),
        tickets: z.array(
          z.object({
            suggestionId: z.string(),
            id: z.string(),
            number: z.number(),
            title: z.string(),
            company: z.string().nullable(),
            companyId: z.string().nullable(),
            companyLogo: CompanyLogo.nullable(),
            ...GroupRowState,
            sameCompany: z.boolean(),
            done: z.boolean(),
          }),
        ),
      })
      .nullable()
      .meta({
        description:
          'Tickets the last look was not sure report the same problem as this one, those the viewer may see: leads shown on this ticket alone, in no group. A person answers each with `agentMaybeSame/:suggestionId/confirm`, which puts the two together, or `agentMaybeSame/:suggestionId/dismiss`, which is remembered. Null when there is none.',
      }),
    similar: z
      .object({
        on: z.boolean(),
        pending: z.boolean(),
        waiting: z.boolean().meta({
          description:
            'Pending and not yet taken up: a new ticket’s look waits for its triage (`triagePending`), one asked for again for the next pass.',
        }),
        at: z.iso.datetime().nullable().meta({
          description:
            'When the ticket was last looked at for the same problem.',
        }),
        runId: z.string().nullable().meta({
          description: 'That look, to open how it went.',
        }),
        found: z.number().int().nullable().meta({
          description: 'How many other tickets that look found.',
        }),
      })
      .meta({
        description:
          'The look for other tickets reporting the same problem: whether it is on, on its way, and what the last one found.',
      }),
  })
  .meta({ ref: 'SupportTicketAgentInsights' });

const TicketParams = z.object({ ticketId: Id });
const NotFound = apiErrorResponse(
  404,
  'The ticket does not exist (`TICKET_NOT_FOUND`).',
);

/** `?again=true`: write the summary again though it is up to date. */
const SummaryAgain = z.object({ again: z.enum(['true']).optional() });

export function agentRunRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
  service: () => SupportAgentService,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();

  /**
   * Of the customer agent's replies counted against it, those it had sent itself rather than drafted, each with what
   * turned it: a person marked it wrong (they decided it), or else the customer asked for a person. Keyed by run.
   */
  const directRejections = async (
    rows: readonly { readonly runId: unknown; readonly decidedById: unknown }[],
  ): Promise<Map<string, 'flagged' | 'handedOver'>> => {
    const ids = [...new Set(rows.map((row) => str(row.runId)))];
    if (!ids.length) return new Map();
    const runs = await root()
      .query.selectFrom('supportAgentRuns')
      .select(['id', 'result'])
      .where('id', 'in', ids)
      .execute();
    const sent = new Set(
      runs
        .filter(
          (run) => parseJson<{ sent?: unknown }>(run.result)?.sent === true,
        )
        .map((run) => str(run.id)),
    );
    return new Map(
      rows
        .filter((row) => sent.has(str(row.runId)))
        .map((row) => [
          str(row.runId),
          row.decidedById ? 'flagged' : 'handedOver',
        ]),
    );
  };

  /**
   * The problems a ticket shares with other tickets: for each group it stands in, the other tickets in it and the
   * tasks they are linked to. Those the viewer may see are named, so they can open one and judge whether it is one
   * problem; the rest are only counted. Which task covers the problem is never judged here: a task is shown because a
   * ticket of the group is linked to it, which is a fact, and linking this ticket to it is its owner's call.
   */
  const groupsOf = async (
    c: Context<SupportEnv>,
    ticket: Record<string, unknown>,
  ) => {
    const ticketId = str(ticket.id);
    const places = await root()
      .query.selectFrom('supportAgentSuggestions')
      .innerJoin(
        'supportAgentGroups',
        'supportAgentGroups.id',
        'supportAgentSuggestions.value',
      )
      .leftJoin(
        'supportAgentRuns',
        'supportAgentRuns.id',
        'supportAgentGroups.runId',
      )
      .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
      .select([
        'supportAgentRuns.trigger as trigger',
        'supportAgentRuns.authorizedById as authorizedById',
        'user.name as authorizedByName',
        'supportAgentSuggestions.id as suggestionId',
        'supportAgentSuggestions.status as status',
        'supportAgentGroups.id as groupId',
        'supportAgentGroups.runId as runId',
        'supportAgentGroups.theme as theme',
        'supportAgentGroups.reason as reason',
        'supportAgentGroups.confidence as confidence',
        'supportAgentGroups.createdAt as createdAt',
      ])
      .where('supportAgentSuggestions.ticketId', '=', ticketId)
      .where('supportAgentSuggestions.action', '=', 'linkTask')
      .where('supportAgentSuggestions.status', 'in', [...IN_GROUP])
      .orderBy('supportAgentSuggestions.id')
      .execute();
    if (!places.length) return [];
    const members = await root()
      .query.selectFrom('supportAgentSuggestions')
      .select(['value', 'ticketId', 'decidedById', 'decidedAt', 'createdAt'])
      .where('action', '=', 'linkTask')
      .where('status', 'in', [...IN_GROUP])
      .where(
        'value',
        'in',
        places.map((row) => str(row.groupId)),
      )
      .execute();
    // Whose word put tickets in a group, where it was a person's: a place written already answered, by them, as
    // saying a doubted ticket reports the same problem writes it. The card says so, beside or in place of what the
    // tickets share.
    const saidBy = (groupId: unknown): string[] => [
      ...new Set(
        members
          .filter(
            (member) =>
              member.value === groupId &&
              member.decidedById &&
              toDate(member.decidedAt)?.getTime() ===
                toDate(member.createdAt)?.getTime(),
          )
          .map((member) => str(member.decidedById)),
      ),
    ];
    const confirmers = await userNames(
      root(),
      places.flatMap((row) => saidBy(row.groupId)),
    );
    // The groups whose description is being written again: what they said before spoke of other tickets, so the
    // card says one is on its way in its place.
    const describing = new Set(
      (
        await root()
          .query.selectFrom('supportAgentRuns')
          .select('sourceEntryId')
          .where('capability', '=', 'groupBrief')
          .where('status', 'in', ['queued', 'running'])
          .where(
            'sourceEntryId',
            'in',
            places.map((row) => str(row.groupId)),
          )
          .execute()
      ).map((row) => str(row.sourceEntryId)),
    );
    const othersOf = (groupId: unknown) => {
      const others = new Set(
        members
          .filter((member) => member.value === groupId)
          .map((member) => str(member.ticketId)),
      );
      others.delete(ticketId);
      return others;
    };
    // Only what this person may open is named: a ticket's existence is no more theirs to learn here than anywhere.
    const otherIds = [
      ...new Set(places.flatMap((row) => [...othersOf(row.groupId)])),
    ];
    const policy = otherIds.length
      ? await ticketPolicy(c.get('authz'), 'view')
      : null;
    const seen = policy
      ? ((await root()
          .repository('tickets')
          .withPolicy(policy)
          .findMany({
            filter: (f) => f.or(otherIds.map((id) => f.string('id').eq(id))),
          })) as readonly Record<string, unknown>[])
      : [];
    const visible = new Map(seen.map((one) => [str(one.id), one]));
    const [companies, links] = await Promise.all([
      byIds(
        root(),
        'companies',
        ['id', 'name', 'shortName', 'logoFileId'],
        [...seen.map((one) => one.companyId), ticket.companyId].filter(Boolean),
      ),
      // What each of them, and this ticket, is linked to: the tasks are shown as those tickets have them.
      root()
        .query.selectFrom('ticketTaskLinks')
        .innerJoin('tasks', 'tasks.id', 'ticketTaskLinks.taskId')
        .select([
          'ticketTaskLinks.ticketId as ticketId',
          'tasks.id as id',
          'tasks.number as number',
          'tasks.title as title',
          'tasks.status as status',
          'tasks.source as source',
        ])
        .where('ticketTaskLinks.ticketId', 'in', [...visible.keys(), ticketId])
        .orderBy('tasks.number')
        .execute(),
    ]);
    const [logos, substatuses] = await Promise.all([
      companyLogos(root(), [...companies.values()]),
      substatusesById(root(), [
        ...seen.map((one) => one.substatusId),
        ticket.substatusId,
      ]),
    ]);
    const taskOf = (row: (typeof links)[number]) => ({
      id: str(row.id),
      number: Number(row.number),
      title: str(row.title),
      done: row.status === 'done',
      external: row.source === 'external',
    });
    const tasksOf = (id: string) =>
      links.filter((row) => row.ticketId === id).map(taskOf);
    // A group every other ticket has left says nothing: one ticket alone shares a problem with nobody.
    const standing = places.filter((row) => othersOf(row.groupId).size > 0);
    return standing.map((row) => {
      const others = othersOf(row.groupId);
      const named = [...others]
        .flatMap((id) => {
          const one = visible.get(id);
          return one ? [one] : [];
        })
        .sort((a, b) => Number(a.number) - Number(b.number));
      return {
        suggestionId: str(row.suggestionId),
        runId: str(row.runId),
        trigger: str(row.trigger) || null,
        authorizedBy: row.authorizedById
          ? { id: str(row.authorizedById), name: str(row.authorizedByName) }
          : null,
        theme: str(row.theme),
        reason: str(row.reason),
        describing: describing.has(str(row.groupId)),
        confirmedBy: saidBy(row.groupId).flatMap((personId) => {
          const person = confirmers.get(personId);
          return person ? [person] : [];
        }),
        confidence: groupingConfidence(row.confidence),
        at: toDate(row.createdAt)?.toISOString() ?? null,
        others: others.size,
        own: {
          id: ticketId,
          number: Number(ticket.number),
          title: str(ticket.title),
          company: str(companies.get(str(ticket.companyId))?.name) || null,
          companyId: str(ticket.companyId) || null,
          companyLogo: logos.get(str(ticket.companyId)) ?? null,
          ...rowState(ticket, companies, substatuses),
          done: ticket.status === 'done',
          tasks: tasksOf(ticketId),
        },
        tickets: named.slice(0, MOST_GROUP_TICKETS).map((one) => ({
          id: str(one.id),
          number: Number(one.number),
          title: str(one.title),
          company: str(companies.get(str(one.companyId))?.name) || null,
          companyId: str(one.companyId) || null,
          companyLogo: logos.get(str(one.companyId)) ?? null,
          ...rowState(one, companies, substatuses),
          sameCompany:
            Boolean(one.companyId) && one.companyId === ticket.companyId,
          done: one.status === 'done',
          tasks: tasksOf(str(one.id)),
        })),
      };
    });
  };

  /**
   * The tickets the last look was not sure report the same problem as this one, those this person may open: a
   * ticket's existence is no more theirs to learn here than anywhere, and the reason speaks of them all, so it is
   * given only to someone who may see them all. One standing in this ticket's group by now is no longer in doubt.
   */
  const maybeSameOf = async (
    c: Context<SupportEnv>,
    ticket: Record<string, unknown>,
  ) => {
    const ticketId = str(ticket.id);
    const rows = await root()
      .query.selectFrom('supportAgentSuggestions')
      .select(['id', 'runId', 'value', 'reason'])
      .where('ticketId', '=', ticketId)
      .where('action', '=', 'maybeSame')
      .where('status', '=', 'pending')
      .orderBy('id')
      .execute();
    if (!rows.length) return null;
    const places = await root()
      .query.selectFrom('supportAgentSuggestions')
      .select(['ticketId', 'value'])
      .where('action', '=', 'linkTask')
      .where('status', 'in', [...IN_GROUP])
      .where('ticketId', 'in', [ticketId, ...rows.map((row) => str(row.value))])
      .execute();
    const groupOf = new Map(
      places.map((row) => [str(row.ticketId), str(row.value)]),
    );
    const own = groupOf.get(ticketId);
    const doubted = rows.filter(
      (row) => !(own && groupOf.get(str(row.value)) === own),
    );
    if (!doubted.length) return null;
    const policy = await ticketPolicy(c.get('authz'), 'view');
    if (!policy) return null;
    const seen = (
      (await root()
        .repository('tickets')
        .withPolicy(policy)
        .findMany({
          filter: (f) =>
            f.or(doubted.map((row) => f.string('id').eq(str(row.value)))),
        })) as readonly Record<string, unknown>[]
    ).filter((one) => !one.mergedIntoId);
    if (!seen.length) return null;
    const visible = new Map(seen.map((one) => [str(one.id), one]));
    const companies = await byIds(
      root(),
      'companies',
      ['id', 'name', 'shortName', 'logoFileId'],
      seen.map((one) => one.companyId).filter(Boolean),
    );
    const [logos, substatuses] = await Promise.all([
      companyLogos(root(), [...companies.values()]),
      substatusesById(
        root(),
        seen.map((one) => one.substatusId),
      ),
    ]);
    const shown = doubted.flatMap((row) => {
      const one = visible.get(str(row.value));
      return one ? [{ row, one }] : [];
    });
    return {
      runId: str(shown[0].row.runId),
      reason:
        shown.length === doubted.length
          ? str(shown[0].row.reason) || null
          : null,
      tickets: shown
        .map(({ row, one }) => ({
          suggestionId: str(row.id),
          id: str(one.id),
          number: Number(one.number),
          title: str(one.title),
          company: str(companies.get(str(one.companyId))?.name) || null,
          companyId: str(one.companyId) || null,
          companyLogo: logos.get(str(one.companyId)) ?? null,
          ...rowState(one, companies, substatuses),
          sameCompany:
            Boolean(one.companyId) && one.companyId === ticket.companyId,
          done: one.status === 'done',
        }))
        .sort((a, b) => a.number - b.number),
    };
  };

  /** The ticket a staff member may see, or not found: its existence is no more theirs to learn than its content. */
  const viewable = async (c: Context<SupportEnv>, ticketId: string) => {
    const policy = await ticketPolicy(c.get('authz'), 'view');
    const row = policy
      ? await root()
          .repository('tickets')
          .withPolicy(policy)
          .findOne({ filter: { id: ticketId } })
      : null;
    if (!row) throw ticketNotFound(ticketId);
    return row;
  };
  const viewTickets = requireAction(
    { resource: TICKETS_RESOURCE, action: 'view' },
    ['tickets'],
  );
  const readAgents: MiddlewareHandler<SupportEnv> = async (c, next) => {
    await c.get('authz').require({
      resource: { type: 'settings', id: AGENT_SETTINGS },
      action: 'read',
    });
    return next();
  };

  routes.get(
    '/supportAgentRuns',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List what the agents did',
      operationId: 'listSupportAgentRuns',
      description: `Newest first, of every capability or of those named, each with what a person took back of what it set by itself (\`changed\`); \`changed=true\` answers only the runs with something taken back, which is where triage was wrong, and \`changed=false\` only the others; \`grouped\`, \`doubted\` and \`nothing\` narrow the looks for the same problem by what they found. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': listResponse(AgentRun),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({
        page: Page,
        pageSize: PageSize,
        status: z.enum(AGENT_RUN_STATUSES).optional(),
        capability: z
          .string()
          .transform((value) => value.split(','))
          .pipe(z.array(z.enum(AGENT_CAPABILITIES)).min(1))
          .optional()
          .meta({
            description:
              'Only the runs of these capabilities, separated by commas: what one card of Agent settings does, on its own page, such as `translate,translateReply,translateAck`.',
          }),
        changed: z.enum(['true', 'false']).optional().meta({
          description:
            '`true`: only the runs a person took something back of, a tag or a priority triage set or a ticket a look put in a group. `false`: only the runs nothing was taken back of.',
        }),
        grouped: z.enum(['true']).optional().meta({
          description:
            'Only the looks for the same problem that put a ticket in a group.',
        }),
        doubted: z.enum(['true']).optional().meta({
          description:
            'Only the looks for the same problem that were not sure of a ticket.',
        }),
        nothing: z.enum(['true']).optional().meta({
          description:
            'Only the looks for the same problem that neither put a ticket in a group nor were not sure of one.',
        }),
        mode: z.enum(['suggest', 'auto']).optional().meta({
          description:
            'Only the automatic replies of one mode: `suggest` a trial, its reply waiting for a person to send it, `auto` sent directly (held as a draft where it could not be).',
        }),
      }),
    ),
    async (c) => {
      const {
        page,
        pageSize,
        status,
        capability,
        changed,
        grouped,
        doubted,
        nothing,
        mode,
      } = c.req.valid('query');
      // What a run set by itself that a person took back: its suggestions, of those actions, a person rejected.
      const takenBack = () =>
        root()
          .query.selectFrom('supportAgentSuggestions')
          .where('action', 'in', [...SET_BY_ITSELF])
          .where('status', '=', 'rejected' satisfies SuggestionStatus);
      // The runs with a suggestion of one action: the looks that grouped a ticket, or were not sure of one.
      const runsWith = async (action: (typeof AGENT_ACTIONS)[number]) =>
        new Set(
          (
            await root()
              .query.selectFrom('supportAgentSuggestions')
              .where('action', '=', action)
              .select(['runId'])
              .execute()
          ).map((row) => str(row.runId)),
        );
      // The automatic replies of one mode, which only their results say; a trial from before it was named `suggest`
      // was `test`.
      const repliesIn = async (wanted: 'suggest' | 'auto') =>
        new Set(
          (
            await root()
              .query.selectFrom('supportAgentRuns')
              .where('capability', '=', 'reply')
              .select(['id', 'result'])
              .execute()
          )
            .filter((row) => {
              const ran = parseJson<{ mode?: unknown }>(row.result)?.mode;
              return wanted === 'auto'
                ? ran === 'auto'
                : ran === 'suggest' || ran === 'test';
            })
            .map((row) => str(row.id)),
        );
      const listed = async (): Promise<{
        total: number;
        rows: Record<string, unknown>[];
      }> => {
        // Runs narrowed by what came of them are told by their suggestions, which a repository's filter does not
        // reach, and the query builder takes no query in place of a list: their ids are read first. They are as many
        // as the runs a person corrected, or the looks that found something, a number a list holds.
        const corrected = changed
          ? new Set(
              (await takenBack().select(['runId']).execute()).map((row) =>
                str(row.runId),
              ),
            )
          : null;
        const wanted = [
          changed === 'true' ? corrected : null,
          grouped ? await runsWith('linkTask') : null,
          doubted ? await runsWith('maybeSame') : null,
          mode ? await repliesIn(mode) : null,
        ].filter((one): one is Set<string> => one !== null);
        // Every set asked for: a run is listed that is in all of them.
        const [first] = wanted;
        const within = first
          ? [...first].filter((id) => wanted.every((set) => set.has(id)))
          : null;
        // Left out: the runs a person corrected, where those nothing was changed of are asked for, and the looks
        // that grouped or doubted, where those that found nothing are.
        const without = [
          ...new Set([
            ...(changed === 'false' && corrected ? corrected : []),
            ...(nothing
              ? [
                  ...(await runsWith('linkTask')),
                  ...(await runsWith('maybeSame')),
                ]
              : []),
          ]),
        ];
        // None is in every set: there is nothing to list. Nothing to leave out: the rest is every run.
        if (within && !within.length) return { total: 0, rows: [] };
        // Several capabilities are a list to match, which the query builder says as `in`.
        if (within || without.length || capability) {
          const base = () => {
            let query = root().query.selectFrom('supportAgentRuns');
            if (within) query = query.where('id', 'in', within);
            if (without.length) query = query.where('id', 'not in', without);
            if (status) query = query.where('status', '=', status);
            if (capability) query = query.where('capability', 'in', capability);
            return query;
          };
          const counted = await base()
            .select((eb) => [eb.fn.countAll<number>().as('total')])
            .executeTakeFirst();
          return {
            total: Number(counted?.total ?? 0),
            rows: await base()
              .selectAll()
              .orderBy('createdAt', 'desc')
              .orderBy('id', 'desc')
              .limit(pageSize)
              .offset((page - 1) * pageSize)
              .execute(),
          };
        }
        const repository = root().repository('supportAgentRuns');
        // Left out rather than empty, which a repository refuses.
        const where = status ? { filter: { status } } : {};
        return {
          total: await repository.count(where),
          rows: await repository.findMany({
            ...where,
            sort: (s) => [s.field('createdAt').desc(), s.field('id').desc()],
            limit: pageSize,
            offset: (page - 1) * pageSize,
          }),
        };
      };
      const { total, rows } = await listed();
      const runIds = rows.map((row) => str(row.id));
      const backRows = runIds.length
        ? await takenBack()
            .where('runId', 'in', runIds)
            .select([
              'id',
              'runId',
              'ticketId',
              'action',
              'value',
              'reason',
              'decidedById',
              'decidedAt',
            ])
            .orderBy('id', 'asc')
            .execute()
        : [];
      // What a look was not sure of, with how a person answered it.
      const doubtRows = runIds.length
        ? await root()
            .query.selectFrom('supportAgentSuggestions')
            .where('action', '=', 'maybeSame')
            .where('runId', 'in', runIds)
            .select([
              'id',
              'runId',
              'value',
              'status',
              'reason',
              'decidedById',
              'decidedAt',
            ])
            .orderBy('id', 'asc')
            .execute()
        : [];
      // What became of the replies the runs drafted or sent.
      const replyRows = runIds.length
        ? await root()
            .query.selectFrom('supportAgentSuggestions')
            .where('action', 'in', [...REPLY_ACTIONS])
            .where('runId', 'in', runIds)
            .select(['runId', 'status', 'decidedById', 'decidedAt'])
            .execute()
        : [];
      const results = new Map(
        rows.map((row) => [str(row.id), agentRunResult(row.result)]),
      );
      // The groups whose description a run wrote again, by their name as it stands and the tickets standing in them.
      const describedIds = [
        ...new Set(
          rows
            .filter((row) => row.capability === 'groupBrief')
            .map((row) => str(results.get(str(row.id))?.groupId))
            .filter(Boolean),
        ),
      ];
      const [describedGroups, describedMembers] = describedIds.length
        ? await Promise.all([
            root()
              .query.selectFrom('supportAgentGroups')
              .select(['id', 'theme'])
              .where('id', 'in', describedIds)
              .execute(),
            root()
              .query.selectFrom('supportAgentSuggestions')
              .select(['value', 'ticketId'])
              .where('action', '=', 'linkTask')
              .where('status', 'in', [...IN_GROUP])
              .where('value', 'in', describedIds)
              .execute(),
          ])
        : [[], []];
      const [tickets, people, tagRows] = await Promise.all([
        byIds(
          root(),
          'tickets',
          ['id', 'number', 'title'],
          [
            ...rows.map((row) => str(row.ticketId)),
            ...describedMembers.map((row) => str(row.ticketId)),
            ...backRows
              .filter((row) => row.action === 'linkTask')
              .map((row) => str(row.ticketId)),
            ...doubtRows.map((row) => str(row.value)),
            // The tickets a look named as reporting the same problem.
            ...[...results.values()].flatMap((result) =>
              Array.isArray(result?.found) ? (result.found as unknown[]) : [],
            ),
          ],
        ),
        userNames(
          root(),
          [
            ...rows.map((row) => str(row.authorizedById)),
            ...backRows.map((row) => str(row.decidedById)),
            ...doubtRows.map((row) => str(row.decidedById)),
            ...replyRows.map((row) => str(row.decidedById)),
          ].filter(Boolean),
        ),
        byIds(
          root(),
          'tags',
          ['id', 'name', 'color'],
          [
            ...[...results.values()].flatMap(
              (result) => (result?.tagIds as string[] | undefined) ?? [],
            ),
            ...backRows
              .filter((row) => row.action === 'addTag')
              .map((row) => str(row.value)),
          ],
        ),
      ]);
      const ticketOf = (id: unknown) => {
        const ticket = tickets.get(str(id));
        return ticket
          ? {
              id: str(ticket.id),
              number: Number(ticket.number),
              title: str(ticket.title),
            }
          : null;
      };
      const doubtsOf = (id: string) =>
        doubtRows
          .filter((row) => str(row.runId) === id)
          .map((row) => ({
            id: str(row.id),
            other: ticketOf(row.value),
            status: row.status as SuggestionStatus,
            reason: str(row.reason),
            decidedBy: people.get(str(row.decidedById)) ?? null,
            decidedAt: toDate(row.decidedAt)?.toISOString() ?? null,
          }));
      const causes = await directRejections(
        replyRows
          .filter((row) => row.status === 'rejected')
          .map((row) => ({ runId: row.runId, decidedById: row.decidedById })),
      );
      const replyOf = (id: string) => {
        const row = replyRows.find((one) => str(one.runId) === id);
        return row
          ? {
              status: row.status as SuggestionStatus,
              decidedBy: people.get(str(row.decidedById)) ?? null,
              decidedAt: toDate(row.decidedAt)?.toISOString() ?? null,
              cause: causes.get(id) ?? null,
            }
          : null;
      };
      const changedOf = (id: string) =>
        backRows
          .filter((row) => str(row.runId) === id)
          .map((row) => {
            const tag =
              row.action === 'addTag' ? tagRows.get(str(row.value)) : null;
            return {
              id: str(row.id),
              tag: tag
                ? {
                    id: str(tag.id),
                    name: str(tag.name),
                    color: str(tag.color),
                  }
                : null,
              priority:
                row.action === 'setPriority' &&
                (PRIORITIES as readonly string[]).includes(str(row.value))
                  ? (row.value as (typeof PRIORITIES)[number])
                  : null,
              ticket: row.action === 'linkTask' ? ticketOf(row.ticketId) : null,
              reason: str(row.reason),
              decidedBy: people.get(str(row.decidedById)) ?? null,
              decidedAt: toDate(row.decidedAt)?.toISOString() ?? null,
            };
          });
      /** A described group as it stands, its tickets by number; null once it is gone. */
      const describedGroupOf = (groupId: unknown) => {
        const group = describedGroups.find((one) => one.id === groupId);
        if (!group) return null;
        return {
          theme: str(group.theme),
          tickets: describedMembers
            .filter((row) => row.value === groupId)
            .flatMap((row) => {
              const ticket = ticketOf(row.ticketId);
              return ticket ? [ticket] : [];
            })
            .sort((a, b) => a.number - b.number),
        };
      };
      const resultOf = (id: string) => {
        const result = results.get(id);
        if (!result) return null;
        // A group's description written again: the group, what it wrote or that it kept the one there, and a new
        // name where it gave one.
        if (typeof result.groupId === 'string')
          return {
            group: describedGroupOf(result.groupId),
            ...(typeof result.text === 'string' ? { text: result.text } : {}),
            ...(result.kept === true ? { kept: true } : {}),
            ...(typeof result.theme === 'string' &&
            typeof result.themeBefore === 'string'
              ? { renamed: result.theme }
              : {}),
          };
        if (Array.isArray(result.themes))
          return {
            themes: (result.themes as Record<string, unknown>[]).map(
              (theme) => ({
                theme: str(theme.theme),
                tickets: Number(theme.tickets),
              }),
            ),
            spikes: Number(result.spikes ?? 0),
          };
        // A next step: what it proposed, by kind.
        if (Array.isArray(result.actions))
          return {
            steps: (result.actions as Record<string, unknown>[]).map(
              (action) => ({
                kind: action.kind as NextStepKind,
                reason: str(action.reason),
              }),
            ),
          };
        // One ticket's look for the same problem: the problem it found, with how many tickets report it, this one
        // counted, and how many of them joined its group. Shown as the groupings of before are.
        if ('added' in result)
          return {
            groups:
              typeof result.theme === 'string' && Number(result.tickets) > 0
                ? [
                    {
                      theme: result.theme,
                      tickets: Number(result.tickets) + 1,
                    },
                  ]
                : [],
            proposed: Number(result.added ?? 0),
            // The other tickets it named as reporting the problem, for a look that recorded them; one deleted
            // since is left out.
            ...(Array.isArray(result.found)
              ? {
                  found: (result.found as unknown[]).flatMap((id) => {
                    const ticket = ticketOf(id);
                    return ticket ? [ticket] : [];
                  }),
                }
              : {}),
            // What it did besides: how many tickets it was not sure of, and whether it took the ticket out of the
            // group it no longer found.
            ...(Array.isArray(
              (result.unsure as { tickets?: unknown } | undefined)?.tickets,
            )
              ? {
                  doubted: (result.unsure as { tickets: unknown[] }).tickets
                    .length,
                }
              : {}),
            ...(result.left === true ? { left: true } : {}),
          };
        if (Array.isArray(result.groups))
          return {
            groups: (result.groups as Record<string, unknown>[]).map(
              (group) => ({
                theme: str(group.theme),
                tickets: Number(group.tickets),
              }),
            ),
            proposed: Number(result.proposed ?? 0),
          };
        // A translation: the language found, any asked for, and the translation, none when it needed none.
        if ('language' in result)
          return {
            language:
              typeof result.language === 'string' ? result.language : null,
            requested:
              typeof result.requested === 'string' ? result.requested : null,
            ...(typeof result.text === 'string' ? { text: result.text } : {}),
          };
        // An investigation, or a ticket's summary: the conclusion, one or two sentences, not the note it heads. An
        // investigation keeps it as its note's first section, or, made before, as a `summary` of its own.
        if (typeof result.summary === 'string' && !('text' in result))
          return { summary: result.summary };
        if (typeof result.note === 'string')
          return { summary: firstSection(result.note) };
        if (typeof result.text === 'string')
          return {
            text: result.text,
            // A colleague's reply translated: the language it was put into.
            ...(typeof result.target === 'string'
              ? { target: result.target }
              : {}),
            ...(typeof result.answerable === 'boolean'
              ? {
                  answerable: result.answerable,
                  citations: result.citations as z.infer<typeof Citation>[],
                }
              : {}),
            ...(result.mode
              ? {
                  mode: result.mode as 'test' | 'suggest' | 'auto',
                  handoff: (result.handoff ?? null) as {
                    reason: (typeof HANDOFF_REASONS)[number];
                    note: string;
                  } | null,
                  ...(typeof result.sent === 'boolean'
                    ? { sent: result.sent }
                    : {}),
                  ...(typeof result.held === 'string'
                    ? { held: result.held as (typeof HELD_REASONS)[number] }
                    : {}),
                }
              : {}),
          };
        return {
          tags: ((result.tagIds as string[] | undefined) ?? []).flatMap(
            (tagId) => {
              // A tag deleted since is no longer anything to show.
              const tag = tagRows.get(tagId);
              return tag
                ? [{ id: tagId, name: str(tag.name), color: str(tag.color) }]
                : [];
            },
          ),
          priority: result.priority as (typeof PRIORITIES)[number],
          reason: str(result.reason),
        };
      };
      return c.json({
        data: rows.map((row) => {
          const id = str(row.id);
          const ticket = tickets.get(str(row.ticketId));
          return {
            id,
            capability: row.capability as (typeof AGENT_CAPABILITIES)[number],
            status: row.status as (typeof AGENT_RUN_STATUSES)[number],
            ticket: ticket
              ? {
                  id: str(ticket.id),
                  number: Number(ticket.number),
                  title: str(ticket.title),
                }
              : null,
            authorizedBy: people.get(str(row.authorizedById)) ?? null,
            model: str(row.model) || null,
            trigger: str(row.trigger) || null,
            skillVersion: str(row.skillVersion) || null,
            attempts: Number(row.attempts),
            failureCode: str(row.failureCode) || null,
            result: resultOf(id),
            changed: changedOf(id),
            doubts: doubtsOf(id),
            reply: replyOf(id),
            createdAt: toDate(row.createdAt)!.toISOString(),
            finishedAt: toDate(row.finishedAt)?.toISOString() ?? null,
          };
        }),
        meta: { total, page, pageSize },
      });
    },
  );

  routes.get(
    '/supportAgentStats',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'How people have answered what the agents proposed',
      operationId: 'listSupportAgentStats',
      description: `Per action: how many suggestions stand at each status. Expired ones were overtaken before anyone decided, so the rate of acceptance is accepted over accepted, edited and rejected. The look for the same problem (\`linkTask\`) is counted by what it judged, not by ticket: a group of n tickets is n - 1 judgements, the first ticket having been put with nothing. None is accepted by a click and none is pending: one counts as rejected for each ticket a person took out of the group, and the rest as accepted, as what triage set counts as kept until a person changes it; a ticket a person put in a group is not counted there. What the look was not sure of (\`maybeSame\`) is counted by how people answered it: accepted where they said it is the same problem, rejected where they said it is not, pending while nobody has. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(
          z.array(
            z.object({
              action: z.enum(AGENT_ACTIONS),
              pending: z.number().int(),
              accepted: z.number().int(),
              edited: z.number().int(),
              rejected: z.number().int(),
              expired: z.number().int(),
              sent: z.number().int().meta({
                description:
                  'Customer replies the agent sent itself and nobody has marked wrong.',
              }),
              held: z.number().int().optional().meta({
                description:
                  'For `customerReply`, the drafts decided whose own words would have kept them from going out by themselves (not grounded, or asking again). They are left out of `accepted`, `edited` and `rejected`, as out of the bar for sending, so the rate is of what sending would send.',
              }),
              direct: z
                .object({
                  flagged: z.number().int(),
                  handedOver: z.number().int(),
                })
                .optional()
                .meta({
                  description:
                    'For `customerReply`, the replies the agent sent itself that were counted against it: marked wrong by a person, or followed by the customer asking for a person. They are left out of its `rejected`, which counts only the drafts a person set aside, so its rate is how far its drafts were used; those sent directly are read against `sent`.',
                }),
            }),
          ),
        ),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      // Every action's count at every status in one query, each pair not found counted as none.
      const counted = new Map(
        (
          await root()
            .query.selectFrom('supportAgentSuggestions')
            .select((eb) => [
              'action',
              'status',
              eb.fn.countAll<number | string>().as('count'),
            ])
            .groupBy(['action', 'status'])
            .execute()
        ).map((row) => [
          `${str(row.action)}:${str(row.status)}`,
          Number(row.count),
        ]),
      );
      const data = AGENT_ACTIONS.map((action) => ({
        action,
        ...(Object.fromEntries(
          SUGGESTION_STATUSES.map((status) => [
            status,
            counted.get(`${action}:${status}`) ?? 0,
          ]),
        ) as Record<SuggestionStatus, number>),
      }));
      // What the look for the same problem judged is each ticket it put with others: the first ticket of a group was
      // put with nothing, so a group of n tickets is n - 1 judgements, and two tickets taken apart is one of them
      // turned down rather than one of two. Nobody accepts one by a click, and none waits to be accepted: as with
      // what triage sets, a judgement holds until a person takes its ticket out, so what was found shows in the
      // figures at once.
      const places = await root()
        .query.selectFrom('supportAgentSuggestions')
        .select(['value as groupId', 'status'])
        .where('action', '=', 'linkTask')
        .where('status', 'in', [...IN_GROUP, 'rejected'])
        .execute();
      const groups = new Map<string, { standing: number; takenOut: number }>();
      for (const place of places) {
        const id = str(place.groupId);
        const group = groups.get(id) ?? { standing: 0, takenOut: 0 };
        if (place.status === 'rejected') group.takenOut += 1;
        // A place a person made, by saying a ticket the look doubted is the same problem, is no judgement of the
        // look's: it is counted where it was answered, under `maybeSame`.
        else if (place.status === 'pending') group.standing += 1;
        groups.set(id, group);
      }
      const grouped = data.find((row) => row.action === 'linkTask');
      if (grouped) {
        grouped.pending = 0;
        grouped.accepted = 0;
        grouped.rejected = 0;
        for (const group of groups.values()) {
          const judged = Math.max(0, group.standing + group.takenOut - 1);
          const rejected = Math.min(group.takenOut, judged);
          grouped.rejected += rejected;
          grouped.accepted += judged - rejected;
        }
      }
      // The customer agent's replies sent directly are read apart from its drafts: what was counted against them is
      // taken out of the drafts' rejections and said by what turned it.
      const replies = data.find((row) => row.action === 'customerReply');
      if (replies) {
        const causes = await directRejections(
          await root()
            .query.selectFrom('supportAgentSuggestions')
            .select(['runId', 'decidedById'])
            .where(
              'action',
              '=',
              'customerReply' satisfies (typeof AGENT_ACTIONS)[number],
            )
            .where('status', '=', 'rejected' satisfies SuggestionStatus)
            .execute(),
        );
        const direct = { flagged: 0, handedOver: 0 };
        for (const cause of causes.values()) direct[cause] += 1;
        replies.rejected -= causes.size;
        // Drafts its words would have kept for a person are no measure of what sending sends: counted apart.
        const kept = await root()
          .query.selectFrom('supportAgentSuggestions')
          .select(['status'])
          .where(
            'action',
            '=',
            'customerReply' satisfies (typeof AGENT_ACTIONS)[number],
          )
          .where('held', 'is not', null)
          .execute();
        let held = 0;
        for (const { status } of kept) {
          if (
            status === 'accepted' ||
            status === 'edited' ||
            status === 'rejected' ||
            status === 'pending'
          ) {
            replies[status] -= 1;
            if (status !== 'pending') held += 1;
          }
        }
        Object.assign(replies, { direct, held });
      }
      return c.json({ data });
    },
  );

  const GroupTicketState = ['found', 'person', 'out'] as const;
  const AgentGroupRow = z
    .object({
      id: z.string(),
      runId: z.string(),
      theme: z.string(),
      reason: z.string().meta({
        description:
          'What the group’s tickets share. Empty for a group a person just made by their word, until it is written.',
      }),
      describing: z.boolean().meta({
        description:
          'Its tickets changed and what they share is being written again: `reason` speaks of the tickets before.',
      }),
      confirmedBy: z
        .array(z.object({ id: z.string(), name: z.string() }))
        .meta({
          description:
            'The people whose word put tickets in the group. Empty where a look found every ticket.',
        }),
      at: z.iso.datetime(),
      updatedAt: z.iso.datetime().meta({
        description:
          'When its tickets last changed: a look put one in, a person said one is the same problem, or a person took one out. When it was made, where nothing has changed since.',
      }),
      lastLook: z
        .object({
          runId: z.string(),
          ticket: z.object({
            id: z.string(),
            number: z.number(),
            title: z.string(),
          }),
        })
        .nullable()
        .meta({
          description:
            'The latest look that put a ticket in the group, with the ticket it ran on: its process is read as that ticket’s, and concludes with the group as it stood then. Null once the run or the ticket is gone.',
        }),
      tickets: z.array(
        z.object({
          id: z.string(),
          number: z.number(),
          title: z.string(),
          state: z.enum(GroupTicketState).meta({
            description:
              'How it stands in the group: put there by the look (`found`), put there by a person who said a doubted ticket is the same problem (`person`), or taken out by a person (`out`).',
          }),
          decidedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
          decidedAt: z.iso.datetime().nullable(),
        }),
      ),
    })
    .meta({ ref: 'SupportAgentGroup' });

  routes.get(
    '/supportAgentGroups',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List the groups of tickets found to report one problem',
      operationId: 'listSupportAgentGroups',
      description: `The one whose tickets changed last first, each with every ticket that stands in it or was taken out of it, and by whom; all of them, or only those a person took a ticket out of. For the page of what the look for the same problem did. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': listResponse(AgentGroupRow),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({
        page: Page,
        pageSize: PageSize,
        takenOut: z.enum(['true']).optional().meta({
          description:
            'Only the groups a person took a ticket out of: where the look was wrong, which is what its rules are adjusted by.',
        }),
      }),
    ),
    async (c) => {
      const { page, pageSize, takenOut } = c.req.valid('query');
      // Every group's places, read once: when its tickets last changed orders the list, which no column holds.
      const every = await root()
        .query.selectFrom('supportAgentSuggestions')
        .select([
          'ticketId',
          'runId',
          'value',
          'status',
          'decidedById',
          'decidedAt',
          'createdAt',
        ])
        .where('action', '=', 'linkTask')
        .where('status', 'in', [...IN_GROUP, 'rejected'])
        .orderBy('id')
        .execute();
      const corrected = new Set(
        every
          .filter((place) => place.status === 'rejected')
          .map((place) => str(place.value)),
      );
      const time = (value: unknown): number => toDate(value)?.getTime() ?? 0;
      // A ticket put in by a look or a person's word is a place written then; one taken out is a place decided then.
      const changed = new Map<string, number>();
      for (const place of every) {
        const id = str(place.value);
        changed.set(
          id,
          Math.max(
            changed.get(id) ?? 0,
            time(place.createdAt),
            time(place.decidedAt),
          ),
        );
      }
      // A ticket deleted, or one a look took out, leaves no place behind: the description asked for then tells when.
      const askedAgain = await root()
        .query.selectFrom('supportAgentRuns')
        .select(['sourceEntryId', 'createdAt'])
        .where('capability', '=', 'groupBrief')
        .execute();
      for (const run of askedAgain) {
        const id = str(run.sourceEntryId);
        changed.set(id, Math.max(changed.get(id) ?? 0, time(run.createdAt)));
      }
      const updatedAt = (group: Record<string, unknown>): number =>
        Math.max(time(group.createdAt), changed.get(str(group.id)) ?? 0);
      const listed = (
        await root()
          .query.selectFrom('supportAgentGroups')
          .selectAll()
          .execute()
      )
        .filter((group) => !takenOut || corrected.has(str(group.id)))
        .sort(
          (a, b) =>
            updatedAt(b) - updatedAt(a) || (str(a.id) < str(b.id) ? 1 : -1),
        );
      const total = listed.length;
      const groups = listed.slice((page - 1) * pageSize, page * pageSize);
      const shown = new Set(groups.map((group) => str(group.id)));
      const places = every.filter((place) => shown.has(str(place.value)));
      // The latest look that put a ticket in each group, the one that made it where none has since: a place a look
      // wrote stands unanswered, and one a person made or took out is theirs.
      const lastRun = new Map(
        groups.map((group) => {
          const latest = places
            .filter(
              (place) => place.value === group.id && place.status === 'pending',
            )
            .sort((a, b) => time(b.createdAt) - time(a.createdAt))[0];
          return [str(group.id), str(latest?.runId ?? group.runId)] as const;
        }),
      );
      // The ticket each of those looks ran on: its process is that ticket's to open.
      const lookedFrom = new Map(
        (groups.length
          ? await root()
              .query.selectFrom('supportAgentRuns')
              .select(['id', 'ticketId'])
              .where('id', 'in', [...new Set(lastRun.values())])
              .execute()
          : []
        ).map((run) => [str(run.id), str(run.ticketId)]),
      );
      const [tickets, people, rewrites] = await Promise.all([
        byIds(
          root(),
          'tickets',
          ['id', 'number', 'title'],
          [
            ...places.map((place) => str(place.ticketId)),
            ...lookedFrom.values(),
          ].filter(Boolean),
        ),
        userNames(
          root(),
          places.map((place) => str(place.decidedById)).filter(Boolean),
        ),
        // The groups whose description is being written again, told as the ticket's own card tells it.
        groups.length
          ? root()
              .query.selectFrom('supportAgentRuns')
              .select('sourceEntryId')
              .where('capability', '=', 'groupBrief')
              .where('status', 'in', ['queued', 'running'])
              .where(
                'sourceEntryId',
                'in',
                groups.map((group) => str(group.id)),
              )
              .execute()
          : [],
      ]);
      const describing = new Set(rewrites.map((row) => str(row.sourceEntryId)));
      // Whose word put tickets in a group: a place written already answered, by them, as saying a doubted ticket
      // reports the same problem writes it. The same reading as the card's.
      const saidBy = (groupId: unknown) =>
        [
          ...new Set(
            places
              .filter(
                (place) =>
                  place.value === groupId &&
                  place.status !== 'rejected' &&
                  place.decidedById &&
                  toDate(place.decidedAt)?.getTime() ===
                    toDate(place.createdAt)?.getTime(),
              )
              .map((place) => str(place.decidedById)),
          ),
        ].flatMap((id) => {
          const person = people.get(id);
          return person ? [person] : [];
        });
      const lastLook = (groupId: string) => {
        const runId = lastRun.get(groupId) ?? '';
        const ticket = tickets.get(lookedFrom.get(runId) ?? '');
        return ticket
          ? {
              runId,
              ticket: {
                id: str(ticket.id),
                number: Number(ticket.number),
                title: str(ticket.title),
              },
            }
          : null;
      };
      return c.json({
        data: groups.map((group) => ({
          id: str(group.id),
          runId: str(group.runId),
          theme: str(group.theme),
          reason: str(group.reason),
          describing: describing.has(str(group.id)),
          confirmedBy: saidBy(group.id),
          at: toDate(group.createdAt)!.toISOString(),
          updatedAt: new Date(updatedAt(group)).toISOString(),
          lastLook: lastLook(str(group.id)),
          tickets: places
            .filter((place) => place.value === group.id)
            .flatMap((place) => {
              // A ticket deleted since is no longer anything to show.
              const ticket = tickets.get(str(place.ticketId));
              if (!ticket) return [];
              const state: (typeof GroupTicketState)[number] =
                place.status === 'rejected'
                  ? 'out'
                  : place.status === 'accepted'
                    ? 'person'
                    : 'found';
              return [
                {
                  id: str(ticket.id),
                  number: Number(ticket.number),
                  title: str(ticket.title),
                  state,
                  decidedBy: people.get(str(place.decidedById)) ?? null,
                  decidedAt: toDate(place.decidedAt)?.toISOString() ?? null,
                },
              ];
            })
            .sort((a, b) => a.number - b.number),
        })),
        meta: { total, page, pageSize },
      });
    },
  );

  /** The actions whose answers a capability's page lists one by one. */
  const ANSWERED_ACTIONS = [
    'addTag',
    'setPriority',
    'linkTask',
    'maybeSame',
  ] as const satisfies readonly (typeof AGENT_ACTIONS)[number][];
  const TicketRef = z.object({
    id: z.string(),
    number: z.number(),
    title: z.string(),
  });
  const AgentAnswer = z
    .object({
      id: z.string(),
      runId: z.string(),
      action: z.enum(ANSWERED_ACTIONS),
      status: z.enum(SUGGESTION_STATUSES),
      ticket: TicketRef.nullable(),
      tag: TagView.nullable().meta({
        description: 'For `addTag`, the tag triage set; null once deleted.',
      }),
      priority: z.enum(PRIORITIES).nullable().meta({
        description: 'For `setPriority`, the priority triage set.',
      }),
      group: z.object({ id: z.string(), theme: z.string() }).nullable().meta({
        description: 'For `linkTask`, the group the ticket was put in.',
      }),
      other: TicketRef.nullable().meta({
        description:
          'For `maybeSame`, the ticket the look was not sure reports the same problem.',
      }),
      reason: z.string(),
      decidedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
      decidedAt: z.iso.datetime().nullable(),
      createdAt: z.iso.datetime(),
    })
    .meta({ ref: 'SupportAgentAnswer' });

  routes.get(
    '/supportAgentAnswers',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List what the agents set or found, with how people answered',
      operationId: 'listSupportAgentAnswers',
      description: `One action’s suggestions, newest first, each with its ticket, what it set or found, why, and who answered it when: what a person took back of what triage set (\`addTag\`, \`setPriority\` with \`status=rejected\`), the tickets taken out of a group (\`linkTask\` with \`status=rejected\`), and the tickets a look was not sure of with their answers (\`maybeSame\`). The figures of \`supportAgentStats\` one by one, for choosing what to make an eval case of. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': listResponse(AgentAnswer),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({
        page: Page,
        pageSize: PageSize,
        action: z
          .string()
          .transform((value) => value.split(',').filter(Boolean))
          .pipe(z.array(z.enum(ANSWERED_ACTIONS)).min(1))
          .meta({ description: 'One action, or several joined by commas.' }),
        status: z.enum(SUGGESTION_STATUSES).optional(),
      }),
    ),
    async (c) => {
      const { page, pageSize, action, status } = c.req.valid('query');
      const base = () => {
        const query = root()
          .query.selectFrom('supportAgentSuggestions')
          .where('action', 'in', action);
        return status ? query.where('status', '=', status) : query;
      };
      const counted = await base()
        .select((eb) => [eb.fn.countAll<number>().as('total')])
        .executeTakeFirst();
      const total = Number(counted?.total ?? 0);
      const listed = base().select([
        'id',
        'runId',
        'ticketId',
        'action',
        'value',
        'reason',
        'status',
        'decidedById',
        'decidedAt',
        'createdAt',
      ]);
      // Of one status that people give, by when they gave it; otherwise by when it was found, since what nobody
      // answered has no such time and databases place those differently.
      const rows = await (
        status === 'rejected' || status === 'accepted' || status === 'edited'
          ? listed.orderBy('decidedAt', 'desc').orderBy('id', 'desc')
          : listed.orderBy('id', 'desc')
      )
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .execute();
      const valuesOf = (wanted: (typeof ANSWERED_ACTIONS)[number]) =>
        rows
          .filter((row) => row.action === wanted)
          .map((row) => str(row.value));
      const [tickets, people, tagRows, groups] = await Promise.all([
        byIds(
          root(),
          'tickets',
          ['id', 'number', 'title'],
          [...rows.map((row) => str(row.ticketId)), ...valuesOf('maybeSame')],
        ),
        userNames(
          root(),
          rows.map((row) => str(row.decidedById)).filter(Boolean),
        ),
        byIds(root(), 'tags', ['id', 'name', 'color'], valuesOf('addTag')),
        byIds(
          root(),
          'supportAgentGroups',
          ['id', 'theme'],
          valuesOf('linkTask'),
        ),
      ]);
      const ticketOf = (id: unknown) => {
        const ticket = tickets.get(str(id));
        return ticket
          ? {
              id: str(ticket.id),
              number: Number(ticket.number),
              title: str(ticket.title),
            }
          : null;
      };
      return c.json({
        data: rows.map((row) => {
          const tag =
            row.action === 'addTag' ? tagRows.get(str(row.value)) : null;
          const group =
            row.action === 'linkTask' ? groups.get(str(row.value)) : null;
          return {
            id: str(row.id),
            runId: str(row.runId),
            action: row.action as (typeof ANSWERED_ACTIONS)[number],
            status: row.status as SuggestionStatus,
            ticket: ticketOf(row.ticketId),
            tag: tag
              ? { id: str(tag.id), name: str(tag.name), color: str(tag.color) }
              : null,
            priority:
              row.action === 'setPriority' &&
              (PRIORITIES as readonly string[]).includes(str(row.value))
                ? (row.value as (typeof PRIORITIES)[number])
                : null,
            group: group
              ? { id: str(group.id), theme: str(group.theme) }
              : null,
            other: row.action === 'maybeSame' ? ticketOf(row.value) : null,
            reason: str(row.reason),
            decidedBy: people.get(str(row.decidedById)) ?? null,
            decidedAt: toDate(row.decidedAt)?.toISOString() ?? null,
            createdAt: toDate(row.createdAt)!.toISOString(),
          };
        }),
        meta: { total, page, pageSize },
      });
    },
  );

  const WeekInsight = z
    .object({
      id: z.string(),
      periodStart: z.iso.datetime(),
      periodEnd: z.iso.datetime(),
      tickets: z.number().int(),
      previousTickets: z.number().int().meta({
        description: 'How many came in the week before, to compare with.',
      }),
      themes: z.array(
        z.object({
          theme: z.string(),
          note: z.string(),
          tickets: z
            .array(
              z.object({
                id: z.string(),
                number: z.number(),
                title: z.string(),
              }),
            )
            .meta({ description: 'Those that still exist.' }),
        }),
      ),
      spikes: z.array(
        z.object({
          company: z
            .object({
              id: z.string(),
              name: z.string(),
              shortName: z.string().nullable(),
              logo: z
                .object({
                  fileId: z.string(),
                  mimeType: z.string(),
                  contentUrl: z.string(),
                  updatedAt: z.string(),
                })
                .nullable(),
            })
            .nullable(),
          tickets: z.number().int(),
          usual: z.number().meta({
            description: 'The company’s average week over the four before.',
          }),
        }),
      ),
      createdAt: z.iso.datetime(),
    })
    .meta({ ref: 'SupportWeekInsight' });

  routes.get(
    '/supportInsights',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List the weekly summaries of tickets',
      operationId: 'listSupportInsights',
      description: `Newest first: each week's count against the week before, the themes its tickets ran to, and the companies whose tickets jumped, whose owners were told. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': listResponse(WeekInsight),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', z.object({ page: Page, pageSize: PageSize })),
    async (c) => {
      const { page, pageSize } = c.req.valid('query');
      const [{ total }] = await root()
        .query.selectFrom('supportInsights')
        .select((eb) => [eb.fn.countAll<number>().as('total')])
        .execute();
      const rows = await root()
        .query.selectFrom('supportInsights')
        .selectAll()
        .orderBy('periodEnd', 'desc')
        .orderBy('id', 'desc')
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .execute();
      const parsed = rows.map((row) => ({
        row,
        themes:
          parseJson<{ theme: string; note: string; ticketIds: string[] }[]>(
            row.themes,
          ) ?? [],
        spikes:
          parseJson<{ companyId: string; tickets: number; usual: number }[]>(
            row.spikes,
          ) ?? [],
      }));
      const [tickets, companies] = await Promise.all([
        byIds(
          root(),
          'tickets',
          ['id', 'number', 'title'],
          parsed.flatMap((item) =>
            item.themes.flatMap((theme) => theme.ticketIds),
          ),
        ),
        byIds(
          root(),
          'companies',
          ['id', 'name', 'shortName', 'logoFileId'],
          parsed.flatMap((item) => item.spikes.map((spike) => spike.companyId)),
        ),
      ]);
      // Each company by its mark and its short name, as a ticket's row shows it.
      const logos = await companyLogos(root(), [...companies.values()]);
      return c.json({
        data: parsed.map(({ row, themes, spikes }) => ({
          id: str(row.id),
          periodStart: toDate(row.periodStart)!.toISOString(),
          periodEnd: toDate(row.periodEnd)!.toISOString(),
          tickets: Number(row.tickets),
          previousTickets: Number(row.previousTickets),
          themes: themes.map((theme) => ({
            theme: theme.theme,
            note: theme.note,
            tickets: theme.ticketIds.flatMap((id) => {
              const ticket = tickets.get(id);
              return ticket
                ? [
                    {
                      id: str(ticket.id),
                      number: Number(ticket.number),
                      title: str(ticket.title),
                    },
                  ]
                : [];
            }),
          })),
          spikes: spikes.map((spike) => {
            const company = companies.get(spike.companyId);
            return {
              company: company
                ? {
                    id: str(company.id),
                    name: str(company.name),
                    shortName: str(company.shortName) || null,
                    logo: logos.get(str(company.id)) ?? null,
                  }
                : null,
              tickets: spike.tickets,
              usual: spike.usual,
            };
          }),
          createdAt: toDate(row.createdAt)!.toISOString(),
        })),
        meta: { total: Number(total), page, pageSize },
      });
    },
  );

  routes.get(
    '/tickets/:ticketId/agentInsights',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'What the agents say about a ticket',
      operationId: 'getTicketAgentInsights',
      description:
        'Its summary and what is waiting for a person to decide. Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': dataResponse(Insights),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const ticket = await viewable(c, ticketId);
      const { values } = await readSetting(root(), 'agent');
      const works = await agentWorking(root(), values);
      const [summary, triage, reply, investigation] = await Promise.all([
        // The next step's run writes the summary too: one skill, under one switch.
        service()
          .skillVersion('ticket-brief')
          .then((version) =>
            summaryOf(
              root(),
              ticket,
              works && values.nextStep === 'on',
              version,
            ),
          ),
        root()
          .query.selectFrom('supportAgentRuns')
          .select('id')
          .where('ticketId', '=', ticketId)
          .where('capability', '=', 'triage')
          .where('status', 'in', ['queued', 'running'])
          .limit(1)
          .execute(),
        works &&
        (values.customerAgent === 'suggest' || values.customerAgent === 'auto')
          ? root()
              .query.selectFrom('supportAgentRuns')
              .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
              .select([
                'supportAgentRuns.id as id',
                'supportAgentRuns.status as status',
                'supportAgentRuns.result as result',
                'supportAgentRuns.trigger as trigger',
                'supportAgentRuns.authorizedById as authorizedById',
                'user.name as authorizedByName',
              ])
              .where('ticketId', '=', ticketId)
              .where('capability', '=', 'reply')
              .orderBy('supportAgentRuns.id', 'desc')
              .limit(1)
              .executeTakeFirst()
          : Promise.resolve(undefined),
        investigationOf(root(), ticket, works && values.investigation === 'on'),
      ]);
      const nextStep = await nextStepOf(
        root(),
        ticket,
        works && values.nextStep === 'on',
        await service().skillVersion('ticket-brief'),
      );
      const replyResult = agentRunResult(reply?.result);
      // Someone has answered the customer since: what it handed over is in hand.
      const answeredSince = reply
        ? await root()
            .query.selectFrom('ticketEntries')
            .select('id')
            .where('ticketId', '=', ticketId)
            .where('type', '=', 'reply')
            .where('id', '>', str(reply.id))
            .executeTakeFirst()
        : undefined;
      const replySuggestion = reply
        ? await root()
            .query.selectFrom('supportAgentSuggestions')
            .select('status')
            .where('runId', '=', str(reply.id))
            .where('action', '=', 'customerReply')
            .executeTakeFirst()
        : undefined;
      const sent = replyResult?.sent === true;
      // What was tried while only trying is for judging, not for the ticket.
      const shownReply =
        reply && replyResult?.mode !== 'test'
          ? {
              runId: str(reply.id),
              status: reply.status as (typeof AGENT_RUN_STATUSES)[number],
              waiting: replySuggestion?.status === 'pending',
              sent,
              flagged: sent && replySuggestion?.status === 'rejected',
              handoff: answeredSince
                ? null
                : ((replyResult?.handoff ?? null) as {
                    reason: (typeof HANDOFF_REASONS)[number];
                    note: string;
                  } | null),
            }
          : null;
      // The latest draft prepared on something settled, a task done or an approval decided, and still waiting: a newer
      // one sets the older aside. A draft a person asked for is theirs, in their own reply box, and is not this.
      const followUp = works
        ? await root()
            .query.selectFrom('supportAgentSuggestions')
            .leftJoin(
              'supportAgentRuns',
              'supportAgentRuns.id',
              'supportAgentSuggestions.runId',
            )
            .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
            .select([
              'supportAgentSuggestions.runId as runId',
              'supportAgentRuns.trigger as trigger',
              'supportAgentRuns.authorizedById as authorizedById',
              'user.name as authorizedByName',
            ])
            .where('supportAgentSuggestions.ticketId', '=', ticketId)
            .where('action', '=', 'draftReply')
            .where('supportAgentRuns.trigger', 'in', [
              ...PREPARED_DRAFT_TRIGGERS,
            ])
            .where('supportAgentSuggestions.status', '=', 'pending')
            .orderBy('supportAgentSuggestions.id', 'desc')
            .executeTakeFirst()
        : undefined;
      const groups = await groupsOf(c, ticket);
      const maybeSame = await maybeSameOf(c, ticket);
      // The look for the same problem: whether one is on its way, and what the last one found.
      const looks = await root()
        .query.selectFrom('supportAgentRuns')
        .select(['id', 'status', 'result', 'finishedAt'])
        .where('ticketId', '=', ticketId)
        .where('capability', '=', 'grouping')
        .orderBy('id', 'desc')
        .limit(5)
        .execute();
      const looked = looks.find((run) => run.status === 'succeeded');
      const lookedFound = agentRunResult(looked?.result)?.tickets;
      const source = (runId: string) => {
        const known = [summary, nextStep, ...groups].find(
          (one) => one.runId === runId,
        );
        if (known)
          return {
            runId,
            trigger: known.trigger,
            authorizedBy: known.authorizedBy,
          };
        const run = [reply, followUp].find(
          (one) => one && (one.id === runId || one.runId === runId),
        );
        return {
          runId,
          trigger: str(run?.trigger) || null,
          authorizedBy: run?.authorizedById
            ? { id: str(run.authorizedById), name: str(run.authorizedByName) }
            : null,
        };
      };
      return c.json({
        data: {
          enabled: works,
          draft: works && values.draft === 'on',
          assistant: works && values.assistant === 'on',
          investigation: {
            ...investigation,
            on: works && values.investigation === 'on' && Boolean(values.model),
          },
          summary: {
            ...summary,
            ...(summary.runId ? source(summary.runId) : { authorizedBy: null }),
          },
          nextStep: {
            ...nextStep,
            ...(nextStep.runId
              ? source(nextStep.runId)
              : { authorizedBy: null }),
          },
          triagePending: triage.length > 0,
          followUp:
            followUp && ticket.status !== 'done'
              ? source(str(followUp.runId))
              : null,
          customerReply:
            ticket.status === 'done' || !shownReply
              ? null
              : { ...shownReply, ...source(shownReply.runId) },
          // A finished ticket keeps them: how the others were solved is as much use after as before.
          groups: groups.map((group) => ({ ...group, ...source(group.runId) })),
          maybeSame,
          similar: {
            on: works && values.grouping !== 'off',
            pending: looks.some(
              (run) => run.status === 'queued' || run.status === 'running',
            ),
            waiting:
              looks.some((run) => run.status === 'queued') &&
              !looks.some((run) => run.status === 'running'),
            at: toDate(looked?.finishedAt)?.toISOString() ?? null,
            runId: looked ? str(looked.id) : null,
            found: typeof lookedFound === 'number' ? lookedFound : null,
          },
        },
      });
    },
  );

  routes.get(
    '/tickets/:ticketId/translations',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'What the customer wrote on a ticket, translated',
      operationId: 'listTicketTranslations',
      description:
        'What colleagues had translated of the ticket’s description (`sourceKey` `ticket`; older ones carry its title too), its title (`title`) and its customer messages, one item for each language a piece was translated into (`targetLanguage`; the team’s working language unless they chose another), kept for everyone, with the language the customer wrote it in, for the staff timeline. Nothing is translated until asked for (`POST …/translations/:sourceKey`). Only pieces in another language than the team’s carry a translation; one on its way is `pending`. Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': listResponse(
          z.object({
            sourceKey: z.string(),
            runId: z.string().nullable(),
            trigger: z.string().nullable(),
            authorizedBy: z
              .object({ id: z.string(), name: z.string() })
              .nullable(),
            state: z.enum(['pending', 'ready', 'failed']),
            targetLanguage: z.string().meta({
              description:
                'The language it is translated into: the team’s working language unless the colleague who asked chose another.',
            }),
            language: z.string().nullable(),
            title: z.string().nullable(),
            text: z.string().nullable(),
          }),
          z.object({
            enabled: z.boolean().meta({
              description: 'Whether translating is on.',
            }),
            teamLanguage: z.string(),
            customerLanguage: z.string().nullable().meta({
              description:
                'The language the reply box starts in: the one found in what the customer wrote, or asked for by them; before anything was translated, told from their latest message by its script and words, with no model. A language a person chose for the ticket (`PUT …/customerLanguage`) is not it: the box starts from the customer each time, and a colleague chooses another for one reply there.',
            }),
            customerLanguageSource: z
              .enum(['detected', 'requested'])
              .nullable()
              .meta({
                description:
                  'Whether that language was found in what the customer wrote or asked for by them.',
              }),
          }),
        ),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const ticket = await viewable(c, ticketId);
      const { values } = await readSetting(root(), 'agent');
      const works = await agentWorking(root(), values);
      const team = values.workingLanguage;
      const [rows, runs] = await Promise.all([
        // Every language a piece was translated into; the latest of each is the one shown.
        root()
          .query.selectFrom('supportTranslations')
          .selectAll()
          .where('ticketId', '=', ticketId)
          .orderBy('id')
          .execute(),
        root()
          .query.selectFrom('supportAgentRuns')
          .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
          .select([
            'supportAgentRuns.id as id',
            'sourceEntryId',
            'targetLanguage',
            'status',
            'trigger',
            'authorizedById',
            'user.name as authorizedByName',
          ])
          .where('ticketId', '=', ticketId)
          .where('capability', '=', 'translate')
          .orderBy('supportAgentRuns.id')
          .execute(),
      ]);
      // Each piece in each language it was translated into, kept for everyone, so a colleague who chooses a language
      // already asked for reads it rather than asking the model again. The latest run of each piece and language says
      // whether one is on its way or the last one failed.
      const keyOf = (sourceKey: string, target: string) =>
        `${sourceKey}\u0000${target}`;
      const latest = new Map<
        string,
        { sourceKey: string; target: string; status: string }
      >();
      for (const run of runs) {
        const sourceKey = str(run.sourceEntryId) || 'ticket';
        const target = str(run.targetLanguage) || team;
        latest.set(keyOf(sourceKey, target), {
          sourceKey,
          target,
          status: str(run.status),
        });
      }
      const items = new Map<
        string,
        {
          sourceKey: string;
          state: 'pending' | 'ready' | 'failed';
          targetLanguage: string;
          language: string | null;
          title: string | null;
          text: string | null;
        }
      >();
      const shown = new Map<string, (typeof rows)[number]>();
      for (const row of rows) {
        const key = keyOf(str(row.sourceKey), str(row.targetLanguage));
        shown.set(key, row);
        items.set(key, {
          sourceKey: str(row.sourceKey),
          state: 'ready',
          targetLanguage: str(row.targetLanguage),
          language: str(row.language) || null,
          title: str(row.title) || null,
          text: str(row.text) || null,
        });
      }
      for (const [key, { sourceKey, target, status }] of latest) {
        const state =
          status === 'queued' || status === 'running'
            ? 'pending'
            : status === 'failed' && !items.has(key)
              ? 'failed'
              : null;
        if (state)
          items.set(key, {
            ...(items.get(key) ?? {
              sourceKey,
              targetLanguage: target,
              language: null,
              title: null,
              text: null,
            }),
            state,
          });
      }
      const source = str(ticket.customerLanguageSource);
      // What the customer's messages say, not what a person chose for the ticket: the reply box starts from the customer.
      let found =
        source === 'person'
          ? await foundCustomerLanguage(root(), ticketId)
          : {
              customerLanguage: str(ticket.customerLanguage) || null,
              customerLanguageSource:
                source === 'detected' || source === 'requested' ? source : null,
            };
      // Nothing translated yet, as nothing is until a colleague asks: told with no model from the customer's latest
      // message, or the description when that is too short to tell, so the reply box still knows to offer translating.
      if (!found.customerLanguage) {
        const latest = await root()
          .query.selectFrom('ticketEntries')
          .select('content')
          .where('ticketId', '=', ticketId)
          .where('type', '=', 'customerMessage')
          .where('deletedAt', 'is', null)
          .orderBy('at', 'desc')
          .limit(1)
          .executeTakeFirst();
        const guessed =
          wordsLanguage(str(latest?.content)) ??
          wordsLanguage(str(ticket.description));
        if (guessed)
          found = {
            customerLanguage: guessed,
            customerLanguageSource: 'detected',
          };
      }
      return c.json({
        data: [...items.entries()].map(([key, item]) => {
          const saved = shown.get(key);
          const run = saved?.runId
            ? runs.find((run) => run.id === saved.runId)
            : [...runs]
                .reverse()
                .find(
                  (run) =>
                    (str(run.sourceEntryId) || 'ticket') === item.sourceKey &&
                    (str(run.targetLanguage) || team) === item.targetLanguage,
                );
          return {
            ...item,
            runId: str(run?.id) || null,
            trigger: str(run?.trigger) || null,
            authorizedBy: run?.authorizedById
              ? { id: str(run.authorizedById), name: str(run.authorizedByName) }
              : null,
          };
        }),
        meta: {
          enabled: works && values.translate === 'on',
          teamLanguage: team,
          ...found,
        },
      });
    },
  );

  routes.get(
    '/tickets/:ticketId/agentTriages',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'What triage proposed on a ticket',
      operationId: 'listTicketAgentTriages',
      description:
        'Every finished triage on the ticket, oldest first, with what became of each proposal, for the staff timeline. Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': listResponse(
          Triage,
          z.object({
            pending: z.boolean().meta({
              description: 'Whether a triage is queued or running on it now.',
            }),
          }),
        ),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      await viewable(c, ticketId);
      const runs = await root()
        .query.selectFrom('supportAgentRuns')
        .select([
          'id',
          'status',
          'result',
          'finishedAt',
          'trigger',
          'authorizedById',
          'sourceEntryId',
        ])
        .where('ticketId', '=', ticketId)
        .where('capability', '=', 'triage')
        .where('status', 'in', ['succeeded', 'queued', 'running'])
        .orderBy('id')
        .execute();
      const pending = runs.some((run) => str(run.status) !== 'succeeded');
      const done = runs.filter((run) => str(run.status) === 'succeeded');
      const suggestions = done.length
        ? await root()
            .query.selectFrom('supportAgentSuggestions')
            .selectAll()
            .where('ticketId', '=', ticketId)
            .where(
              'runId',
              'in',
              done.map((run) => str(run.id)),
            )
            .where('action', 'in', ['addTag', 'setPriority'])
            .orderBy('id')
            .execute()
        : [];
      const [tagRows, people] = await Promise.all([
        byIds(
          root(),
          'tags',
          ['id', 'name', 'color'],
          suggestions
            .filter((row) => row.action === 'addTag')
            .map((row) => row.value),
        ),
        userNames(
          root(),
          [
            ...suggestions.map((row) => str(row.decidedById)),
            ...done.map((run) => str(run.authorizedById)),
          ].filter(Boolean),
        ),
      ]);
      return c.json({
        meta: { pending },
        data: done.map((run) => {
          const result = agentRunResult(run.result);
          const priority = result?.priority;
          return {
            runId: str(run.id),
            at: toDate(run.finishedAt)!.toISOString(),
            trigger: str(run.trigger) || null,
            sourceEntryId: str(run.sourceEntryId) || null,
            authorizedBy: people.get(str(run.authorizedById)) ?? null,
            applied: result?.applied === true,
            priority: (PRIORITIES as readonly unknown[]).includes(priority)
              ? (priority as (typeof PRIORITIES)[number])
              : null,
            reason: str(result?.reason),
            suggestions: suggestions
              .filter((row) => str(row.runId) === str(run.id))
              .flatMap((row) => {
                const tag = tagRows.get(str(row.value));
                // A tag deleted since has nothing left to name.
                if (row.action === 'addTag' && !tag) return [];
                const decidedAt = toDate(row.decidedAt);
                return [
                  {
                    id: str(row.id),
                    action: row.action as 'addTag' | 'setPriority',
                    value: str(row.value),
                    tag: tag
                      ? {
                          id: str(tag.id),
                          name: str(tag.name),
                          color: str(tag.color),
                        }
                      : null,
                    status: row.status as SuggestionStatus,
                    decidedBy: people.get(str(row.decidedById)) ?? null,
                    decidedAt: decidedAt ? decidedAt.toISOString() : null,
                  },
                ];
              }),
          };
        }),
      });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentNextStep',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      tags,
      summary: 'Ask where a ticket stands and what to do next',
      operationId: 'requestTicketAgentNextStep',
      description:
        'Queues one run that writes the ticket’s summary and its next step together, unless the ticket has both up to date or a run on its way; with `again`, also over up-to-date ones, on the word of whoever asks, as when a person finds them wanting; without it, the run is recorded as started by the timeline changing (`timelineChanged`), since every page that has the ticket open asks at once. A finished ticket gets its summary alone, and none when it is too short to need one. Requires `support.tickets` `view` on this ticket. Answers whether one was queued; read both from `agentInsights`.',
      responses: {
        '200': dataResponse(z.object({ queued: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('query', SummaryAgain),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { again } = c.req.valid('query');
      const ticket = await viewable(c, ticketId);
      const setting = await readSetting(root(), 'agent');
      const on =
        (await agentWorking(root(), setting.values)) &&
        setting.values.nextStep === 'on';
      const version = await service().skillVersion('ticket-brief');
      const [step, summary] = await Promise.all([
        nextStepOf(root(), ticket, on, version),
        summaryOf(root(), ticket, on, version),
      ]);
      // An unfinished ticket is asked for by its next step, which brings the summary with it. A finished one has no
      // next step: it is asked for by its summary alone.
      const wanted = ticket.status === 'done' ? summary.state : step.state;
      const asked =
        (wanted === 'needed' ||
          wanted === 'failed' ||
          (again === 'true' && wanted === 'ready')) &&
        step.state !== 'pending' &&
        summary.state !== 'pending';
      if (!asked) return c.json({ data: { queued: false } });
      const now = new Date();
      // Written again by hand, on the asker's word; otherwise because the timeline changed, on no one's: every open
      // page asks the moment it reads the change, and whichever asks first queues the one run all of them then show.
      const person = again === 'true';
      const id = sortableId();
      await root()
        .query.insertInto('supportAgentRuns')
        .values({
          id,
          capability: 'nextStep',
          ticketId,
          status: 'queued',
          trigger: person ? 'person' : 'timelineChanged',
          settingVersion: setting.version,
          authorizedById: person ? userIdOf(c) : setting.updatedById,
          attempts: 0,
          nextAttemptAt: now,
          createdAt: now,
        })
        .execute();
      // Pages asking at once may each have found none on its way: the earliest run stays, and the others are taken
      // back before anything carries them out.
      const first = await root()
        .query.selectFrom('supportAgentRuns')
        .select('id')
        .where('ticketId', '=', ticketId)
        .where('capability', '=', 'nextStep')
        .where('status', 'in', ['queued', 'running'])
        .orderBy('id')
        .executeTakeFirst();
      if (first && str(first.id) !== id) {
        await root()
          .query.deleteFrom('supportAgentRuns')
          .where('id', '=', id)
          .where('status', '=', 'queued')
          .execute();
        return c.json({ data: { queued: false } });
      }
      // Everyone with the ticket open shows it being written, whoever asked.
      service().announce(ticketId);
      service().kick();
      return c.json({ data: { queued: true } });
    },
  );

  const NextStepParams = z.object({
    ticketId: z.string(),
    suggestionId: z.string(),
    decision: z.enum(['take', 'dismiss']),
  });
  routes.post(
    '/tickets/:ticketId/agentNextStep/:suggestionId/:decision',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      tags,
      summary: 'Take or dismiss a next step',
      operationId: 'decideTicketAgentNextStep',
      description:
        'Records that whoever asks took the action (`take`, before doing it on the page) or set it aside (`dismiss`), which counts for or against the next steps. It changes nothing on the ticket. Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ decided: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', NextStepParams),
    async (c) => {
      const { ticketId, suggestionId, decision } = c.req.valid('param');
      await viewable(c, ticketId);
      const { updatedCount } = await root()
        .query.updateTable('supportAgentSuggestions')
        .set({
          status: decision === 'take' ? 'accepted' : 'rejected',
          decidedById: userIdOf(c),
          decidedAt: new Date(),
        })
        .where('id', '=', suggestionId)
        .where('ticketId', '=', ticketId)
        .where('action', '=', 'nextStep')
        .where('status', '=', 'pending')
        .execute();
      return c.json({ data: { decided: Number(updatedCount ?? 0) > 0 } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentSuggestions/:suggestionId/reject',
    authenticate,
    authorization,
    requireAction({ resource: TICKETS_RESOURCE, action: 'handle' }, [
      'tickets',
    ]),
    describeRoute({
      tags,
      summary: 'Reject what an agent suggested',
      operationId: 'rejectTicketAgentSuggestion',
      description:
        'For a grouping, rejects suggestions for the same problem on this ticket. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ rejected: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, suggestionId: Id })),
    async (c) => {
      const { ticketId, suggestionId } = c.req.valid('param');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const { updatedCount } = await root()
        .query.updateTable('supportAgentSuggestions')
        .set({
          status: 'rejected' satisfies SuggestionStatus,
          decidedById: userIdOf(c),
          decidedAt: new Date(),
        })
        .where('id', '=', suggestionId)
        .where('ticketId', '=', ticketId)
        .where('status', '=', 'pending')
        .execute();
      return c.json({ data: { rejected: updatedCount === 1 } });
    },
  );

  const draftView = async (ticketId: string, runId: string) => {
    const run = await root()
      .query.selectFrom('supportAgentRuns')
      .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
      .selectAll('supportAgentRuns')
      .select('user.name as authorizedByName')
      .where('supportAgentRuns.id', '=', runId)
      .where('ticketId', '=', ticketId)
      .where('capability', 'in', ['draft', 'reply'])
      .executeTakeFirst();
    if (!run) throw ticketNotFound(ticketId);
    const result = agentRunResult(run.result);
    const task =
      run.capability === 'draft' && typeof result?.taskId === 'string'
        ? await root()
            .query.selectFrom('tasks')
            .select('title')
            .where('id', '=', result.taskId)
            .executeTakeFirst()
        : undefined;
    const approval =
      run.capability === 'draft' && typeof result?.approvalId === 'string'
        ? await root()
            .query.selectFrom('approvals')
            .select(['number', 'status'])
            .where('id', '=', result.approvalId)
            .executeTakeFirst()
        : undefined;
    const latest = await root()
      .query.selectFrom('ticketEntries')
      .select('id')
      .where('ticketId', '=', ticketId)
      .where('type', '=', 'customerMessage')
      .orderBy('id', 'desc')
      .limit(1)
      .executeTakeFirst();
    return {
      id: str(run.id),
      trigger: str(run.trigger) || null,
      authorizedBy: run.authorizedById
        ? { id: str(run.authorizedById), name: str(run.authorizedByName) }
        : null,
      // A draft written on what was settled, rather than asked for, is a follow-up: the reply box names the task or
      // the approval it reports on.
      kind:
        run.capability === 'reply'
          ? ('reply' as const)
          : task || approval
            ? ('followUp' as const)
            : ('draft' as const),
      // The customer agent's level when it prepared this, which its draft's heading says: on trial, or held back
      // while it may send.
      level:
        run.capability === 'reply' &&
        (result?.mode === 'suggest' || result?.mode === 'auto')
          ? result.mode
          : null,
      // A run from before it recorded the reason on trial is read by the same rule, as the migration read its draft.
      held:
        run.capability !== 'reply' || !result
          ? null
          : (HELD_REASONS as readonly unknown[]).includes(result.held)
            ? (result.held as (typeof HELD_REASONS)[number])
            : result.mode === 'suggest' && !('held' in result)
              ? heldByItsWords(
                  {
                    text: str(result.text),
                    answerable: result.answerable === true,
                    citations: Array.isArray(result.citations)
                      ? result.citations
                      : [],
                    courtesy: result.courtesy === true,
                    asks: result.asks === true,
                    handoff: result.handoff ?? null,
                  },
                  false,
                )
              : null,
      taskTitle: task ? str(task.title) : null,
      approval: approval
        ? {
            number: Number(approval.number),
            status: str(approval.status) as 'approved' | 'rejected',
          }
        : null,
      status: run.status as (typeof AGENT_RUN_STATUSES)[number],
      failureCode: str(run.failureCode) || null,
      finishedAt: toDate(run.finishedAt)?.toISOString() ?? null,
      // The customer said more after it was written, so it answers the wrong thing.
      stale:
        run.status === 'succeeded' &&
        str(latest?.id) !== str(run.sourceEntryId),
      draft: result
        ? {
            text: str(result.text),
            answerable: result.answerable === true,
            courtesy: result.courtesy === true,
            asks: result.asks === true,
            gap: str(result.gap) || null,
            citations: (result.citations ?? []) as z.infer<typeof Citation>[],
            ...(result.basis &&
            typeof (result.basis as Record<string, unknown>)
              .investigationRunId === 'string'
              ? {
                  basis: {
                    investigationRunId: str(
                      (result.basis as Record<string, unknown>)
                        .investigationRunId,
                    ),
                    at:
                      str((result.basis as Record<string, unknown>).at) || null,
                  },
                }
              : {}),
            ...(Array.isArray(result.solvedBefore) && result.solvedBefore.length
              ? {
                  solvedBefore: (
                    result.solvedBefore as readonly Record<string, unknown>[]
                  ).map((one) => ({
                    id: str(one.id),
                    number: Number(one.number),
                  })),
                }
              : {}),
          }
        : null,
    };
  };
  const DraftView = z
    .object({
      id: z.string(),
      trigger: z.string().nullable(),
      authorizedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
      kind: z.enum(['draft', 'reply', 'followUp']).meta({
        description:
          'Asked for by a person, prepared when the customer wrote, or a follow-up once a task was done.',
      }),
      level: z.enum(['suggest', 'auto']).nullable().meta({
        description:
          'For a reply the customer agent prepared: its level then, on trial (`suggest`) or sending by itself (`auto`), where this one was held for a person. Null for any other draft.',
      }),
      held: z.enum(HELD_REASONS).nullable().meta({
        description:
          'For a reply the customer agent prepared: why it would not, or did not, go out by itself. On trial only its words give one (`notGrounded`, `askedBefore`); sending adds the figures falling short (`trust`) and a person having answered (`personReplied`). Null where it would have gone, and for any other draft.',
      }),
      taskTitle: z.string().nullable().meta({
        description: 'For a follow-up, the task it reports on.',
      }),
      approval: z
        .object({
          number: z.number(),
          status: z.enum(['approved', 'rejected']),
        })
        .nullable()
        .meta({
          description:
            'For a follow-up, the approval whose decision it reports.',
        }),
      status: z.enum(AGENT_RUN_STATUSES),
      failureCode: z.string().nullable(),
      finishedAt: z.iso.datetime().nullable().meta({
        description: 'When it was written; null while it is still running.',
      }),
      stale: z.boolean(),
      draft: z
        .object({
          text: z.string(),
          answerable: z.boolean(),
          courtesy: z.boolean().meta({
            description:
              'It only answers a greeting, thanks or an acknowledgement, and needs no source.',
          }),
          asks: z.boolean().meta({
            description:
              'It only asks the customer for what the team needs to answer, and needs no source.',
          }),
          gap: z.string().nullable(),
          citations: z.array(Citation),
          basis: z
            .object({
              investigationRunId: z.string(),
              at: z.string().nullable(),
            })
            .optional()
            .meta({
              description:
                'The investigation the draft was written to agree with, whenever one was given to it, also when it was already out of date. Whether it is out of date now is `agentInsights.investigation.stale`.',
            }),
          solvedBefore: z
            .array(z.object({ id: z.string(), number: z.number() }))
            .optional()
            .meta({
              description:
                'The done tickets reporting the same problem whose last replies the draft was shown, when it was shown any. A ticket the viewer may not open still opens only to who may see it.',
            }),
        })
        .nullable(),
    })
    .meta({ ref: 'SupportTicketAgentDraft' });
  const handleTickets = requireAction(
    { resource: TICKETS_RESOURCE, action: 'handle' },
    ['tickets'],
  );

  routes.put(
    '/tickets/:ticketId/customerLanguage',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Choose the language to answer a ticket’s customer in',
      operationId: 'setTicketCustomerLanguage',
      description:
        'A person’s choice stands over what is found in what the customer writes, until it is cleared with `null`, when the language is found again. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(
          z.object({
            customerLanguage: z.string().nullable(),
            customerLanguageSource: z
              .enum(['detected', 'requested', 'person'])
              .nullable(),
          }),
        ),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator(
      'json',
      z.strictObject({
        language: z
          .string()
          .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u)
          .max(16)
          .nullable(),
      }),
    ),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { language } = c.req.valid('json');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const values = language
        ? {
            customerLanguage: language,
            customerLanguageSource: 'person' as const,
          }
        : await foundCustomerLanguage(root(), ticketId);
      await root()
        .query.updateTable('tickets')
        .set(values)
        .where('id', '=', ticketId)
        .execute();
      return c.json({ data: values });
    },
  );

  routes.post(
    '/tickets/:ticketId/replyTranslation',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Translate a reply into the customer’s language',
      operationId: 'translateTicketReply',
      description:
        'Translates what the caller wrote into `language` while they wait, for them to check before they send it; nothing is sent. Recorded as an agent run on their word. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ runId: z.string(), text: z.string() })),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The agents or translating are off (`AGENT_OFF`), or no model is chosen (`AGENT_MODEL_REQUIRED`).',
        ),
        '404': NotFound,
        '503': apiErrorResponse(
          503,
          'The model did not translate it (`TRANSLATION_FAILED`); asking again may do.',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator(
      'json',
      z.strictObject({
        text: z.string().trim().min(1).max(30000),
        language: z
          .string()
          .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u)
          .max(16),
      }),
    ),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { text, language } = c.req.valid('json');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      try {
        return c.json({
          data: await service().translateReply({
            ticketId,
            authorizedById: userIdOf(c),
            text,
            target: language,
          }),
        });
      } catch (error) {
        if (!(error instanceof ReplyTranslationFailed)) throw error;
        if (error.code === 'agentDisabled' || error.code === 'config')
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason:
              error.code === 'config' ? 'AGENT_MODEL_REQUIRED' : 'AGENT_OFF',
            domain: SUPPORT_DOMAIN,
            message: 'Translating is not available.',
          });
        throw new ApiError({
          status: 'UNAVAILABLE',
          reason: 'TRANSLATION_FAILED',
          domain: SUPPORT_DOMAIN,
          message: 'The reply could not be translated.',
        });
      }
    },
  );

  routes.get(
    '/tickets/:ticketId/textTranslations',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Which of what the agents wrote is kept translated',
      operationId: 'listTicketTextTranslations',
      description:
        'The languages what the agents wrote on the ticket is kept translated into, by the SHA-256 of the words (hex), so the page can mark them in the translate menu; the translations themselves are read with `POST …/textTranslations`, which reads a kept one with no model call. Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': listResponse(
          z.object({ textHash: z.string(), targetLanguage: z.string() }),
        ),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      await viewable(c, ticketId);
      const rows = await root()
        .query.selectFrom('supportTextTranslations')
        .select(['textHash', 'targetLanguage'])
        .where('ticketId', '=', ticketId)
        .orderBy('id')
        .execute();
      return c.json({
        data: rows.map((row) => ({
          textHash: str(row.textHash),
          targetLanguage: str(row.targetLanguage),
        })),
      });
    },
  );

  routes.post(
    '/tickets/:ticketId/textTranslations',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Translate what the agents wrote, to read',
      operationId: 'translateTicketText',
      description:
        'Translates what the agents wrote on the ticket (a draft, a handover’s note, a reply they sent, a summary) into `language` for the caller to read, while they wait; nothing they wrote changes. Kept by the words and the language: asking again for the same reads the kept translation with no model call (`kept`), unless `again` asks for a new one. A translation is recorded as an agent run on the caller’s word. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(
          z.object({
            runId: z.string().nullable(),
            text: z.string(),
            kept: z.boolean(),
            unchanged: z.boolean().optional().meta({
              description:
                'The words came back as they were: they are already in `language`, and nothing is kept.',
            }),
          }),
        ),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The agents or translating are off (`AGENT_OFF`), or no model is chosen (`AGENT_MODEL_REQUIRED`).',
        ),
        '404': NotFound,
        '503': apiErrorResponse(
          503,
          'The model did not translate it (`TRANSLATION_FAILED`); asking again may do.',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator(
      'json',
      z.strictObject({
        text: z.string().trim().min(1).max(30000),
        language: z
          .string()
          .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u)
          .max(16),
        again: z.boolean().optional(),
      }),
    ),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { text, language, again } = c.req.valid('json');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      try {
        return c.json({
          data: await service().translateText({
            ticketId,
            authorizedById: userIdOf(c),
            text,
            target: language,
            again,
          }),
        });
      } catch (error) {
        if (!(error instanceof ReplyTranslationFailed)) throw error;
        if (error.code === 'agentDisabled' || error.code === 'config')
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason:
              error.code === 'config' ? 'AGENT_MODEL_REQUIRED' : 'AGENT_OFF',
            domain: SUPPORT_DOMAIN,
            message: 'Translating is not available.',
          });
        throw new ApiError({
          status: 'UNAVAILABLE',
          reason: 'TRANSLATION_FAILED',
          domain: SUPPORT_DOMAIN,
          message: 'It could not be translated.',
        });
      }
    },
  );

  routes.post(
    '/tickets/:ticketId/translations/:sourceKey',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Translate what the customer wrote',
      operationId: 'translateTicketMessage',
      description:
        'Queues the translation of the ticket’s description (`sourceKey` `ticket`), its title (`title`) or of one customer message (its entry id) into `language`, the team’s working language when it is left out: nothing is translated until a colleague asks. Asking again, as when it failed or reads poorly, translates it once more, the earlier translation standing while it is on its way. Nothing is queued twice. Recorded as an agent run. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(
          z.object({
            sourceKey: z.string(),
            state: z.literal('pending'),
          }),
        ),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The agents or translating are off (`AGENT_OFF`).',
        ),
        '404': apiErrorResponse(
          404,
          'The ticket does not exist (`TICKET_NOT_FOUND`), or the message is not one of its customer’s (`MESSAGE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator(
      'param',
      TicketParams.extend({
        sourceKey: z.union([z.literal('ticket'), z.literal('title'), Id]),
      }),
    ),
    // In the query, so asking with no body at all, as for the team's language, stays as it was.
    apiValidator(
      'query',
      z.object({
        language: z
          .string()
          .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u)
          .optional()
          .meta({
            description:
              'A BCP 47 tag to translate into; the team’s working language when left out.',
          }),
      }),
    ),
    async (c) => {
      const { ticketId, sourceKey } = c.req.valid('param');
      const { language } = c.req.valid('query');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      // The title is named on its run as the source entry, as no entry is it.
      const entryId = sourceKey === 'ticket' ? null : sourceKey;
      if (entryId && entryId !== 'title') {
        const entry = await root()
          .query.selectFrom('ticketEntries')
          .select('type')
          .where('id', '=', entryId)
          .where('ticketId', '=', ticketId)
          .executeTakeFirst();
        if (entry?.type !== 'customerMessage')
          throw new ApiError({
            status: 'NOT_FOUND',
            reason: 'MESSAGE_NOT_FOUND',
            domain: SUPPORT_DOMAIN,
            message: 'The customer message does not exist on this ticket.',
          });
      }
      const queued = await database.transaction((tx) =>
        queueTranslation(
          tx,
          ticketId,
          entryId,
          new Date(),
          userIdOf(c),
          language ?? null,
        ),
      );
      if (!queued)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'AGENT_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'Translating is off.',
        });
      service().kick();
      return c.json({ data: { sourceKey, state: 'pending' as const } });
    },
  );

  routes.post(
    '/supportAcknowledgements/translate',
    authenticate,
    authorization,
    describeRoute({
      tags,
      summary: 'Translate an acknowledgement into the other languages',
      operationId: 'translateSupportAcknowledgement',
      description: `A new ticket's acknowledgement as a person changed it in \`language\`, translated into each of the other languages it is kept in, for them to check before they save it; nothing is saved. A language the model did not translate is listed in \`failed\`. Requires \`${MAILBOX_SETTINGS}\` \`update\` for a mailbox's (\`kind\` \`mail\`), \`${WEB_FORM_SETTINGS}\` \`update\` for the web form's, and the channel's settings \`update\` (\`support.<channel>\`) for a group channel's automatic replies (\`kind\` \`channel\`, with \`channel\`).`,
      responses: {
        '200': dataResponse(
          z.object({
            texts: AckTexts,
            failed: z.array(z.enum(ACK_LANGUAGES)),
          }),
        ),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The agents are off (`AGENT_OFF`), or no model is chosen (`AGENT_MODEL_REQUIRED`).',
        ),
      },
    }),
    apiValidator(
      'json',
      z.strictObject({
        kind: z.enum(['mail', 'webForm', 'channel']),
        // Whose automatic replies, for `channel`.
        channel: z
          .enum(['feishu', 'slack', 'discord', 'teams', 'whatsapp', 'wechat'])
          .optional(),
        language: z.enum(ACK_LANGUAGES),
        text: z.string().trim().min(1).max(10000),
      }),
    ),
    async (c) => {
      const { kind, channel, language, text } = c.req.valid('json');
      if (kind === 'channel' && !channel)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'CHANNEL_REQUIRED',
          domain: SUPPORT_DOMAIN,
          message: 'Name the channel whose automatic reply this is.',
          fieldViolations: [
            {
              field: 'channel',
              reason: 'CHANNEL_REQUIRED',
              description: 'Required with kind channel.',
            },
          ],
        });
      await c.get('authz').require({
        resource: {
          type: 'settings',
          id:
            kind === 'mail'
              ? MAILBOX_SETTINGS
              : kind === 'webForm'
                ? WEB_FORM_SETTINGS
                : `support.${channel}`,
        },
        action: 'update',
      });
      try {
        const result = await service().translateAcknowledgementText({
          text,
          targets: ACK_LANGUAGES.filter((other) => other !== language),
        });
        return c.json({ data: result });
      } catch (error) {
        if (!(error instanceof ReplyTranslationFailed)) throw error;
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason:
            error.code === 'config' ? 'AGENT_MODEL_REQUIRED' : 'AGENT_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'Translating is not available.',
        });
      }
    },
  );

  routes.post(
    '/tickets/:ticketId/agentDrafts',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Ask an agent to draft a reply',
      operationId: 'createTicketAgentDraft',
      description:
        'Queues a draft on the word of whoever asks, reading the knowledge base as them. Requires `support.tickets` `handle` on this ticket. Nothing is sent: read it from `GET …/agentDrafts/{runId}`.',
      responses: {
        '200': dataResponse(DraftView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The agents are off (`AGENT_OFF`), or drafting a reply is (`AGENT_DRAFT_OFF`).',
        ),
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const setting = await readSetting(root(), 'agent');
      if (!setting.values.enabled)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'AGENT_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'The agents are off.',
        });
      if (setting.values.draft === 'off')
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'AGENT_DRAFT_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'Drafting a reply is turned off.',
        });
      const now = new Date();
      const id = sortableId();
      await root()
        .query.insertInto('supportAgentRuns')
        .values({
          id,
          capability: 'draft',
          ticketId,
          status: 'queued',
          trigger: 'person',
          settingVersion: setting.version,
          authorizedById: userIdOf(c),
          attempts: 0,
          nextAttemptAt: now,
          createdAt: now,
        })
        .execute();
      service().kick();
      return c.json({ data: await draftView(ticketId, id) });
    },
  );

  routes.get(
    '/tickets/:ticketId/agentDrafts/:runId',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Read a drafted reply',
      operationId: 'getTicketAgentDraft',
      description: 'Requires `support.tickets` `view` on this ticket.',
      responses: {
        '200': dataResponse(DraftView),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, runId: Id })),
    async (c) => {
      const { ticketId, runId } = c.req.valid('param');
      await viewable(c, ticketId);
      return c.json({ data: await draftView(ticketId, runId) });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentDrafts/:runId/reject',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Set a drafted reply aside',
      operationId: 'rejectTicketAgentDraft',
      description: 'Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ rejected: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, runId: Id })),
    async (c) => {
      const { ticketId, runId } = c.req.valid('param');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const { updatedCount } = await root()
        .query.updateTable('supportAgentSuggestions')
        .set({
          status: 'rejected' satisfies SuggestionStatus,
          decidedById: userIdOf(c),
          decidedAt: new Date(),
        })
        .where('runId', '=', runId)
        .where('ticketId', '=', ticketId)
        .where('action', 'in', [...REPLY_ACTIONS])
        .where('status', '=', 'pending')
        .execute();
      return c.json({ data: { rejected: updatedCount === 1 } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentReplies/:runId/flag',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Mark a reply the agent sent as wrong',
      operationId: 'flagTicketAgentReply',
      description:
        'Requires `support.tickets` `handle` on this ticket. The reply stays with the customer; it counts against the customer agent’s figures, which decide whether it keeps sending.',
      responses: {
        '200': dataResponse(z.object({ flagged: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, runId: Id })),
    async (c) => {
      const { ticketId, runId } = c.req.valid('param');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const { updatedCount } = await root()
        .query.updateTable('supportAgentSuggestions')
        .set({
          status: 'rejected' satisfies SuggestionStatus,
          decidedById: userIdOf(c),
          decidedAt: new Date(),
        })
        .where('runId', '=', runId)
        .where('ticketId', '=', ticketId)
        .where('action', '=', 'customerReply')
        .where('status', '=', 'sent' satisfies SuggestionStatus)
        .execute();
      return c.json({ data: { flagged: updatedCount === 1 } });
    },
  );

  routes.delete(
    '/tickets/:ticketId/agentReplies/:runId/flag',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Take back marking a reply the agent sent as wrong',
      operationId: 'unflagTicketAgentReply',
      description:
        'Requires `support.tickets` `handle` on this ticket. A reply a person marked wrong stands again, and no longer counts against the customer agent’s figures; one followed by the customer asking for a person is not changed, since nobody marked it. Answers whether it was marked and now is not.',
      responses: {
        '200': dataResponse(z.object({ unflagged: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, runId: Id })),
    async (c) => {
      const { ticketId, runId } = c.req.valid('param');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const { updatedCount } = await root()
        .query.updateTable('supportAgentSuggestions')
        .set({
          status: 'sent' satisfies SuggestionStatus,
          decidedById: null,
          decidedAt: null,
        })
        .where('runId', '=', runId)
        .where('ticketId', '=', ticketId)
        .where('action', '=', 'customerReply')
        .where('status', '=', 'rejected' satisfies SuggestionStatus)
        .where('decidedById', 'is not', null)
        .execute();
      return c.json({ data: { unflagged: updatedCount === 1 } });
    },
  );

  routes.get(
    '/supportAgentTrust',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Whether the customer agent may send',
      operationId: 'getSupportAgentTrust',
      description: `The latest decided customer replies against the bar in the \`agent\` settings: drafts sent unchanged count for it, drafts changed or set aside, sent replies marked wrong and replies followed by a handover count against it. Requires \`${AGENT_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(
          z
            .object({
              sample: z.number().int(),
              unchangedPercent: z.number().int(),
              decided: z.number().int(),
              unchanged: z.number().int(),
              met: z.boolean(),
            })
            .meta({ ref: 'SupportAgentTrust' }),
        ),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const { values } = await readSetting(root(), 'agent');
      return c.json({
        data: await customerTrustOf(root(), values.customerTrust),
      });
    },
  );

  routes.get(
    '/supportAgentSkills',
    authenticate,
    authorization,
    readAgents,
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Where the agents’ skills are in the skill library',
      operationId: 'listSupportAgentSkills',
      description:
        'The skills this application put in the skill library, each by the name the agents follow it under with the library’s id it was given and the name the library shows it under, so the Agent settings can link what an agent does to the method it follows and name it as the library does. A skill deleted from the library since is not listed. Requires `support.agent` `read`.',
      responses: {
        '200': dataResponse(
          z
            .array(
              z.object({
                slug: z.string(),
                skillId: z.string(),
                name: z.string().meta({
                  description: 'The name the skill library shows it under.',
                }),
              }),
            )
            .meta({ ref: 'SupportAgentSkills' }),
        ),
        ...apiErrorResponses,
      },
    }),
    async (c) => c.json({ data: await service().skillPlaces() }),
  );

  routes.post(
    '/tickets/:ticketId/agentGroups/:suggestionId/exclude',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary:
        'Say another ticket of a grouping does not report the same problem',
      operationId: 'excludeTicketAgentGroupMember',
      description:
        'Takes `otherTicketId` out of the grouping this ticket stands in (`suggestionId` is this ticket’s place in it): it was found to report the same problem and a person says it does not. That ticket is not put back in this grouping, and stays open to any other. It counts as the suggestion turned down, in the figures of how often what the agents found held. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ excluded: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
        '409': apiErrorResponse(
          409,
          'This ticket, or the other, is no longer in the grouping (`SUGGESTION_DECIDED`).',
        ),
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, suggestionId: Id })),
    apiValidator('json', z.strictObject({ otherTicketId: Id })),
    async (c) => {
      const { ticketId, suggestionId } = c.req.valid('param');
      const { otherTicketId } = c.req.valid('json');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const me = userIdOf(c);
      const excluded = await database.transaction(async (tx) => {
        const place = await tx.query
          .selectFrom('supportAgentSuggestions')
          .select(['status', 'value'])
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'linkTask')
          .executeTakeFirst();
        if (!place) throw ticketNotFound(ticketId);
        const result =
          (IN_GROUP as readonly string[]).includes(str(place.status)) &&
          otherTicketId !== ticketId
            ? await tx.query
                .updateTable('supportAgentSuggestions')
                .set({
                  status: 'rejected' satisfies SuggestionStatus,
                  decidedById: me,
                  decidedAt: new Date(),
                })
                .where('action', '=', 'linkTask')
                .where('value', '=', str(place.value))
                .where('ticketId', '=', otherTicketId)
                .where('status', 'in', [...IN_GROUP])
                .execute()
            : { updatedCount: 0 };
        if (result.updatedCount !== 1)
          throw new ApiError({
            status: 'ABORTED',
            reason: 'SUGGESTION_DECIDED',
            domain: SUPPORT_DOMAIN,
            message: 'That ticket is no longer in the grouping.',
          });
        // One ticket fewer: what the others share is written again.
        await queueGroupBrief(tx, str(place.value), new Date(), me);
        return true;
      });
      return c.json({ data: { excluded } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentGroups/:suggestionId/leave',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Say this ticket does not report the problem of its grouping',
      operationId: 'leaveTicketAgentGroup',
      description:
        'Takes this ticket out of the grouping it stands in (`suggestionId` is its place in it), leaving the other tickets together: for the ticket that is the odd one of several, where taking the others out one by one would part tickets that do report one problem. The ticket is not put back in this grouping, and stays open to any other. It counts as one judgement turned down. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ left: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
        '409': apiErrorResponse(
          409,
          'This ticket is no longer in the grouping (`SUGGESTION_DECIDED`).',
        ),
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, suggestionId: Id })),
    async (c) => {
      const { ticketId, suggestionId } = c.req.valid('param');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const me = userIdOf(c);
      await database.transaction(async (tx) => {
        const result = await tx.query
          .updateTable('supportAgentSuggestions')
          .set({
            status: 'rejected' satisfies SuggestionStatus,
            decidedById: me,
            decidedAt: new Date(),
          })
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'linkTask')
          .where('status', 'in', [...IN_GROUP])
          .execute();
        if (result.updatedCount === 1) {
          // The others stay together, one ticket fewer: what they share is written again.
          const left = await tx.query
            .selectFrom('supportAgentSuggestions')
            .select('value')
            .where('id', '=', suggestionId)
            .executeTakeFirst();
          if (left) await queueGroupBrief(tx, str(left.value), new Date(), me);
          return;
        }
        const place = await tx.query
          .selectFrom('supportAgentSuggestions')
          .select('id')
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'linkTask')
          .executeTakeFirst();
        if (!place) throw ticketNotFound(ticketId);
        throw new ApiError({
          status: 'ABORTED',
          reason: 'SUGGESTION_DECIDED',
          domain: SUPPORT_DOMAIN,
          message: 'This ticket is no longer in the grouping.',
        });
      });
      return c.json({ data: { left: true } });
    },
  );

  const maybeSameDecided = () =>
    new ApiError({
      status: 'ABORTED',
      reason: 'SUGGESTION_DECIDED',
      domain: SUPPORT_DOMAIN,
      message: 'That ticket is no longer in doubt.',
    });

  routes.post(
    '/tickets/:ticketId/agentMaybeSame/:suggestionId/confirm',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Say a ticket the look doubted reports the same problem',
      operationId: 'confirmTicketAgentMaybeSame',
      description:
        'A look was not sure the ticket `suggestionId` names reports the same problem as this one, and a person says it does: the two are put together, in the group either stands in already or a new one, for everyone who may see them. A ticket of the two that a person took out of the other’s group is put back by it: the later word stands. It is a person’s word, so a later look that doubts it again does not take either out, and it counts as the doubt answered yes in the figures. Requires `support.tickets` `handle` on this ticket and `view` on the other.',
      responses: {
        '200': dataResponse(z.object({ confirmed: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
        '409': apiErrorResponse(
          409,
          'Already answered, or overtaken by a later look (`SUGGESTION_DECIDED`); or the two stand in groups that cannot be made one, because a person took another ticket of one out of the other (`GROUP_REFUSED`).',
        ),
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, suggestionId: Id })),
    async (c) => {
      const { ticketId, suggestionId } = c.req.valid('param');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const me = userIdOf(c);
      const policy = await ticketPolicy(c.get('authz'), 'view');
      if (!policy) throw ticketNotFound(ticketId);
      await database.transaction(async (tx) => {
        const doubt = await tx.query
          .selectFrom('supportAgentSuggestions')
          .select(['runId', 'value', 'reason', 'status'])
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'maybeSame')
          .executeTakeFirst();
        if (!doubt) throw ticketNotFound(ticketId);
        if (doubt.status !== 'pending') throw maybeSameDecided();
        const otherId = str(doubt.value);
        // Only a ticket this person may open: its existence is not learnt, or acted on, from here.
        const [other] = (await tx
          .repository('tickets')
          .withPolicy(policy)
          .findMany({
            filter: (f) => f.string('id').eq(otherId),
          })) as readonly Record<string, unknown>[];
        if (!other || other.mergedIntoId) throw ticketNotFound(ticketId);
        const run = await tx.query
          .selectFrom('supportAgentRuns')
          .select('result')
          .where('id', '=', str(doubt.runId))
          .executeTakeFirst();
        const theme = str(
          (
            agentRunResult(run?.result)?.unsure as
              { theme?: unknown } | undefined
          )?.theme,
        );
        const now = new Date();
        // Answered first: writing the group drops what is still unanswered between its tickets, and this answer is
        // to be kept. A refusal below undoes it with the rest of the transaction.
        await tx.query
          .updateTable('supportAgentSuggestions')
          .set({
            status: 'accepted' satisfies SuggestionStatus,
            decidedById: me,
            decidedAt: now,
          })
          .where('id', '=', suggestionId)
          .execute();
        const written = await writeSimilarOutcome(
          tx,
          str(doubt.runId),
          ticketId,
          {
            // The look's name for the problem; an older run kept none, and the other ticket's title stands in.
            theme: theme || str(other.title),
            // No description of the look's: what it wrote was why it was not sure, which a person's word answers.
            // Until the two are described anew (`queueGroupBrief`), the card says who said so in its place.
            reason: '',
            ticketIds: [otherId],
            confidence: 'certain',
          },
          now,
          me,
        );
        if (!written) {
          // Nothing to write when the two stand together by now. Otherwise their two groups could not be made one: a
          // person took another ticket of one out of the other, which this word about these two does not take back.
          const places = await tx.query
            .selectFrom('supportAgentSuggestions')
            .select(['ticketId', 'value'])
            .where('action', '=', 'linkTask')
            .where('status', 'in', [...IN_GROUP])
            .where('ticketId', 'in', [ticketId, otherId])
            .execute();
          const together =
            places.length === 2 && places[0].value === places[1].value;
          if (!together)
            throw new ApiError({
              status: 'ABORTED',
              reason: 'GROUP_REFUSED',
              domain: SUPPORT_DOMAIN,
              message:
                'These tickets stand in two groups a person keeps apart: another ticket of one was taken out of the other.',
            });
        }
      });
      return c.json({ data: { confirmed: true } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentMaybeSame/:suggestionId/dismiss',
    authenticate,
    authorization,
    handleTickets,
    describeRoute({
      tags,
      summary: 'Say a ticket the look doubted does not report the same problem',
      operationId: 'dismissTicketAgentMaybeSame',
      description:
        'A look was not sure the ticket `suggestionId` names reports the same problem as this one, and a person says it does not. It is remembered: no later look, on either ticket, names the two together again, sure or not. It counts as the doubt answered no in the figures. Requires `support.tickets` `handle` on this ticket.',
      responses: {
        '200': dataResponse(z.object({ dismissed: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
        '409': apiErrorResponse(
          409,
          'Already answered, or overtaken by a later look (`SUGGESTION_DECIDED`).',
        ),
      },
    }),
    apiValidator('param', z.object({ ticketId: Id, suggestionId: Id })),
    async (c) => {
      const { ticketId, suggestionId } = c.req.valid('param');
      await viewable(c, ticketId);
      if (!(await reachesTicket(database, c.get('authz'), 'handle', ticketId)))
        throw handleDenied();
      const me = userIdOf(c);
      await database.transaction(async (tx) => {
        const result = await tx.query
          .updateTable('supportAgentSuggestions')
          .set({
            status: 'rejected' satisfies SuggestionStatus,
            decidedById: me,
            decidedAt: new Date(),
          })
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'maybeSame')
          .where('status', '=', 'pending')
          .execute();
        if (result.updatedCount === 1) return;
        const doubt = await tx.query
          .selectFrom('supportAgentSuggestions')
          .select('id')
          .where('id', '=', suggestionId)
          .where('ticketId', '=', ticketId)
          .where('action', '=', 'maybeSame')
          .executeTakeFirst();
        if (!doubt) throw ticketNotFound(ticketId);
        throw maybeSameDecided();
      });
      return c.json({ data: { dismissed: true } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentSimilar',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      tags,
      summary: 'Look for other tickets reporting the same problem',
      operationId: 'findTicketAgentSimilar',
      description:
        'Queues one look for other recent tickets, open or finished, that report the same problem as this one, on the word of whoever asks, unless one is on its way. A new ticket is looked at by itself as it comes in; this is for a ticket whose problem became clear only later. Requires `support.tickets` `view` on this ticket. Answers whether one was queued; read what it found from `agentInsights`.',
      responses: {
        '200': dataResponse(z.object({ queued: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      await viewable(c, ticketId);
      const queued = await queueSimilar(root(), ticketId, new Date(), {
        personId: userIdOf(c),
      });
      // Whoever asked is looking at the page: taken up without waiting for the schedule.
      if (queued) service().kick();
      return c.json({ data: { queued } });
    },
  );

  routes.post(
    '/tickets/:ticketId/agentInvestigation',
    authenticate,
    authorization,
    viewTickets,
    describeRoute({
      tags,
      summary: 'Investigate a ticket again',
      operationId: 'investigateTicketAgain',
      description:
        'Queues one investigation of the ticket on the word of whoever asks, read under their own grants, unless one is on its way: for a ticket whose customer said more since it was looked into, one a colleague entered, or one that came in before investigation was on. A ticket a customer sends is investigated by itself as it comes in, after its triage and its look for the same problem. It writes a new internal note and leaves the earlier one. Requires `support.tickets` `view` on this ticket. Answers whether one was queued, false too while investigation is off or no model is chosen; read what it found from `agentInsights`.',
      responses: {
        '200': dataResponse(z.object({ queued: z.boolean() })),
        ...apiErrorResponses,
        '404': NotFound,
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      await viewable(c, ticketId);
      const queued = await queueInvestigationAgain(
        root(),
        ticketId,
        new Date(),
        userIdOf(c),
      );
      // Whoever asked is looking at the page: taken up without waiting for the schedule.
      if (queued) service().kick();
      return c.json({ data: { queued } });
    },
  );

  const KnowledgeGap = z
    .object({
      id: z.string(),
      question: z.string(),
      status: z.enum(['open', 'resolved']),
      ticket: z
        .object({ id: z.string(), number: z.number(), title: z.string() })
        .nullable(),
      createdAt: z.iso.datetime(),
      advice: GapAdviceSchema.nullable(),
      advisedAt: z.iso.datetime().nullable(),
      resolvedAt: z.iso.datetime().nullable(),
      resolvedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
    })
    .meta({ ref: 'SupportKnowledgeGap' });
  // A gap as the list and its drawer show it, with the advice kept on it when someone has asked for one.
  const gapOf = (
    row: Record<string, unknown>,
    ticket: Record<string, unknown> | undefined,
    people: ReadonlyMap<string, { id: string; name: string }>,
  ) => ({
    id: str(row.id),
    question: str(row.question),
    status: str(row.status) === 'resolved' ? 'resolved' : 'open',
    ticket: ticket
      ? {
          id: str(ticket.id),
          number: Number(ticket.number),
          title: str(ticket.title),
        }
      : null,
    createdAt: toDate(row.createdAt)!.toISOString(),
    advice: parseJson<GapAdvice>(row.advice) ?? null,
    advisedAt: toDate(row.advisedAt)?.toISOString() ?? null,
    resolvedAt: toDate(row.resolvedAt)?.toISOString() ?? null,
    resolvedBy: row.resolvedById
      ? (people.get(str(row.resolvedById)) ?? null)
      : null,
  });
  const knowledgeCan =
    (level: 'read' | 'edit'): MiddlewareHandler<SupportEnv> =>
    async (c, next) => {
      await c.get('authz').require({
        resource: { type: 'kb', id: 'kb.knowledge' },
        action: `${level}.all`,
      });
      return next();
    };

  routes.get(
    '/supportKnowledgeGaps',
    authenticate,
    authorization,
    knowledgeCan('read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'List what the knowledge base could not answer',
      operationId: 'listSupportKnowledgeGaps',
      description:
        'The open ones newest first, or with `status=resolved` the resolved ones, latest resolved first, each saying who resolved it and when. `meta.counts` gives how many there are of each. Requires `kb.knowledge` `read.all`.',
      responses: {
        '200': listResponse(
          KnowledgeGap,
          z.object({
            total: z.number().int(),
            page: z.number().int(),
            pageSize: z.number().int(),
            counts: z.object({
              open: z.number().int(),
              resolved: z.number().int(),
            }),
          }),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({
        page: Page,
        pageSize: PageSize,
        countOnly: CountOnly,
        status: z.enum(['open', 'resolved']).default('open'),
      }),
    ),
    async (c) => {
      const { page, pageSize, countOnly, status } = c.req.valid('query');
      const repository = root().repository('supportKnowledgeGaps');
      const filter = { status };
      const [total, open, resolved] = await Promise.all([
        repository.count({ filter }),
        repository.count({ filter: { status: 'open' } }),
        repository.count({ filter: { status: 'resolved' } }),
      ]);
      if (countOnly === 'true')
        return c.json({
          data: [],
          meta: { total, page, pageSize, counts: { open, resolved } },
        });
      const rows = await repository.findMany({
        filter,
        sort: (s) =>
          status === 'resolved'
            ? [s.field('resolvedAt').desc(), s.field('id').desc()]
            : [s.field('createdAt').desc(), s.field('id').desc()],
        limit: pageSize,
        offset: (page - 1) * pageSize,
      });
      const [tickets, people] = await Promise.all([
        byIds(
          root(),
          'tickets',
          ['id', 'number', 'title'],
          rows.map((row) => str(row.ticketId)),
        ),
        userNames(
          root(),
          rows.map((row) => str(row.resolvedById)).filter(Boolean),
        ),
      ]);
      return c.json({
        data: rows.map((row) =>
          gapOf(row, tickets.get(str(row.ticketId)), people),
        ),
        meta: { total, page, pageSize, counts: { open, resolved } },
      });
    },
  );

  const readGap = async (gapId: string) => {
    const row = await root()
      .repository('supportKnowledgeGaps')
      .findOne({ filter: { id: gapId } });
    if (!row)
      throw new ApiError({
        status: 'NOT_FOUND',
        reason: 'KNOWLEDGE_GAP_NOT_FOUND',
        domain: SUPPORT_DOMAIN,
        message: 'There is no such knowledge gap.',
      });
    const [tickets, people] = await Promise.all([
      byIds(root(), 'tickets', ['id', 'number', 'title'], [str(row.ticketId)]),
      userNames(root(), [row.resolvedById]),
    ]);
    return gapOf(row, tickets.get(str(row.ticketId)), people);
  };

  routes.get(
    '/supportKnowledgeGaps/:gapId',
    authenticate,
    authorization,
    knowledgeCan('read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Agent administration and run records: read in the Agent pages, closed to agent credentials.',
      tags,
      summary: 'Read a knowledge gap',
      operationId: 'getSupportKnowledgeGap',
      description:
        'With the advice on filling it, when someone has asked for one. Requires `kb.knowledge` `read.all`.',
      responses: {
        '200': dataResponse(KnowledgeGap),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', z.object({ gapId: Id })),
    async (c) => c.json({ data: await readGap(c.req.valid('param').gapId) }),
  );

  routes.post(
    '/supportKnowledgeGaps/:gapId/advice',
    authenticate,
    authorization,
    knowledgeCan('edit'),
    describeRoute({
      tags,
      summary: 'Ask where a knowledge gap belongs and what to write',
      operationId: 'adviseSupportKnowledgeGap',
      description:
        'Searches the knowledge base as the caller, asks the model once to choose an article, an external page or a new article, and keeps the advice on the gap, replacing any earlier one. Text to paste is given only when the ticket establishes the answer. Requires `kb.knowledge` `edit.all`; the agents must be on with a model chosen and gap advice switched on (`FAILED_PRECONDITION`, `AGENT_OFF`, `AGENT_MODEL_REQUIRED` or `AGENT_GAP_ADVICE_OFF`). A gap already filled is `FAILED_PRECONDITION` `KNOWLEDGE_GAP_RESOLVED`.',
      responses: {
        '200': dataResponse(KnowledgeGap),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', z.object({ gapId: Id })),
    async (c) => {
      const { gapId } = c.req.valid('param');
      const gap = await readGap(gapId);
      if (gap.status !== 'open')
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'KNOWLEDGE_GAP_RESOLVED',
          domain: SUPPORT_DOMAIN,
          message: 'This knowledge gap is already filled.',
        });
      try {
        await service().adviseGap({ gapId, authorizedById: userIdOf(c) });
      } catch (error) {
        if (!(error instanceof GapAdviceFailed)) throw error;
        if (error.code === 'switchedOff')
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason: 'AGENT_GAP_ADVICE_OFF',
            domain: SUPPORT_DOMAIN,
            message: 'Knowledge gap advice is turned off.',
          });
        if (error.code === 'agentDisabled' || error.code === 'config')
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason:
              error.code === 'config' ? 'AGENT_MODEL_REQUIRED' : 'AGENT_OFF',
            domain: SUPPORT_DOMAIN,
            message: 'The agents are not available.',
          });
        throw new ApiError({
          status: 'UNAVAILABLE',
          reason: 'GAP_ADVICE_FAILED',
          domain: SUPPORT_DOMAIN,
          message: 'No advice could be had; asking again may do.',
        });
      }
      return c.json({ data: await readGap(gapId) });
    },
  );

  routes.post(
    '/supportKnowledgeGaps/:gapId/resolve',
    authenticate,
    authorization,
    knowledgeCan('edit'),
    describeRoute({
      tags,
      summary: 'Mark a knowledge gap filled',
      operationId: 'resolveSupportKnowledgeGap',
      description: 'Requires `kb.knowledge` `edit.all`.',
      responses: {
        '200': dataResponse(z.object({ resolved: z.boolean() })),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', z.object({ gapId: Id })),
    async (c) => {
      const { updatedCount } = await root()
        .query.updateTable('supportKnowledgeGaps')
        .set({
          status: 'resolved',
          resolvedById: userIdOf(c),
          resolvedAt: new Date(),
        })
        .where('id', '=', c.req.valid('param').gapId)
        .where('status', '=', 'open')
        .execute();
      return c.json({ data: { resolved: updatedCount === 1 } });
    },
  );

  routes.post(
    '/supportKnowledgeGaps/:gapId/reopen',
    authenticate,
    authorization,
    knowledgeCan('edit'),
    describeRoute({
      tags,
      summary: 'Put a resolved knowledge gap back among the open ones',
      operationId: 'reopenSupportKnowledgeGap',
      description:
        'For a gap marked filled by mistake, or whose answer turned out not to be enough. It is open again with its advice, and no longer says who resolved it. Answers whether it was resolved and now is not. Requires `kb.knowledge` `edit.all`.',
      responses: {
        '200': dataResponse(z.object({ reopened: z.boolean() })),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', z.object({ gapId: Id })),
    async (c) => {
      const { updatedCount } = await root()
        .query.updateTable('supportKnowledgeGaps')
        .set({ status: 'open', resolvedById: null, resolvedAt: null })
        .where('id', '=', c.req.valid('param').gapId)
        .where('status', '=', 'resolved')
        .execute();
      return c.json({ data: { reopened: updatedCount === 1 } });
    },
  );

  return routes;
}
