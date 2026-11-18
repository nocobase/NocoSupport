// The fixed choices and value rules of the customers feature, shared by the routes and their schemas.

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
export const GENDERS = ['unknown', 'male', 'female'] as const;
export const SERVICE_TERM_STATUSES = [
  'notStarted',
  'active',
  'expiring',
  'expired',
] as const;
export const PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
/** Whether one priority is less pressing than another; false for a value that is no priority. */
export const lowerPriority = (one: string, than: string): boolean => {
  const rank = (value: string) =>
    PRIORITIES.findIndex((known) => known === value);
  return rank(one) >= 0 && rank(than) >= 0 && rank(one) > rank(than);
};
/** The priority a ticket has when the colleague entering it chooses none. */
export const DEFAULT_PRIORITY = 'normal' satisfies (typeof PRIORITIES)[number];
/**
 * Whether a colleague marked the ticket as pressing on entering it: a priority they raised above the default is
 * theirs, as one a person sets later is. One left at the default says nothing of what they thought, and one put below
 * it is not held either: a ticket is not kept from attention on the word of whoever entered it.
 */
export const priorityChosenOnEntry = (ticket: {
  readonly source?: unknown;
  readonly priority?: unknown;
}): boolean =>
  ticket.source === 'manual' &&
  typeof ticket.priority === 'string' &&
  lowerPriority(DEFAULT_PRIORITY, ticket.priority);
/** How far a problem reaches, as the customer says when submitting a ticket in the portal. */
export const TICKET_IMPACTS = ['self', 'team', 'business'] as const;
export const TARGET_KINDS = [
  'firstResponse',
  'nextResponse',
  'resolution',
] as const;

export type ServiceTermStatus = (typeof SERVICE_TERM_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type TicketImpact = (typeof TICKET_IMPACTS)[number];
export type TargetKind = (typeof TARGET_KINDS)[number];
export type SlaTargets = Record<Priority, Record<TargetKind, number | null>>;

/** The default of the `reminders` setting's `serviceExpiringDays`: a service is "expiring" within this many days. */
export const EXPIRING_DAYS = 30;

// ISO 3166-1 alpha-2, the 249 officially assigned codes.
const COUNTRY_CODES = new Set(
  (
    'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY ' +
    'BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK ' +
    'FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR ' +
    'IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ' +
    'ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM ' +
    'PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF ' +
    'TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
  ).split(' '),
);

/** An officially assigned ISO 3166-1 alpha-2 code. */
export function isCountryCode(code: string): boolean {
  return COUNTRY_CODES.has(code);
}

/** A calendar date, `YYYY-MM-DD`, in the server's time zone. */
export function localDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return localDate(new Date(y, m - 1, d + days));
}

/**
 * Where a company's service is in its term on `today`. `expiringDays` is the administrator's window (the `reminders`
 * setting's `serviceExpiringDays`, server/support/settings.ts); every caller passes the setting it read.
 */
export function serviceTermStatus(
  term: { startDate: string; endDate: string },
  today: string = localDate(),
  expiringDays: number = EXPIRING_DAYS,
): ServiceTermStatus {
  if (term.startDate > today) return 'notStarted';
  if (term.endDate < today) return 'expired';
  if (term.endDate <= addDays(today, expiringDays)) return 'expiring';
  return 'active';
}

// A phone number as the application keeps it, however it was written (the rule NocoCRM uses): a Chinese mobile as
// its 11 digits (13800005217, without +86); a Chinese landline with its area code and a hyphen (0571-88888888,
// 010-12345678, also from +86 571 8888 8888); a number abroad as + and its digits (+14155550134); an extension after
// a hyphen (0571-88888888-8021). Spaces, dots and brackets go. What reads as none of these keeps its digits (a 400
// service line, a local number without its area code). Text that is no number at all answers null.

// Mainland area codes: 010 and 020–029 are three digits, the rest four.
function landline(digits: string): string {
  const area = /^0[12]/.test(digits) ? 3 : 4;
  return `${digits.slice(0, area)}-${digits.slice(area)}`;
}

