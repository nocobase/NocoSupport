import {
  apiErrorResponses,
  apiValidator,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import { z } from 'zod';
import { AGENT_TRIGGERS } from '../../support/ai-values.js';

import { NEXT_STEP_KINDS } from '../../providers/support-agents/next-step.js';
import {
  AGENT_CAPABILITIES,
  AGENT_RUN_STATUSES,
  HANDOFF_REASONS,
  HELD_REASONS,
  SUGGESTION_STATUSES,
} from '../../support/agent-runs.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import { PRIORITIES } from '../../support/values.js';
import {
  type AgentContext,
  Citation,
  readAgents,
  tags,
  TagView,
} from './agent-context.js';
import { Page, PageSize } from './shared.js';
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

import { runHistory } from '../../providers/agent-history.js';
export function registerHistory({
  routes,
  root,
  authenticate,
  authorization,
}: AgentContext) {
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
      return c.json(await runHistory(root, c.req.valid('query')));
    },
  );
}
