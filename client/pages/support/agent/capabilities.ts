/**
 * How each thing the agents do is carried out, as the server does it (`server/providers/support-agents/service.ts`):
 * the skills it follows, and whether it is one call to the model (`call`) or a run that looks things up first and then
 * answers (`run`: search terms from the model, the searches, then the answer). When it runs is copy, under
 * `agentSettings.facts.when`. A capability that changes its skill or its way of running changes here too.
 */
export const CAPABILITY_FACTS = {
  triage: { skills: ['ticket-triage'], mode: 'call' },
  translate: {
    skills: ['translation'],
    mode: 'call',
  },
  nextStep: { skills: ['ticket-brief'], mode: 'call' },
  // Asked for by a colleague on a ticket, and only then; it works whenever the agent is on.
  // `customer-voice` is read after every skill that writes to a customer, and checked by its eval sets.
  draft: { skills: ['reply-draft', 'customer-voice'], mode: 'run' },
  // A colleague's own conversation on a ticket, asked there and only then: a card of its own since 2026-11-30. Its
  // answers are each colleague's, opened from the answer's process, so it has no runs page.
  assistant: { skills: ['ticket-assistant'], mode: 'run' },
  // How to fill a question a draft or the automatic reply could not answer, asked for on the Knowledge gaps page: a card
  // of its own, since the gaps are both's (decided 2026-11-30).
  gapAdvice: { skills: ['knowledge-gap-advice'], mode: 'run' },
  investigation: { skills: ['ticket-investigation'], mode: 'run' },
  // The second writes what a group's tickets share again when one joins or leaves it.
  grouping: { skills: ['ticket-grouping', 'group-brief'], mode: 'call' },
  customerAgent: { skills: ['auto-reply', 'customer-voice'], mode: 'run' },
  insights: { skills: ['weekly-insight'], mode: 'call' },
} as const;
export type Capability = keyof typeof CAPABILITY_FACTS;

/**
 * Skills read after another, with no eval set of their own: `customer-voice`, the rules for writing to a customer, which
 * the sets of the skills it follows check with them.
 */
export const SHARED_SKILLS: ReadonlySet<string> = new Set(['customer-voice']);

/**
 * The capability a skill is followed by, by the skill's shipped slug: an eval set names it, since a set checks one
 * skill and a capability may follow two. A skill no capability follows has none.
 */
export function capabilityOfSkill(skill: string): Capability | undefined {
  // Shared by both that write to a customer: no one capability's.
  if (SHARED_SKILLS.has(skill)) return undefined;
  return (Object.keys(CAPABILITY_FACTS) as Capability[]).find((capability) =>
    (CAPABILITY_FACTS[capability].skills as readonly string[]).includes(skill),
  );
}
