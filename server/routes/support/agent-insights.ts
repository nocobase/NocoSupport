import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import { z } from 'zod';
import { ticketGroups } from '../../providers/agent-ticket-groups.js';
import {
  INVESTIGATION_SOURCES,
  SKIP_REASONS,
} from '../../providers/support-agents/investigation.js';
import { NEXT_STEP_KINDS } from '../../providers/support-agents/next-step.js';
import { agentRunResult } from '../../providers/support-agents/service.js';
import {
  AGENT_RUN_STATUSES,
  APPROVAL_REQUESTS,
  HANDOFF_REASONS,
  PREPARED_DRAFT_TRIGGERS,
} from '../../support/agent-runs.js';
import {
  investigationOf,
  nextStepOf,
  summaryOf,
} from '../../support/ai-state.js';
import { GROUPING_CONFIDENCES } from '../../support/ai-values.js';
import { agentWorking, readSetting } from '../../support/settings.js';
import { toDate } from '../../support/ticket-rows.js';
import {
  type AgentContext,
  NotFound,
  tags,
  TicketParams,
  viewable,
  viewTickets,
} from './agent-context.js';
import { CompanyLogo } from './schemas.js';
import { readsEverything, str } from './shared.js';
import { ticketPolicy } from './ticket-access.js';
import { SubstatusRef } from './ticket-schemas.js';

/** What a row of the card of tickets reporting one problem shows of a ticket, as the page's other ticket rows do. */
const GroupRowState = {
  companyShortName: z.string().nullable().meta({
    description: 'The name the team uses for the company, shown in its place.',
  }),
  status: z.enum(['open', 'paused', 'done']),
  substatus: SubstatusRef.nullable(),
  updatedAt: z.string().meta({ description: 'When the ticket last changed.' }),
};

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

export function registerInsights({
  routes,
  root,
  authenticate,
  authorization,
  service,
}: AgentContext) {
  const { groupsOf, maybeSameOf } = ticketGroups(root);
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
      const ticket = await viewable(root, c, ticketId);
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
      const readReply = async () => {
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
        return shownReply;
      };
      const shownReply = await readReply(); // The latest draft prepared on something settled, a task done or an approval decided, and still waiting: a newer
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
      const access = async () => {
        const policy = await ticketPolicy(c.get('authz'), 'view');
        return { policy, all: !!policy && readsEverything(policy) };
      };
      const groups = await groupsOf(access, ticket);
      const maybeSame = await maybeSameOf(access, ticket);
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
      const similarView = () => ({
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
      });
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
          similar: similarView(),
        },
      });
    },
  );
}
