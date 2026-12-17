/**
 * The people of the quality dataset (APP_TEST_DATA=quality) and the permission boundaries they stand on either side of.
 * Support's model (server/support/resources.ts and the permission sets its seeds create):
 *
 * - The administrator holds the root set: everything.
 * - A support supervisor works on every record and every settings page, but decides only the approvals assigned to
 *   them (`support.approvalsAssigned`).
 * - A support agent sees and handles every ticket, edits every company and contact but deletes none, handles only the
 *   tasks they own or created (`support.tasksInvolved`) and deletes only their own approval drafts
 *   (`support.approvalsApplied`); they neither assign nor delete tickets.
 * - A person with only Member holds no support access at all.
 * - A customer signs in to the portal with an account of their contact, which holds no role: the portal authorizes by
 *   that link alone (server/routes/support/portal.ts). A contact sees their own tickets, and their company's when the
 *   company shares tickets (`shareTickets`).
 *
 * Each identity is the nearest outsider of the next: a second supervisor for the approval assigned to the first, a
 * second agent for the first one's task and draft, a colleague in the same company for a customer's ticket when the
 * company does not share tickets, and another company's customer for a company that does.
 */

export const QUALITY_SEED = 7302;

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
    purpose:
      'Support supervisor: every record and settings page; decides the approvals assigned to them.',
  },
  {
    key: 'otherSupervisor',
    roles: ['support-supervisor'],
    purpose:
      'A second support supervisor: the nearest outsider for deciding the approval assigned to the first.',
  },
  {
    key: 'agent',
    roles: ['support-agent'],
    purpose:
      'Support agent: handles every ticket, edits companies and contacts, handles only their own tasks and deletes only their own approval drafts.',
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

/** The staff who own a task each, and the agent who applies for the two approvals. */
export const TASK_OWNERS: readonly StaffKey[] = [
  'supervisor',
  'agent',
  'otherAgent',
];
export const APPLICANT: StaffKey = 'agent';
export const APPROVER: StaffKey = 'supervisor';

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

/** Everyone with a support role, who views every ticket, task, approval, company and contact. */
export function staffReaders(): StaffKey[] {
  return QUALITY_STAFF.filter((spec) => spec.key !== 'member').map(
    (spec) => spec.key,
  );
}

/** Who deletes a company, contact, ticket or task: the administrator and every supervisor. */
export function managers(): StaffKey[] {
  return ['administrator', ...supervisors];
}

/** Who handles a task `owner` owns and created: the managers, and its owner. */
export function taskHandlers(owner: StaffKey): StaffKey[] {
  return [...new Set([...managers(), owner])];
}

/** Who deletes a draft `applicant` applied for: the managers, and its applicant. */
export function draftDeleters(applicant: StaffKey): StaffKey[] {
  return [...new Set([...managers(), applicant])];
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
