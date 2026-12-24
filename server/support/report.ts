// The support report: how many tickets came in and were finished, how fast they were first answered and finished,
// how many kept to their SLA, when in the week they arrive and how each company, tag, channel, priority and owner
// did. Read from the tickets as they stand, merged ones left out (they go on in the ticket they went into), counted
// in the reader's time zone. Times leave out what a ticket spent paused, waiting on the customer. Pure: the route reads
// the rows and hands them here.

/** A ticket as the report reads it. */
export interface ReportTicket {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly status: string;
  readonly priority: string | null;
  readonly source: string | null;
  readonly companyId: string | null;
  /** The service the customer is entitled to on it: the customer's tier. */
  readonly serviceId: string | null;
  readonly ownerId: string | null;
  readonly createdAt: Date;
  readonly firstRespondedAt: Date | null;
  readonly completedAt: Date | null;
  readonly slaPolicy: boolean;
  readonly slaBreached: boolean;
  readonly slaDueAt: Date | null;
  /** Minutes it spent paused, waiting on the customer, over all its pauses. */
  readonly pausedMinutes: number;
  readonly tagIds: readonly string[];
}

export const REPORT_GRANULARITIES = ['day', 'week'] as const;
export type ReportGranularity = (typeof REPORT_GRANULARITIES)[number];

export const REPORT_DIMENSIONS = [
  'company',
  'service',
  'tag',
  'source',
  'priority',
  'owner',
] as const;
export type ReportDimension = (typeof REPORT_DIMENSIONS)[number];

/** How a set of tickets did: how many, their median times in minutes (null with none), and their SLA. */
export interface ReportFigures {
  readonly tickets: number;
  readonly firstResponse: number | null;
  readonly resolution: number | null;
  /** Of those with an SLA, how many kept to it and how many did not. */
  readonly slaMet: number;
  readonly slaBreached: number;
}

export interface ReportBucket {
  /** The bucket's first day, `YYYY-MM-DD` in the reader's time zone. */
  readonly start: string;
  readonly created: number;
  readonly done: number;
  /** Finished tickets opened again by the customer or a colleague. */
  readonly reopened: number;
  readonly firstResponse: number | null;
  readonly resolution: number | null;
}

export interface Report {
  readonly from: string;
  readonly to: string;
  /** Not finished now, whenever they came in. */
  readonly open: number;
  /** Of the tickets that came in over the period. */
  readonly overall: ReportFigures;
  /** Finished over the period, whenever they came in. */
  readonly done: number;
  /** Times a finished ticket was opened again over the period. */
  readonly reopened: number;
  readonly series: readonly ReportBucket[];
  /** Tickets that came in, by weekday (0 Monday) and hour, in the reader's time zone. */
  readonly hours: readonly (readonly number[])[];
  /** Each dimension's values, most tickets first: the key, and how its tickets did. */
  readonly breakdowns: Readonly<
    Record<
      ReportDimension,
      readonly ({ readonly key: string } & ReportFigures)[]
    >
  >;
  /** Not finished and past their SLA, the most overdue first. */
  readonly breached: readonly {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    readonly dueAt: string | null;
  }[];
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const FINISHED = 'done';
/** At most this many values a dimension lists, the rest left out: the report reads the largest. */
const MOST_PER_DIMENSION = 10;
export const MOST_BREACHED = 10;

export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return Math.round(
    sorted.length % 2
      ? sorted[middle]
      : (sorted[middle - 1] + sorted[middle]) / 2,
  );
}

const minutesBetween = (from: Date, to: Date | null): number | null =>
  to && to >= from ? (to.getTime() - from.getTime()) / MINUTE : null;

/** Not finished, and past what it owes now. */
const isOverdue = (ticket: ReportTicket, now: Date): boolean =>
  ticket.status !== FINISHED &&
  ticket.slaDueAt !== null &&
  ticket.slaDueAt <= now;

function figuresOf(tickets: readonly ReportTicket[], now: Date): ReportFigures {
  const withSla = tickets.filter((ticket) => ticket.slaPolicy);
  // `slaBreached` records a target missed once the reply or the completion came; one still owed is missed already.
  const breached = withSla.filter(
    (ticket) => ticket.slaBreached || isOverdue(ticket, now),
  ).length;
  return {
    tickets: tickets.length,
    firstResponse: median(
      tickets.flatMap(
        (ticket) =>
          minutesBetween(ticket.createdAt, ticket.firstRespondedAt) ?? [],
      ),
    ),
    // Less the time it spent paused, waiting on the customer, which is no time the team took.
    resolution: median(
      tickets.flatMap((ticket) => {
        const minutes = minutesBetween(ticket.createdAt, ticket.completedAt);
        return minutes === null
          ? []
          : [Math.max(0, minutes - ticket.pausedMinutes)];
      }),
    ),
    slaMet: withSla.length - breached,
    slaBreached: breached,
  };
}

/** One formatter per time zone: building an `Intl.DateTimeFormat` costs far more than formatting with it. */
const formatters = new Map<string, Intl.DateTimeFormat>();
const formatterOf = (timeZone: string): Intl.DateTimeFormat => {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The calendar day, weekday (0 Monday) and hour a moment falls on in a time zone. */
function localOf(
  at: Date,
  timeZone: string,
): { day: string; weekday: number; hour: number } {
  const parts: Record<string, string> = {};
  for (const part of formatterOf(timeZone).formatToParts(at))
    parts[part.type] = part.value;
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: WEEKDAYS.indexOf(parts.weekday),
    hour: Number(parts.hour),
  };
}