export function normalizePhone(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  if (
    /^(?:1[3-9]\d{9}|0\d{2,3}-\d{7,8}|\+(?!86)\d{6,15}|\d{5,12})(?:-\d{1,6})?$/.test(
      text,
    ) &&
    !/^861[3-9]\d{9}$/.test(text)
  )
    return text;
  // An extension at the end: 转 8021, ext. 8021, x8021, #8021.
  const extMatch = /\s*(?:转|分机|ext\.?|x|#)\s*(\d{1,6})\s*$/i.exec(text);
  const main = extMatch ? text.slice(0, extMatch.index) : text;
  const ext = extMatch ? `-${extMatch[1]}` : '';
  if (/[^\d\s+().\-–—/]/.test(main)) return null;
  const plus = main.trimStart().startsWith('+');
  let digits = main.replace(/\D/g, '');
  if (digits.length < 5 || digits.length > 15) return null;
  // China's country code: +86, 0086, or 86 before a mobile. A number with another country code stays international.
  let china = false;
  if (digits.startsWith('0086')) {
    digits = digits.slice(4);
    china = true;
  } else if (plus && digits.startsWith('86')) {
    digits = digits.slice(2);
    china = true;
  } else if (/^861[3-9]\d{9}$/.test(digits)) digits = digits.slice(2);
  else if (plus) return `+${digits}${ext}`;
  if (/^1[3-9]\d{9}$/.test(digits)) return `${digits}${ext}`;
  // A landline written from abroad drops its trunk 0: put it back.
  if (china && !digits.startsWith('0')) digits = `0${digits}`;
  if (/^0\d{9,11}$/.test(digits)) return `${landline(digits)}${ext}`;
  return `${digits}${ext}`;
}

// Tickets

export const TICKET_STATES = ['open', 'paused', 'done'] as const;
export const TICKET_SOURCES = [
  'manual',
  'portal',
  'email',
  'api',
  'feishu',
  'slack',
  'whatsapp',
  'discord',
  'teams',
  'wechat',
  'form',
] as const;
export const ENTRY_TYPES = [
  'customerMessage',
  'reply',
  'note',
  'activity',
] as const;
export const ACTOR_TYPES = ['person', 'agent', 'system', 'customer'] as const;
/**
 * Names are limited by their character count, the same in every language, as most multilingual products count: a
 * Chinese character and a letter each count one, so a count is always a whole number. A character is what one sees, so
 * a letter with combining marks or an emoji counts once. Each limit is sized for English, so Chinese may run twice as
 * wide on screen, and the narrow places cut a name off. The limits were halved Chinese counts before (a letter counted
 * a half), so every name held then still fits. The client counts the same
 * (client/pages/support/name-width.ts).
 */
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** A name's length in characters as one sees them. (Named for when names were held to a width on screen.) */
export function nameWidth(name: string): number {
  let count = 0;
  for (const _ of graphemes.segment(name)) count += 1;
  return count;
}

/** What someone asks in a new ticket from the portal or the web form, counted as a name is. */
export const REQUEST_TEXT_WIDTH = 6000;
/** A new ticket's subject, from the portal, the web form or a colleague. */
export const TICKET_TITLE_WIDTH = 160;

/** A tag reads at a glance on a ticket row. */
export const TAG_NAME_MAX = 20;
/** A company's full name and a contact's name head their pages. */
export const RECORD_NAME_MAX = 100;
/** A company's short name stands in for it in lists, as short as a tag. */
export const SHORT_NAME_MAX = 20;
/** A company's introduction. */
export const COMPANY_INTRO_MAX = 2000;
/** A sub-status shows beside its status on a ticket row, as short as a tag. */
export const SUBSTATUS_NAME_MAX = 20;
/** A service's name, in pickers and card titles. */
export const SERVICE_NAME_MAX = 40;
/** An assignment rule's name, in the rules list. */
export const RULE_NAME_MAX = 60;

export const TAG_COLORS = [
  'gray',
  'red',
  'orange',
  'amber',
  'green',
  'teal',
  'blue',
  'violet',
  'pink',
] as const;
/** The one sub-status that holds a ticket until `pausedUntil` and wakes it then. */
export const SCHEDULED_SUBSTATUS = 'scheduled';

export type TicketState = (typeof TICKET_STATES)[number];
export type TicketSource = (typeof TICKET_SOURCES)[number];
export type EntryType = (typeof ENTRY_TYPES)[number];
export type ActorType = (typeof ACTOR_TYPES)[number];
/** A preset tag colour, or a colour of one's own as `#rrggbb`. */
export type TagColor = (typeof TAG_COLORS)[number] | `#${string}`;

/** Priority order, most urgent first. */
export const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  normal: 2,
  low: 3,
};
