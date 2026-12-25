/**
 * The people of the quality dataset (APP_TEST_DATA=quality) and the permission boundaries they stand on either side of.
 * Support's model (server/support/resources.ts and the permission sets its seeds create):
 *
 * - The administrator holds the root set: everything.
 * - A support supervisor works on every record and every settings page.
 * - A support agent sees and handles every ticket, edits every company and contact but deletes none, and handles only
 *   the tasks they own or created (`support.tasksInvolved`); they neither assign nor delete tickets.
 * - Approvals are the approvals plugin's (`approvals/support-request/`): an agent or a supervisor starts one and any
 *   supervisor decides it. Its applicant, its deciders and whoever holds `approvalFlows.documents/view` (supervisors)
 *   read it, a draft included; another agent does not. Only the applicant edits, submits, withdraws or deletes theirs.
 * - A request from the web form is any agent's to read and decide; mailboxes and the list of agent runs are the
 *   supervisors'; the agents' skills are the administrator's.
 * - A person with only Member holds no support access at all.
 * - A customer signs in to the portal with an account of their contact, which holds no role: the portal authorizes by
 *   that link alone (server/routes/support/portal.ts). A contact sees their own tickets, and their company's when the
 *   company shares tickets (`shareTickets`).
 *
 * Each identity is the nearest outsider of the next: a second supervisor beside the first, a second agent for the
 * first one's task, a colleague in the same company for a customer's ticket when the
 * company does not share tickets, and another company's customer for a company that does.
 */

export const QUALITY_SEED = 7302;

/**
 * A record's unique marker. The closing `.` keeps one from being part of another (`CUSTOMER` of `CUSTOMERCOLLEAGUE`),
 * since a scan searches responses for it as text.
 */
export const marker = (entity: string, key: string) =>
  `QUALITY-${QUALITY_SEED}-${entity.toUpperCase()}-${key.toUpperCase()}.`;

export type StaffKey =
  | 'administrator'
  | 'supervisor'
  | 'otherSupervisor'
  | 'agent'
  | 'otherAgent'
  | 'member';

export type CustomerKey =
  'customer' | 'customerColleague' | 'sharedCustomer' | 'sharedColleague';

export interface StaffSpec {
  readonly key: StaffKey;
  /** Its permission sets in the application's role scope (`member` only for no support access). */
  readonly roles: readonly string[];
  readonly purpose: string;
}

export interface CustomerSpec {
  readonly key: CustomerKey;
  /** Which of the two companies the contact works for. */
  readonly company: CompanyKey;
  readonly purpose: string;
}

export type CompanyKey = 'privateCompany' | 'sharedCompany';

export const QUALITY_STAFF: readonly StaffSpec[] = [
  {
    key: 'administrator',
    roles: ['root'],
    purpose: 'Administrator (root): every record and every settings page.',
  },
  {
    key: 'supervisor',
    roles: ['support-supervisor'],
    purpose: 'Support supervisor: every record and settings page.',
  },
  {
    key: 'otherSupervisor',
    roles: ['support-supervisor'],
    purpose:
      'A second support supervisor: the nearest outsider for the first one’s own task.',
  },
  {
    key: 'agent',
    roles: ['support-agent'],
    purpose:
      'Support agent: handles every ticket, edits companies and contacts, and handles only their own tasks.',
  },
  {
    key: 'otherAgent',
    roles: ['support-agent'],
    purpose:
      'A second support agent: reads the first one’s task and draft but may not change them; the two test each other’s personal data.',
  },
  {
    key: 'member',
    roles: ['member'],
    purpose: 'Member only: signs in but holds no support access.',
  },
];

export const QUALITY_COMPANIES: readonly {
  readonly key: CompanyKey;
  readonly shareTickets: boolean;
}[] = [
  { key: 'privateCompany', shareTickets: false },
  { key: 'sharedCompany', shareTickets: true },
];

export const QUALITY_CUSTOMERS: readonly CustomerSpec[] = [
  {
    key: 'customer',
    company: 'privateCompany',
    purpose:
      'Portal customer of a company that does not share tickets: sees only their own tickets.',
  },
  {
    key: 'customerColleague',
    company: 'privateCompany',
    purpose:
      'A colleague in the same company: the nearest outsider for the first customer’s ticket.',
  },
  {
    key: 'sharedCustomer',
    company: 'sharedCompany',
    purpose:
      'Portal customer of a company that shares tickets: sees their colleagues’ tickets too.',
  },
  {
    key: 'sharedColleague',
    company: 'sharedCompany',
    purpose:
      'A colleague in the sharing company: reads the shared customer’s ticket; the first company’s customers may not.',
  },
];

/** The staff who own a task each. */
export const TASK_OWNERS: readonly StaffKey[] = [
  'supervisor',
  'agent',
  'otherAgent',
];

/** The operations that end the acting session, each given its own person. */
export const QUALITY_DISPOSABLE_OPERATIONS = [
  'POST /api/auth/sign-out',
  'POST /api/auth/change-password',
  'POST /api/auth/revoke-sessions',
  'POST /api/auth/revoke-other-sessions',
  'POST /api/users/{userId}/resetPassword',
  'POST /api/users/{userId}/revokeSessions',
  'POST /api/users/{userId}/disable',
  'DELETE /api/users/{userId}',
] as const;

const keysWith = (role: string) =>
  QUALITY_STAFF.filter((spec) => spec.roles.includes(role)).map(
    (spec) => spec.key,
  );
const supervisors = keysWith('support-supervisor');

/** Everyone with a support role, who views every ticket, task, company and contact. */
export function staffReaders(): StaffKey[] {
  return QUALITY_STAFF.filter((spec) => spec.key !== 'member').map(
    (spec) => spec.key,
  );
}

/** Who deletes a company, contact, ticket or task: the administrator and every supervisor. */
export function managers(): StaffKey[] {
  return ['administrator', ...supervisors];
}

/** Who opens an approval `applicant` started: they themselves and, once submitted, the managers. */
export function approvalReaders(
  applicant: StaffKey,
  submitted: boolean,
): StaffKey[] {
  return submitted ? [...new Set([...managers(), applicant])] : [applicant];
}

/** Who holds the unrestricted set, which alone reaches the agents' skills. */
export function administrators(): StaffKey[] {
  return keysWith('root');
}

/** Who handles a task `owner` owns and created: the managers, and its owner. */
export function taskHandlers(owner: StaffKey): StaffKey[] {
  return [...new Set([...managers(), owner])];
}

/** Who reads a ticket in the portal: its contact, and every colleague when the company shares tickets. */
export function portalReaders(contact: CustomerKey): CustomerKey[] {
  const spec = QUALITY_CUSTOMERS.find((c) => c.key === contact)!;
  const company = QUALITY_COMPANIES.find((c) => c.key === spec.company)!;
  return company.shareTickets
    ? QUALITY_CUSTOMERS.filter((c) => c.company === spec.company).map(
        (c) => c.key,
      )
    : [contact];
}

export const QUALITY_AUTHENTICATION = {
  password: {
    method: 'POST',
    path: '/api/auth/sign-in/email',
    body: { email: '{email}', password: '{password}' },
    secretEnv: 'QUALITY_SEED_PASSWORD',
  },
  session: { path: '/api/auth/get-session' },
  document: { path: '/api/swagger', identity: 'administrator' },
  /** Support declares no business action every signed-in person holds. */
  signedInActions: [] as string[],
};
