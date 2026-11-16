import { languageName } from '../../support/languages.js';

/** What the queued agent writes for colleagues rather than for a customer. */
const FOR_THE_TEAM = new Set([
  'triage',
  'summary',
  'nextStep',
  'grouping',
  'insight',
  'review',
]);

/** What the queued agent writes to the customer, once their language is known. */
export const FOR_THE_CUSTOMER = new Set(['draft', 'reply', 'followUp']);

const inCustomerLanguage = (customer: string): string =>
  `The customer's language is ${languageName(customer)} (\`${customer}\`). Write what is addressed to the customer in ${languageName(customer)}, whatever language the ticket, the instructions above or the examples are in.`;

const inTeamLanguage = (team: string): string =>
  `The team's working language is ${languageName(team)} (\`${team}\`). Write what the answer tells the team in ${languageName(team)}, whatever language the ticket, the instructions above or the examples are in; anything addressed to the customer stays in the customer's language. JSON keys and ids stay as they are.`;

/** The service's existing final system assembly, shared with evals without changing its wording or precedence. */
export function agentRequestSystem(
  system: string | undefined,
  capability: string,
  workingLanguage: string,
  customerLanguage: string | null,
): string | undefined {
  return system && FOR_THE_TEAM.has(capability)
    ? `${system}\n\n${inTeamLanguage(workingLanguage)}`
    : system && customerLanguage
      ? `${system}\n\n${inCustomerLanguage(customerLanguage)}`
      : system;
}