/**
 * The earliest moment the report over `days` days ending `now` can count, wherever the reader is: a day more than
 * the period, as no time zone is a day or more away from UTC. The route reads no older rows than this, save the
 * open tickets, which count whenever they came in.
 */
export const reportSince = (now: Date, days: number): Date =>
  new Date(now.getTime() - (days + 1) * DAY);

/** The day `count` days after a `YYYY-MM-DD` day. */
const dayAfter = (day: string, count: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY)
    .toISOString()
    .slice(0, 10);

/** The Monday of the week a `YYYY-MM-DD` day is in. */
const mondayOf = (day: string): string => {
  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  return dayAfter(day, -weekday);
};

/**
 * The report over the `days` days that end with today, in `timeZone`. `tickets` holds every ticket not merged into
 * another that is not finished or came in or was finished since `reportSince`; those that came in before the period
 * still count for what is open and what was finished in it.
 */
export function buildReport(input: {
  readonly tickets: readonly ReportTicket[];
  readonly now: Date;
  readonly days: number;
  readonly granularity: ReportGranularity;
  readonly timeZone: string;
  /** When a finished ticket was opened again, each time it was, merged tickets' left out. */
  readonly reopens?: readonly Date[];
}): Report {
  const { tickets, now, days, granularity, timeZone } = input;
  // Each moment is placed in the reader's day once, however many buckets ask about it.
  const placed = new Map<number, ReturnType<typeof localOf>>();
  const local = (at: Date) => {
    let found = placed.get(at.getTime());
    if (!found) {
      found = localOf(at, timeZone);
      placed.set(at.getTime(), found);
    }
    return found;
  };
  const today = local(now).day;
  const first = dayAfter(today, 1 - days);
  const inPeriod = (at: Date | null): boolean => {
    if (!at) return false;
    const day = local(at).day;
    return day >= first && day <= today;
  };
  const came = tickets.filter((ticket) => inPeriod(ticket.createdAt));
  const reopens = (input.reopens ?? []).filter((at) => inPeriod(at));
  const finished = tickets.filter(
    (ticket) => ticket.status === FINISHED && inPeriod(ticket.completedAt),
  );

  // Every bucket of the period, empty ones included, so a quiet day reads as nothing rather than as missing.
  const bucketOf = (day: string): string =>
    granularity === 'week' ? mondayOf(day) : day;
  const starts: string[] = [];
  for (let day = first; day <= today; day = dayAfter(day, 1))
    if (!starts.includes(bucketOf(day))) starts.push(bucketOf(day));
  const series = starts.map((start) => {
    const of = (at: Date | null) => at && bucketOf(local(at).day) === start;
    const cameHere = came.filter((ticket) => of(ticket.createdAt));
    const figures = figuresOf(cameHere, now);
    return {
      start,
      created: cameHere.length,
      done: finished.filter((ticket) => of(ticket.completedAt)).length,
      reopened: reopens.filter((at) => of(at)).length,
      firstResponse: figures.firstResponse,
      resolution: figures.resolution,
    };
  });

  const hours = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const ticket of came) {
    const { weekday, hour } = local(ticket.createdAt);
    hours[weekday][hour] += 1;
  }

  const keysOf: Record<ReportDimension, (ticket: ReportTicket) => string[]> = {
    company: (ticket) => [ticket.companyId ?? ''],
    service: (ticket) => [ticket.serviceId ?? ''],
    tag: (ticket) => [...ticket.tagIds],
    source: (ticket) => [ticket.source ?? ''],
    priority: (ticket) => [ticket.priority ?? ''],
    owner: (ticket) => [ticket.ownerId ?? ''],
  };
  const breakdowns = Object.fromEntries(
    REPORT_DIMENSIONS.map((dimension) => {
      const groups = new Map<string, ReportTicket[]>();
      for (const ticket of came)
        for (const key of keysOf[dimension](ticket)) {
          const members = groups.get(key);
          if (members) members.push(ticket);
          else groups.set(key, [ticket]);
        }
      return [
        dimension,
        [...groups.entries()]
          .map(([key, members]) => ({ key, ...figuresOf(members, now) }))
          .sort((a, b) => b.tickets - a.tickets || a.key.localeCompare(b.key))
          .slice(0, MOST_PER_DIMENSION),
      ];
    }),
  ) as unknown as Report['breakdowns'];

  const breached = tickets
    .filter((ticket) => isOverdue(ticket, now))
    .sort(
      (a, b) =>
        (a.slaDueAt?.getTime() ?? Infinity) -
        (b.slaDueAt?.getTime() ?? Infinity),
    )
    .slice(0, MOST_BREACHED)
    .map((ticket) => ({
      id: ticket.id,
      number: ticket.number,
      title: ticket.title,
      dueAt: ticket.slaDueAt?.toISOString() ?? null,
    }));

  return {
    from: first,
    to: today,
    open: tickets.filter((ticket) => ticket.status !== FINISHED).length,
    overall: figuresOf(came, now),
    done: finished.length,
    reopened: reopens.length,
    series,
    hours,
    breakdowns,
    breached,
  };
}
