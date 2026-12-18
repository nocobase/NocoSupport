import {
  apiErrorResponses,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import { z } from 'zod';

import { agentStatistics } from '../../providers/agent-history.js';
import { AGENT_ACTIONS } from '../../support/agent-runs.js';
import { AGENT_SETTINGS } from '../../support/resources.js';
import { type AgentContext, readAgents, tags } from './agent-context.js';
export function registerStatistics({
  routes,
  root,
  authenticate,
  authorization,
}: AgentContext) {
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
      return c.json({ data: await agentStatistics(root) });
    },
  );
}
