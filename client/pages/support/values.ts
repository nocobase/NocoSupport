// The fixed choices of the customers feature, as the endpoints accept them.
//
// A client copy of `server/support/values.ts`: the client build compiles `client/` only (tsconfig.json) and must not
// pull server modules into the bundle, so the values are repeated here. Keep both lists in step; the endpoints reject
// anything else with INVALID_INPUT.

export const COMPANY_TYPES = [
  'direct',
  'partner',
  'distributor',
  'other',
] as const;
export const COMPANY_STATUSES = ['active', 'inactive'] as const;
export const INDUSTRIES = [
  'software',
  'manufacturing',
  'equipment',
  'medical',
  'retail',
  'ecommerce',
  'logistics',
  'telecom',
  'finance',
  'education',
  'healthcare',
  'energy',
  'construction',
  'government',
  'media',
  'consulting',
  'hospitality',
  'other',
] as const;
export const EMPLOYEE_RANGES = [
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1001-5000',
  '5000+',
] as const;
/** The currencies the server accepts (`CURRENCIES` in server/routes/support/schemas.ts); a fixed list for now. */
export const CURRENCIES = [
  'CNY',
  'USD',
  'EUR',
  'HKD',
  'JPY',
  'GBP',
  'SGD',
  'AUD',
  'CAD',
  'KRW',
] as const;
export const GENDERS = ['unknown', 'male', 'female'] as const;
export const SERVICE_TERM_STATUSES = [
  'notStarted',
  'active',
  'expiring',
  'expired',
] as const;
export const PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
/** What kind of problem a ticket is: set by a person, or by accepting what triage suggested. */
export const PROBLEM_TYPES = [
  'incident',
  'bug',
  'featureRequest',
  'question',
] as const;
export const TICKET_IMPACTS = ['self', 'team', 'business'] as const;
export const TARGET_KINDS = [
  'firstResponse',
  'nextResponse',
  'resolution',
] as const;
/** ISO weekdays as the service catalog stores them: 1 is Monday, 7 is Sunday. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export type CompanyType = (typeof COMPANY_TYPES)[number];
export type CompanyStatus = (typeof COMPANY_STATUSES)[number];
export type Industry = (typeof INDUSTRIES)[number];
export type EmployeeRange = (typeof EMPLOYEE_RANGES)[number];
export type Gender = (typeof GENDERS)[number];
export type ServiceTermStatus = (typeof SERVICE_TERM_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type ProblemType = (typeof PROBLEM_TYPES)[number];
/** What started an agent's run: the ticket coming in, a customer's message, a task or approval settled, a schedule or a person. */
export type AgentTrigger =
  | 'ticketCreated'
  | 'customerMessage'
  | 'taskCompleted'
  | 'approvalDecided'
  | 'schedule'
  | 'person';
export type TargetKind = (typeof TARGET_KINDS)[number];
/** Minutes per priority and target; null is not tracked. */
export type SlaTargets = Record<Priority, Record<TargetKind, number | null>>;

// ISO 3166-1 alpha-2, the 249 officially assigned codes the server accepts.
export const COUNTRY_CODES: readonly string[] = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY ' +
  'BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK ' +
  'FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR ' +
  'IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ' +
  'ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM ' +
  'PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF ' +
  'TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ');

export function isOneOf<T extends string>(
  values: readonly T[],
  value: string | null | undefined,
): value is T {
  return values.some((item) => item === value);
}

/** A calendar date, `YYYY-MM-DD`, in the browser's time zone. */
export function toDateOnly(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A `YYYY-MM-DD` date as local midnight; `new Date(text)` would read it as UTC. */
export function fromDateOnly(
  value: string | null | undefined,
): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : undefined;
}
