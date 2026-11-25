/**
 * How each thing the agents do is carried out, as the server does it (`server/providers/support-agents/service.ts`):
 * the skills it follows, and whether it is one call to the model (`call`) or a run that looks things up first and then
 * answers (`run`: search terms from the model, the searches, then the answer). When it runs is copy, under
 * `agentSettings.facts.when`. A capability that changes its skill or its way of running changes here too.
 */
export const CAPABILITY_FACTS = {
  triage: { skills: ['ticket-triage'], mode: 'call' },
  translate: {
    skills: ['message-translation', 'reply-translation'],
    mode: 'call',
  },
  nextStep: { skills: ['ticket-brief'], mode: 'call' },
  // Asked for by a colleague on a ticket, and only then; it works whenever the agent is on.
  // The second suggests how to fill what a draft could not answer, asked for on the Knowledge gaps page.
  draft: { skills: ['reply-draft', 'knowledge-gap-advice'], mode: 'run' },
  investigation: { skills: ['ticket-investigation'], mode: 'run' },
  // The second writes what a group's tickets share again when one joins or leaves it.
  grouping: { skills: ['ticket-grouping', 'group-brief'], mode: 'call' },
  customerAgent: { skills: ['customer-reply'], mode: 'run' },
  review: { skills: ['reply-review'], mode: 'call' },
  insights: { skills: ['weekly-insight'], mode: 'call' },
} as const;
export type Capability = keyof typeof CAPABILITY_FACTS;

/**
 * The capability a skill is followed by, by the skill's shipped slug: an eval set names it, since a set checks one
 * skill and a capability may follow two. A skill no capability follows, as the ticket assistant's, has none.
 */
export function capabilityOfSkill(skill: string): Capability | undefined {
  return (Object.keys(CAPABILITY_FACTS) as Capability[]).find((capability) =>
    (CAPABILITY_FACTS[capability].skills as readonly string[]).includes(skill),
  );
}
