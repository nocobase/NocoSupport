// The tickets feature's domain operations and read models, shared by its routes and the lifecycle sweep. Writes
// take the transaction they run in; status changes go through the lifecycle runtime, never through these functions.

import { randomUUID } from 'node:crypto';

import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseConnection } from '@nocobase/db';
import {
  queueTicketAgentRuns,
  reconsiderAfterCustomerMessage,
  sameDraftWords,
} from './agent-runs.js';
import { noticeSafely } from './inbox.js';
import { readSetting, serviceExpiringDays } from './settings.js';
import { replyChannelOff } from './reply-channel.js';
import { autoAssign } from './assignment.js';
import { announceTicketCreated } from './channel-notifications.js';
import {
  attachFiles,
  companyLogos,
  type CompanyLogoView,
  filesOf,
  type FileView,
} from './files.js';
import { ticketEntryNotices } from './inbox-senders.js';
import { nextResponseRoundsOf } from './next-responses.js';
import { SYSTEM_ACTOR, type LifecycleRuntime } from '@nocobase/lifecycle';

import {
  reopenUntil,
  REOPEN_WINDOW_DEFAULT,
  TICKET_LIFECYCLE,
} from '../lifecycles/tickets.js';
import {
  remainingMinutes,
  slaPolicyOf,
  slaSchedule,
  slaView,
  storedSlaStatus,
  tracksAny,
  type ServiceSlaSource,
  type SlaPolicy,
  serviceWarnBefore,
  type SlaView,
} from './sla.js';
import {
  parseJson,
  slaPolicyOfRow,
  slaRecordOf,
  sortableId,
  toDate,
} from './ticket-rows.js';
import { isServiceAccount } from './service-accounts.js';
import { emitTicketWebhooks } from './webhook-events.js';
import {
  localDate,
  SCHEDULED_SUBSTATUS,
  serviceTermStatus,
  TICKET_IMPACTS,
  type Priority,
  type ServiceTermStatus,
  type SlaTargets,
  type TicketImpact,
  type TicketState,
} from './values.js';

type Row = Record<string, unknown>;

export const SUPPORT_DOMAIN = 'support';
const TICKET_NUMBER_COUNTER = 'ticketNumber';
const FIRST_TICKET_NUMBER = 1;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';
const text = (value: unknown): string | null =>
  value === null || value === undefined ? null : str(value);
const iso = (value: unknown): string | null =>
  toDate(value)?.toISOString() ?? null;
const unique = (values: readonly unknown[]): string[] => [
  ...new Set(
    values.filter((v): v is string => typeof v === 'string' && v !== ''),
  ),
];

export interface Named {
  id: string;
  name: string;
}

/** A company as a ticket row shows it: its short name, when it has one, where space is tight. */
export interface CompanyRef extends Named {
  shortName: string | null;
  logo: CompanyLogoView | null;
}

const companyRef = (
  row: Row | undefined,
  logos: ReadonlyMap<string, CompanyLogoView>,
): CompanyRef | null =>
  row
    ? {
        id: str(row.id),
        name: str(row.name),
        shortName: text(row.shortName),
        logo: logos.get(str(row.id)) ?? null,
      }
    : null;

// Lookups read once for a whole list.

export async function byIds(
  connection: DatabaseConnection,
  table: string,
  columns: readonly string[],
  ids: readonly unknown[],
): Promise<Map<string, Row>> {
  const wanted = unique(ids);
  if (!wanted.length) return new Map();
  const rows = await connection.query
    .selectFrom(table)
    .select([...columns])
    .where('id', 'in', wanted)
    .execute();
  return new Map(rows.map((row) => [str(row.id), row]));
}

export async function userNames(
  connection: DatabaseConnection,
  ids: readonly unknown[],
): Promise<Map<string, Named>> {
  const rows = await byIds(connection, 'user', ['id', 'name'], ids);
  return new Map(
    [...rows].map(([id, row]) => [id, { id, name: str(row.name) }]),
  );
}

/** The users that exist, are enabled people and are not customers: who may own or take part in a ticket or task. */
export async function activeUsers(
  connection: DatabaseConnection,
  ids: readonly string[],
): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await connection.query
    .selectFrom('user')
    .select('id')
    .where('id', 'in', [...ids])
    .where('kind', '=', 'person')
    .where('disabledAt', 'is', null)
    .where('deletedAt', 'is', null)
    .where((eb) =>
      eb(
        'id',
        'not in',
        eb
          .selectFrom('contacts')
          .select('userId')
          .where('userId', 'is not', null),
      ),
    )
    .execute();
  return new Set(rows.map((row) => str(row.id)));
}

export interface SubstatusView {
  id: string;
  key: string;
  name: string | null;
  status: TicketState;
  needsPausedUntil: boolean;
}

function substatusView(row: Row): SubstatusView {
  return {
    id: str(row.id),
    key: str(row.key),
    name: text(row.name),
    status: str(row.status) as TicketState,
    needsPausedUntil: row.key === SCHEDULED_SUBSTATUS,
  };
}

export async function substatusesById(
  connection: DatabaseConnection,
  ids: readonly unknown[],
): Promise<Map<string, SubstatusView>> {
  const rows = await byIds(
    connection,
    'ticketSubstatuses',
    ['id', 'key', 'name', 'status'],
    ids,
  );
  return new Map([...rows].map(([id, row]) => [id, substatusView(row)]));
}

export interface TagRef {
  id: string;
  name: string;
  color: string;
}

/** Each ticket's tags, by ticket id, in tag order. */
async function tagsOf(
  connection: DatabaseConnection,
  ticketIds: readonly string[],
): Promise<Map<string, TagRef[]>> {
  const result = new Map<string, TagRef[]>();
  if (!ticketIds.length) return result;
  const links = await connection.query
    .selectFrom('ticketTags')
    .select(['ticketId', 'tagId'])
    .where('ticketId', 'in', [...ticketIds])
    .execute();
  const tags = await connection.query
    .selectFrom('tags')
    .select(['id', 'name', 'color', 'sort'])
    .where('id', 'in', unique(links.map((link) => link.tagId)))
    .execute();
  const byId = new Map(tags.map((tag) => [str(tag.id), tag]));
  for (const link of links) {
    const tag = byId.get(str(link.tagId));
    if (!tag) continue;
    const list = result.get(str(link.ticketId)) ?? [];
    list.push({ id: str(tag.id), name: str(tag.name), color: str(tag.color) });
    result.set(str(link.ticketId), list);
  }
  for (const list of result.values())
    list.sort((a, b) => {
      const sa = Number(byId.get(a.id)?.sort ?? 0);
      const sb = Number(byId.get(b.id)?.sort ?? 0);
      return sa - sb || a.name.localeCompare(b.name);
    });
  return result;
}

/** Each ticket's participant ids, by ticket id. */
async function participantsOf(
  connection: DatabaseConnection,
  ticketIds: readonly string[],
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  if (!ticketIds.length) return result;
  const rows = await connection.query
    .selectFrom('ticketParticipants')
    .select(['ticketId', 'userId', 'createdAt'])
    .where('ticketId', 'in', [...ticketIds])
    .orderBy('createdAt', 'asc')
    .execute();
  for (const row of rows) {
    const list = result.get(str(row.ticketId)) ?? [];
    list.push(str(row.userId));
    result.set(str(row.ticketId), list);
  }
  return result;
}

// Services and SLA.

function serviceSource(row: Row): ServiceSlaSource {
  const targets = parseJson<SlaTargets>(row.targets) as SlaTargets;
  return {
    hoursMode: row.hoursMode === 'custom' ? 'custom' : 'always',
    workDays: parseJson<number[]>(row.workDays),
    dayStart: text(row.dayStart),
    dayEnd: text(row.dayEnd),
    timezone: text(row.timezone),
    warnBefore: serviceWarnBefore(
      parseJson<SlaTargets>(row.warnBefore),
      Number(row.warnPercent ?? 20),
      targets,
    ),
    targets,
  };
}

export function slaPolicyFor(service: Row, priority: Priority): SlaPolicy {
  return slaPolicyOf(serviceSource(service), priority);
}

/**
 * Saving a service moves the warnings of its unfinished tickets to the new ones. A warning is only a reminder to the
 * team, so it follows the settings; the time limits were what the customer was promised, and stay as they were. Its
 * updated time does not move: nothing about the ticket itself changed.
 */
export async function applyServiceWarnings(
  connection: DatabaseConnection,
  serviceId: string,
  warnBefore: ServiceSlaSource['warnBefore'],
): Promise<void> {
  const rows = await connection.query
    .selectFrom('tickets')
    .selectAll()
    .where('serviceId', '=', serviceId)
    .where('status', '!=', 'done')
    .execute();
  for (const row of rows) {
    const held = slaPolicyOfRow(row);
    if (!held) continue;
    const { warnPercent: _legacy, ...policy } = held;
    const next: SlaPolicy = {
      ...policy,
      warnBefore: warnBefore[row.priority as Priority],
    };
    await connection.query
      .updateTable('tickets')
      .set({
        slaPolicy: JSON.stringify(next),
        slaWarnAt: slaSchedule(next, slaRecordOf(row)).slaWarnAt,
      })
      .where('id', '=', str(row.id))
      .execute();
  }
}

export interface ServiceOption {
  id: string;
  name: string;
  isDefault: boolean;
  companyServiceId: string | null;
  startDate: string | null;
  endDate: string | null;
  termStatus: ServiceTermStatus | null;
}

interface CompanyTerms {
  terms: {
    id: string;
    serviceId: string;
    startDate: string;
    endDate: string;
    status: ServiceTermStatus;
  }[];
  services: Map<string, Row>;
  defaultService: Row | undefined;
}

async function companyTerms(
  connection: DatabaseConnection,
  companyId: string,
  today: string,
): Promise<CompanyTerms> {
  const rows = await connection.query
    .selectFrom('companyServices')
    .select(['id', 'serviceId', 'startDate', 'endDate'])
    .where('companyId', '=', companyId)
    .execute();
  const expiringDays = await serviceExpiringDays(connection);
  const terms = rows.map((row) => {
    const startDate = str(row.startDate).slice(0, 10);
    const endDate = str(row.endDate).slice(0, 10);
    return {
      id: str(row.id),
      serviceId: str(row.serviceId),
      startDate,
      endDate,
      status: serviceTermStatus({ startDate, endDate }, today, expiringDays),
    };
  });
  const serviceRows = await connection.repository('services').findMany({
    filter: (f) =>
      f.or([
        f.boolean('isDefault').isTrue(),
        ...unique(terms.map((term) => term.serviceId)).map((id) =>
          f.string('id').eq(id),
        ),
      ]),
  });
  const services = new Map(serviceRows.map((row) => [str(row.id), row]));
  return {
    terms,
    services,
    defaultService: serviceRows.find((row) => Boolean(row.isDefault)),
  };
}

const isActiveTerm = (status: ServiceTermStatus) =>
  status === 'active' || status === 'expiring';

/** The company's active services, then the catalog default: what a ticket of that company may use. */
export async function serviceOptionsOf(
  connection: DatabaseConnection,
  companyId: string,
  today: string = localDate(),
): Promise<ServiceOption[]> {
  const { terms, services, defaultService } = await companyTerms(
    connection,
    companyId,
    today,
  );
  // One option per service: a service held under overlapping terms is offered once, with the term that runs
  // longest, and the default service is not offered again when the company holds it under a term.
  const latest = new Map<string, (typeof terms)[number]>();
  for (const term of terms) {
    if (!isActiveTerm(term.status) || !services.has(term.serviceId)) continue;
    const held = latest.get(term.serviceId);
    if (!held || term.endDate > held.endDate) latest.set(term.serviceId, term);
  }
  const defaultId = defaultService ? str(defaultService.id) : null;
  const options: ServiceOption[] = [...latest.values()]
    .sort((a, b) => a.endDate.localeCompare(b.endDate))
    .map((term) => ({
      id: term.serviceId,
      name: str(services.get(term.serviceId)?.name),
      isDefault: term.serviceId === defaultId,
      companyServiceId: term.id,
      startDate: term.startDate,
      endDate: term.endDate,
      termStatus: term.status,
    }));
  if (defaultService && !latest.has(str(defaultService.id)))
    options.push({
      id: str(defaultService.id),
      name: str(defaultService.name),
      isDefault: true,
      companyServiceId: null,
      startDate: null,
      endDate: null,
      termStatus: null,
    });
  return options;
}

/**
 * The service a new ticket of the company gets: the one it holds today, the catalog default when it holds none. Saving
 * a term refuses a second service at the same time; a company that held two before that rule takes the one running
 * longest.
 */
export async function matchService(
  connection: DatabaseConnection,
  companyId: string,
  today: string = localDate(),
): Promise<Row> {
  const { terms, services, defaultService } = await companyTerms(
    connection,
    companyId,
    today,
  );
  const held = terms
    .filter((term) => isActiveTerm(term.status) && services.has(term.serviceId))
    .sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
  if (held) return services.get(held.serviceId)!;
  if (!defaultService)
    throw new ApiError({
      status: 'FAILED_PRECONDITION',
      reason: 'DEFAULT_SERVICE_REQUIRED',
      domain: SUPPORT_DOMAIN,
      message: 'The service catalog has no default service.',
    });
  return defaultService;
}

/** The ticket's service as the detail shows it: which of the company's terms it follows, and where that term is. */
async function serviceOfTicket(
  connection: DatabaseConnection,
  ticket: Row,
  today: string,
): Promise<ServiceOption | null> {
  const { terms, services } = await companyTerms(
    connection,
    str(ticket.companyId),
    today,
  );
  const serviceId = str(ticket.serviceId);
  let service = services.get(serviceId);
  if (!service) {
    const rows = await byIds(
      connection,
      'services',
      ['id', 'name', 'isDefault'],
      [serviceId],
    );
    service = rows.get(serviceId);
  }
  if (!service) return null;
  const own = terms
    .filter((term) => term.serviceId === serviceId)
    .sort(
      (a, b) =>
        Number(isActiveTerm(b.status)) - Number(isActiveTerm(a.status)) ||
        b.endDate.localeCompare(a.endDate),
    )[0];
  return {
    id: serviceId,
    name: str(service.name),
    isDefault: !own,
    companyServiceId: own?.id ?? null,
    startDate: own?.startDate ?? null,
    endDate: own?.endDate ?? null,
    termStatus: own?.status ?? null,
  };
}

// Creating a ticket.

/**
 * The next number of a counter (`supportCounters`), taken inside the creating transaction so a rollback gives it back.
 * A conditional increment: a concurrent taker makes this one read again.
 */
export async function allocateNumber(
  connection: DatabaseConnection,
  key: string,
  first: number = FIRST_TICKET_NUMBER,
): Promise<number> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const row = await connection.query
      .selectFrom('supportCounters')
      .select('value')
      .where('key', '=', key)
      .executeTakeFirst();
    if (!row) {
      // Seeded on install; recreated here if it went missing. A savepoint keeps a concurrent insert from
      // aborting the surrounding transaction.
      try {
        await connection.transaction(async (nested) => {
          await nested.query
            .insertInto('supportCounters')
            .values({ key, value: first - 1 })
            .execute();
        });
      } catch {
        // Another request created it; read it again.
      }
      continue;
    }
    const current = Number(row.value);
    const result = await connection.query
      .updateTable('supportCounters')
      .set({ value: current + 1 })
      .where('key', '=', key)
      .where('value', '=', current)
      .execute();
    if (Number(result.updatedCount ?? 0) > 0) return current + 1;
  }
  throw new Error(`Could not allocate a number from ${key}.`);
}

/** The numbered records and the counters their numbers come from. */
const NUMBER_COUNTERS: readonly {
  readonly key: string;
  readonly table: string;
}[] = [
  { key: TICKET_NUMBER_COUNTER, table: 'tickets' },
  { key: 'taskNumber', table: 'tasks' },
  { key: 'approvalNumber', table: 'approvals' },
];

/**
 * Starts numbering over from 1 for each kind of record none is left of, as after the demo dataset is removed from an
 * application that had nothing else. A kind with records left keeps counting, so no number is given out twice.
 */
export async function restartEmptyNumbering(
  connection: DatabaseConnection,
): Promise<void> {
  for (const { key, table } of NUMBER_COUNTERS) {
    const any = await connection.query
      .selectFrom(table)
      .select('id')
      .limit(1)
      .executeTakeFirst();
    if (any) continue;
    await connection.query
      .updateTable('supportCounters')
      .set({ value: 0 })
      .where('key', '=', key)
      .execute();
  }
}

/** The next ticket number. */
export function allocateTicketNumber(
  connection: DatabaseConnection,
): Promise<number> {
  return allocateNumber(connection, TICKET_NUMBER_COUNTER);
}

export interface NewTicket {
  title: string;
  description: string | null;
  companyId: string;
  contactId: string;
  priority: Priority;
  tagIds: readonly string[];
  ownerId: string | null;
  /** `portal` when the customer submitted it; `manual` by default. */
  source?:
    | 'manual'
    | 'portal'
    | 'email'
    | 'api'
    | 'feishu'
    | 'slack'
    | 'whatsapp'
    | 'discord'
    | 'teams'
    | 'wechat'
    | 'form';
  /** The API caller's own reference to it, unique within the company. */
  externalId?: string | null;
  /** How far the problem reaches, as the customer said in the portal. */
  impact?: TicketImpact | null;
}

export interface TimelineEntryValues {
  ticketId: string;
  at: Date;
  type: 'customerMessage' | 'reply' | 'note' | 'activity';
  actorType: 'person' | 'agent' | 'system' | 'customer';
  actorId: string | null;
  content?: string | null;
  action?: string | null;
  changes?: readonly { field: string; from: unknown; to: unknown }[] | null;
  customerVisible?: boolean;
  /** The writer's own unattached uploads to send with it (`attachFiles`): a refusal fails the whole write. */
  fileIds?: readonly string[];
  /**
   * Whose uploads `fileIds` are when they are not the writer's own: an API access's service account, which uploads for
   * the customer it writes as.
   */
  filesUploadedById?: string | null;
  /** The agent's run behind a change a person accepted from it. */
  agentRunId?: string | null;
  agentExecutionId?: string | null;
  /**
   * False when a customer's message is written as it was, not as it arrives: the demo's story, whose agent runs are
   * recorded with it. Then nothing prepared for the customer is set aside and no reply is queued.
   */
  askAgents?: boolean;
}

/**
 * What only says who owns or takes part in a ticket, and its creation, whose colleague the ticket names already as
 * who entered it: writing these is no work on the ticket.
 */
const MEMBERSHIP_ACTIONS = new Set([
  'created',
  'assigned',
  'ownerChanged',
  'participantsChanged',
]);

/**
 * Keeps a ticket's participants to who worked on it. A colleague who works on a ticket they do not own becomes one
 * of its participants, so the ticket says who worked on it now that every agent may handle every ticket (a
 * channel's service account, which writes what came through the channel, is no colleague); a
 * participant who becomes its owner is its owner only. Changing who owns or takes part in it is no work on it.
 */
async function keepParticipants(
  connection: DatabaseConnection,
  entry: TimelineEntryValues,
): Promise<void> {
  const owner = entry.changes?.find((change) => change.field === 'ownerId')?.to;
  if (typeof owner === 'string' && owner)
    await connection.query
      .deleteFrom('ticketParticipants')
      .where('ticketId', '=', entry.ticketId)
      .where('userId', '=', owner)
      .execute();
  const actorId = entry.actorId;
  if (
    entry.actorType !== 'person' ||
    !actorId ||
    MEMBERSHIP_ACTIONS.has(entry.action ?? '')
  )
    return;
  const ticket = await connection.query
    .selectFrom('tickets')
    .select(['ownerId', 'mergedIntoId'])
    .where('id', '=', entry.ticketId)
    .executeTakeFirst();
  // A ticket merged into another is worked on there: merging it, and what closes it, makes nobody take part in it.
  if (!ticket || ticket.mergedIntoId || ticket.ownerId === actorId) return;
  // A channel's service account writes what came through it: it is no colleague.
  if (await isServiceAccount(connection, actorId)) return;
  const already = await connection.query
    .selectFrom('ticketParticipants')
    .select('id')
    .where('ticketId', '=', entry.ticketId)
    .where('userId', '=', actorId)
    .executeTakeFirst();
  if (already) return;
  await connection.query
    .insertInto('ticketParticipants')
    .values({
      id: randomUUID(),
      ticketId: entry.ticketId,
      userId: actorId,
      createdAt: entry.at,
    })
    .execute();
}

/**
 * A ticket merged into another is worked on there: nothing of it changes any more, its status, owner, priority,
 * tags, participants, tasks or approvals. Only a note may still be written on it.
 */
export const ticketMerged = (): ApiError =>
  new ApiError({
    status: 'FAILED_PRECONDITION',
    domain: 'support',
    reason: 'TICKET_MERGED',
    message: 'This ticket was merged into another: change that one instead.',
  });

/**
 * The ticket merged into this one that the customer last wrote on, if their latest message before `beforeEntryId` came
 * that way (`repliedOnNumber`): a reply then goes back where they wrote, its mail in that ticket's subject and its chat
 * message to that ticket's group. Null when they last wrote on this ticket itself.
 */
export async function repliedVia(
  connection: DatabaseConnection,
  ticketId: string,
  beforeEntryId?: string | null,
): Promise<Row | null> {
  // A reply whose way a colleague chose goes that way: through this ticket's own channels, or a merged ticket's.
  if (beforeEntryId) {
    const reply = await connection.query
      .selectFrom('ticketEntries')
      .select('changes')
      .where('id', '=', beforeEntryId)
      .executeTakeFirst();
    const chosen = parseJson<readonly { field?: unknown; to?: unknown }[]>(
      reply?.changes,
    )?.find((change) => change.field === 'replyThroughId')?.to;
    if (typeof chosen === 'string')
      return chosen === ticketId
        ? null
        : ((await connection
            .repository('tickets')
            .findOne({ filter: { id: chosen, mergedIntoId: ticketId } })) ??
            null);
  }
  let query = connection.query
    .selectFrom('ticketEntries')
    .select('changes')
    .where('ticketId', '=', ticketId)
    .where('type', '=', 'customerMessage');
  if (beforeEntryId) query = query.where('id', '<', beforeEntryId);
  const latest = await query.orderBy('id', 'desc').executeTakeFirst();
  const number = parseJson<readonly { field?: unknown; to?: unknown }[]>(
    latest?.changes,
  )?.find((change) => change.field === 'repliedOnNumber')?.to;
  if (typeof number !== 'number') return null;
  return (
    (await connection
      .repository('tickets')
      .findOne({ filter: { number, mergedIntoId: ticketId } })) ?? null
  );
}

/**
 * The number of the ticket each of these was merged into, by the merged ticket's id: a picker offers such a ticket and
 * says where it went, and it cannot be chosen. Tickets not merged are left out.
 */
export async function mergedIntoNumbers(
  connection: DatabaseConnection,
  rows: readonly Row[],
): Promise<Map<string, number>> {
  const targets = [
    ...new Set(
      rows.flatMap((row) => (row.mergedIntoId ? [str(row.mergedIntoId)] : [])),
    ),
  ];
  if (!targets.length) return new Map();
  const numbers = new Map(
    (
      await connection.query
        .selectFrom('tickets')
        .select(['id', 'number'])
        .where('id', 'in', targets)
        .execute()
    ).map((row) => [str(row.id), Number(row.number)]),
  );
  return new Map(
    rows.flatMap((row) => {
      const number = row.mergedIntoId
        ? numbers.get(str(row.mergedIntoId))
        : undefined;
      return number === undefined ? [] : [[str(row.id), number] as const];
    }),
  );
}

export async function appendEntry(
  connection: DatabaseConnection,
  entry: TimelineEntryValues,
): Promise<Row> {
  const { record } = await connection.repository('ticketEntries').createOne({
    values: {
      id: sortableId(),
      ticketId: entry.ticketId,
      at: entry.at,
      type: entry.type,
      actorType: entry.actorType,
      actorId: entry.actorId,
      content: entry.content ?? null,
      action: entry.action ?? null,
      changes: entry.changes ? entry.changes.map((c) => ({ ...c })) : null,
      customerVisible: entry.customerVisible ?? false,
      agentRunId: entry.agentRunId ?? null,
      agentExecutionId: entry.agentExecutionId ?? null,
    },
  });
  await keepParticipants(connection, entry);
  const fileCount = entry.fileIds?.length
    ? await attachFiles(connection, {
        fileIds: entry.fileIds,
        ownerType: 'ticketEntry',
        ownerId: str(record.id),
        actorId: str(entry.filesUploadedById ?? entry.actorId),
      })
    : 0;
  // Tells the new owner, or the owner and participants of a customer's message; never fails the write.
  await noticeSafely(connection, 'ticketEntry', (savepoint) =>
    ticketEntryNotices(savepoint, { ...entry, id: str(record.id), fileCount }),
  );
  await emitTicketWebhooks(connection, {
    ticketId: entry.ticketId,
    at: entry.at,
    type: entry.type,
    entryId: str(record.id),
    action: entry.action ?? null,
    changes: entry.changes ?? null,
    customerVisible: entry.customerVisible ?? false,
  });
  if (entry.type === 'customerMessage' && entry.askAgents !== false)
    await reconsiderAfterCustomerMessage(connection, entry.ticketId, entry.at);
  // What the customer sees moved: the portal lists by it. It is not an edit, so the version stays.
  if (entry.customerVisible)
    await connection.repository('tickets').updateMany({
      filter: { id: entry.ticketId },
      values: { customerActivityAt: entry.at },
    });
  return record;
}

/** How a ticket is created besides its fields: the demo dataset (server/support/demo) dates it and skips assignment. */
export interface CreateTicketOptions {
  /** When it is created; now by default. The runtime's clock should agree. */
  readonly now?: Date;
  /** Whether the assignment rules may give an ownerless ticket an owner; true by default. */
  readonly autoAssign?: boolean;
  /** The configured service of a support mailbox; otherwise use the company's matching service. */
  readonly serviceId?: string | null;
  /** Whether the agents take it up; true by default. The demo dataset's story has happened already. */
  readonly agents?: boolean;
  /**
   * Whether it is posted to the team chat channels the channel notification rules name; true by default. The demo
   * dataset's tickets are not news to anyone (server/support/channel-notifications.ts).
   */
  readonly channelNotifications?: boolean;
  /**
   * Who the timeline says created it, when that is not whoever the lifecycle acts as: a channel's service account
   * creates a ticket from a customer's mail or message, yet the customer asked for it (`id` their account, if any), or
   * the person who made it a ticket by hand. By default the actor, as a customer from the portal and a person otherwise.
   */
  readonly createdBy?: {
    readonly type: 'customer' | 'person';
    readonly id: string | null;
  };
}

/** Creates a manually entered ticket through the lifecycle, with its tags and its `created` timeline entry. */
export async function createTicket(
  connection: DatabaseConnection,
  runtime: LifecycleRuntime,
  input: NewTicket,
  actorId: string,
  options: CreateTicketOptions = {},
): Promise<{ id: string; number: number }> {
  const now = options.now ?? new Date();
  const [service, initial, number] = [
    options.serviceId
      ? await connection
          .repository('services')
          .findOne({ filter: { id: options.serviceId, enabled: true } })
          .then((service) => {
            if (!service) throw new Error('MAIL_SERVICE_UNAVAILABLE');
            return service;
          })
      : await matchService(connection, input.companyId),
    await connection
      .repository('ticketSubstatuses')
      .findOne({ filter: { status: 'open', isDefault: true } }),
    await allocateTicketNumber(connection),
  ];
  if (!initial) throw new Error('No default pending sub-status exists.');
  const policy = slaPolicyFor(service, input.priority);
  const id = randomUUID();
  const schedule = slaSchedule(policy, {
    status: 'open',
    createdAt: now,
    firstRespondedAt: null,
    nextResponseStartedAt: null,
    pausedMinutes: 0,
    pausedAt: null,
    completedAt: null,
    slaBreached: false,
  });
  await runtime.create(
    TICKET_LIFECYCLE,
    {
      id,
      number,
      title: input.title,
      description: input.description,
      companyId: input.companyId,
      contactId: input.contactId,
      serviceId: str(service.id),
      source: input.source ?? 'manual',
      externalId: input.externalId ?? null,
      impact: input.impact ?? null,
      priority: input.priority,
      ownerId: input.ownerId,
      createdById: actorId,
      substatusId: str(initial.id),
      slaPolicy: policy,
      pausedMinutes: 0,
      slaBreached: false,
      ...schedule,
      customerActivityAt: now,
      createdAt: now,
      updatedAt: now,
    },
    { actor: { id: actorId }, transaction: connection },
  );
  for (const tagId of unique(input.tagIds))
    await connection.query
      .insertInto('ticketTags')
      .values({ id: randomUUID(), ticketId: id, tagId, createdAt: now })
      .execute();
  await appendEntry(connection, {
    ticketId: id,
    at: now,
    type: 'activity',
    actorType:
      options.createdBy?.type ??
      (input.source === 'portal' ? 'customer' : 'person'),
    actorId: options.createdBy ? options.createdBy.id : actorId,
    action: 'created',
    changes: [
      { field: 'status', from: null, to: 'open' },
      { field: 'substatusId', from: null, to: str(initial.id) },
      ...(input.ownerId
        ? [{ field: 'ownerId', from: null, to: input.ownerId }]
        : []),
      ...(input.tagIds.length
        ? [{ field: 'tagIds', from: [], to: unique(input.tagIds) }]
        : []),
    ],
  });
  // Nobody chosen: the assignment rules may give it an owner (the `assignment` preset).
  if (!input.ownerId && options.autoAssign !== false)
    await autoAssign(connection, id, {
      serviceId: str(service.id),
      tagIds: unique(input.tagIds),
      source: input.source ?? 'manual',
      priority: input.priority,
      at: now,
    });
  if (options.agents !== false)
    await queueTicketAgentRuns(connection, id, now, input.source ?? 'manual');
  // Posted to the team's chat channels once the ticket is committed; a failure there never reaches the ticket.
  if (options.channelNotifications !== false)
    announceTicketCreated(connection, id);
  return { id, number };
}

/**
 * Writes fields of a ticket that are not its status, on the condition that nobody — no person, no transition —
 * changed it since `version` was read, and moves the version on so a transition decided on the old one is refused.
 */
export async function updateTicketIf(
  connection: DatabaseConnection,
  id: string,
  version: number,
  values: Record<string, unknown>,
): Promise<boolean> {
  const result = await connection.repository('tickets').updateMany({
    filter: { id, lifecycleVersion: version },
    values: { ...values, lifecycleVersion: version + 1 },
  });
  return result.updatedCount > 0;
}

/** Wakes the scheduled tickets whose time has come. Each wake is its own transition, keyed so a rerun replays. */
export async function wakeDueTickets(
  connection: DatabaseConnection,
  runtime: LifecycleRuntime,
  now: Date = new Date(),
  onError?: (error: unknown, ticketId: string) => void,
): Promise<number> {
  const due = await connection.repository('tickets').findMany({
    filter: (f) =>
      f.and([
        f.string('status').eq('paused'),
        f.date('pausedUntil').notEmpty(),
        f.date('pausedUntil').notAfter(now),
      ]),
    sort: (s) => [s.field('pausedUntil').asc(), s.field('id').asc()],
    limit: 100,
  });
  let woken = 0;
  for (const ticket of due) {
    try {
      await runtime.fire(TICKET_LIFECYCLE, str(ticket.id), 'wake', {
        actor: SYSTEM_ACTOR,
        requestId: `wake:${str(ticket.id)}:${Number(ticket.lifecycleVersion)}`,
      });
      woken += 1;
    } catch (error) {
      onError?.(error, str(ticket.id));
    }
  }
  return woken;
}

/** The reopen window in days, as currently configured. */
export async function reopenWithinDays(
  runtime: LifecycleRuntime,
  ticket: Row | null,
): Promise<number> {
  const parameters = (await runtime.resolveParameters(TICKET_LIFECYCLE, {
    record: ticket as never,
    transactionHandle: undefined,
    purpose: 'preview',
  })) as { reopenWithinDays?: number };
  return Number(parameters.reopenWithinDays ?? REOPEN_WINDOW_DEFAULT);
}

// Read models.

export interface TicketSummaryView {
  id: string;
  number: number;
  title: string;
  status: TicketState;
  substatus: SubstatusView | null;
  priority: Priority;
  source:
    | 'manual'
    | 'portal'
    | 'email'
    | 'api'
    | 'feishu'
    | 'slack'
    | 'whatsapp'
    | 'discord'
    | 'teams'
    | 'wechat'
    | 'form';
  company: CompanyRef | null;
  contact: Named | null;
  serviceId: string;
  ownerId: string | null;
  owner: Named | null;
  participantIds: string[];
  tags: TagRef[];
  awaitingReply: boolean;
  hasOpenWork: boolean;
  channelPlace: string | null;
  sla: {
    status: SlaView['status'];
    dueAt: string | null;
    warnAt: string | null;
    kind: 'firstResponse' | 'nextResponse' | 'resolution' | null;
    remainingMinutes: number | null;
  };
  createdAt: string;
  updatedAt: string;
}

/** List rows, with a fixed number of queries whatever the page size. */
export async function ticketSummaries(
  connection: DatabaseConnection,
  rows: readonly Row[],
  now: Date = new Date(),
): Promise<TicketSummaryView[]> {
  return (await summarizeTickets(connection, rows, now)).views;
}

/**
 * The summaries, with the company and contact rows they were made from; a detail asks for the further fields it
 * shows (`more`) so it does not read the same rows again.
 */
async function summarizeTickets(
  connection: DatabaseConnection,
  rows: readonly Row[],
  now: Date,
  more: { companies?: readonly string[]; contacts?: readonly string[] } = {},
) {
  const ids = rows.map((row) => str(row.id));
  const [
    companies,
    contacts,
    substatuses,
    tags,
    participants,
    owners,
    work,
    places,
  ] = await Promise.all([
    byIds(
      connection,
      'companies',
      ['id', 'name', 'shortName', 'logoFileId', ...(more.companies ?? [])],
      rows.map((r) => r.companyId),
    ),
    byIds(
      connection,
      'contacts',
      ['id', 'name', ...(more.contacts ?? [])],
      rows.map((r) => r.contactId),
    ),
    substatusesById(
      connection,
      rows.map((r) => r.substatusId),
    ),
    tagsOf(connection, ids),
    participantsOf(connection, ids),
    userNames(
      connection,
      rows.map((r) => r.ownerId),
    ),
    ticketsWithOpenWork(connection, ids),
    channelPlaces(connection, ids),
  ]);
  const named = (map: Map<string, Row>, id: unknown): Named | null => {
    const row = map.get(str(id));
    return row ? { id: str(row.id), name: str(row.name) } : null;
  };
  const logos = await companyLogos(connection, [...companies.values()]);
  const views: TicketSummaryView[] = rows.map((row) => {
    const id = str(row.id);
    const ownerId = text(row.ownerId);
    return {
      id,
      number: Number(row.number),
      title: str(row.title),
      status: str(row.status) as TicketState,
      substatus: substatuses.get(str(row.substatusId)) ?? null,
      priority: str(row.priority) as Priority,
      source:
        row.source === 'email' ||
        row.source === 'portal' ||
        row.source === 'api' ||
        row.source === 'feishu' ||
        row.source === 'slack' ||
        row.source === 'whatsapp' ||
        row.source === 'discord' ||
        row.source === 'teams' ||
        row.source === 'wechat' ||
        row.source === 'form'
          ? row.source
          : 'manual',
      company: companyRef(companies.get(str(row.companyId)), logos),
      contact: named(contacts, row.contactId),
      serviceId: str(row.serviceId),
      ownerId,
      owner: ownerId ? (owners.get(ownerId) ?? null) : null,
      participantIds: participants.get(id) ?? [],
      tags: tags.get(id) ?? [],
      awaitingReply:
        row.status !== 'done' &&
        (!row.firstRespondedAt || Boolean(row.nextResponseStartedAt)),
      hasOpenWork: row.status !== 'done' && work.has(id),
      channelPlace: places.get(id) ?? null,
      sla: summarySla(row, now),
      createdAt: iso(row.createdAt) ?? '',
      updatedAt: iso(row.updatedAt) ?? '',
    };
  });
  return { views, companies, contacts };
}

/**
 * Where in its channel each of these tickets came from, for its mark to say under the pointer: the chat group its
 * thread is in, by the name the channel gives it, or the support mailbox its mail goes through, a web form's request
 * included. A fixed number of reads whatever the tickets.
 */
async function channelPlaces(
  connection: DatabaseConnection,
  ids: readonly string[],
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const [chats, mails] = await Promise.all([
    connection.query
      .selectFrom('messagingThreads')
      .select(['subjectId as ticketId', 'platform as provider', 'chatId'])
      .where('subjectType', '=', 'ticket')
      .where('subjectId', 'in', [...ids])
      .execute(),
    connection.query
      .selectFrom('supportMailThreads')
      .innerJoin(
        'supportMailboxes',
        'supportMailboxes.id',
        'supportMailThreads.mailboxId',
      )
      .select([
        'supportMailThreads.ticketId as ticketId',
        'supportMailboxes.address as address',
      ])
      .where('supportMailThreads.ticketId', 'in', [...ids])
      .execute(),
  ]);
  const chatIds = [...new Set(chats.map((row) => str(row.chatId)))];
  const groups = chatIds.length
    ? await connection.query
        .selectFrom('messagingChats')
        .select(['platform as provider', 'chatId', 'name'])
        .where('chatId', 'in', chatIds)
        .execute()
    : [];
  const key = (provider: unknown, chatId: unknown) =>
    `${str(provider)}\n${str(chatId)}`;
  const groupNames = new Map(
    groups
      .filter((row) => row.name)
      .map((row) => [key(row.provider, row.chatId), str(row.name)]),
  );
  const places = new Map<string, string>();
  for (const row of mails) places.set(str(row.ticketId), str(row.address));
  // A chat ticket's group before any mailbox, as its channel is the chat.
  for (const row of chats) {
    const name = groupNames.get(key(row.provider, row.chatId));
    if (name) places.set(str(row.ticketId), name);
  }
  return places;
}

/** Which of these tickets have a linked task to do or an approval being decided. */
async function ticketsWithOpenWork(
  connection: DatabaseConnection,
  ids: readonly string[],
): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const [tasks, approvals] = await Promise.all([
    connection.query
      .selectFrom('ticketTaskLinks')
      .innerJoin('tasks', 'tasks.id', 'ticketTaskLinks.taskId')
      .select('ticketTaskLinks.ticketId as ticketId')
      .where('ticketTaskLinks.ticketId', 'in', [...ids])
      .where('tasks.status', '=', 'todo')
      .execute(),
    connection.query
      .selectFrom('approvals')
      .select('ticketId')
      .where('ticketId', 'in', [...ids])
      .where('status', '=', 'open')
      .execute(),
  ]);
  return new Set([...tasks, ...approvals].map((row) => str(row.ticketId)));
}

function summarySla(row: Row, now: Date): TicketSummaryView['sla'] {
  const policy = slaPolicyOfRow(row);
  const due = toDate(row.slaDueAt);
  return {
    status: storedSlaStatus(
      {
        done: row.status === 'done',
        slaBreached: Boolean(row.slaBreached),
        slaDueAt: due,
        slaWarnAt: toDate(row.slaWarnAt),
        tracked: tracksAny(policy),
      },
      now,
    ),
    dueAt: iso(row.slaDueAt),
    warnAt: iso(row.slaWarnAt),
    kind:
      (
        [
          ['firstResponse', row.firstResponseDueAt],
          ['nextResponse', row.nextResponseDueAt],
          ['resolution', row.resolutionDueAt],
        ] as const
      ).find(([, at]) => toDate(at)?.getTime() === due?.getTime())?.[0] ?? null,
    remainingMinutes: policy && due ? remainingMinutes(now, due, policy) : null,
  };
}

export interface TicketDetailExtras {
  can: { handle: boolean; assign: boolean; claim: boolean; delete: boolean };
  /** Linked tasks the caller may view, or null without the tasks `view`. */
  taskCount: number | null;
  /** The ticket's approvals, or null without any approvals action. */
  approvalCount: number | null;
  available: unknown[];
  /** How many days a done ticket may reopen within; only a done ticket needs it. */
  reopenWithinDays?: number;
}

/** Reply transport follows the current thread association, including threads moved by a merge. */
export async function hasMailThread(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<boolean> {
  return connection
    .repository('supportMailThreads')
    .exists({ filter: { ticketId } });
}

export async function ticketDetail(
  connection: DatabaseConnection,
  row: Row,
  extras: TicketDetailExtras,
  now: Date = new Date(),
) {
  // The company and contact as the summary read them, with what the detail shows besides.
  const {
    views: [summary],
    companies: company,
    contacts: contact,
  } = await summarizeTickets(connection, [row], now, {
    companies: ['status'],
    contacts: ['email', 'phone', 'employed'],
  });
  const [service, people, mailLinked] = await Promise.all([
    serviceOfTicket(connection, row, localDate(now)),
    userNames(connection, [...summary.participantIds, row.createdById]),
    hasMailThread(connection, str(row.id)),
  ]);
  const companyRow = company.get(str(row.companyId));
  const contactRow = contact.get(str(row.contactId));
  const createdById = text(row.createdById);
  const status = str(row.status) as TicketState;
  const portalAudience = await portalAudienceOf(connection, row);
  // What the web form said, for a ticket made from it: shown over its description, as a mail's envelope is.
  const formRequest =
    row.source === 'form'
      ? await connection.query
          .selectFrom('supportFormRequests')
          .select(['name', 'email', 'company'])
          .where('ticketId', '=', str(row.id))
          .executeTakeFirst()
      : undefined;
  // Which system an API ticket came from: the access whose service account created it. A company may have several.
  const apiClient =
    row.source === 'api' && createdById
      ? await connection.query
          .selectFrom('supportApiClients')
          .select('name')
          .where('serviceUserId', '=', createdById)
          .executeTakeFirst()
      : undefined;
  return {
    form: formRequest
      ? {
          name: str(formRequest.name),
          email: str(formRequest.email),
          company: text(formRequest.company),
        }
      : null,
    apiClientName: apiClient ? str(apiClient.name) : null,
    portalVisible: portalAudience !== null,
    hasMailThread: mailLinked,
    replyChannelOff: await replyChannelOff(connection, row),
    mergedIntoId: text(row.mergedIntoId),
    // Where a reply goes back to, when the customer last wrote on a ticket merged into this one.
    replyVia: await (async () => {
      const via = await repliedVia(connection, str(row.id));
      return via
        ? {
            id: str(via.id),
            number: Number(via.number),
            source: str(via.source),
          }
        : null;
    })(),
    // The tickets merged into this one keep what was said on them: named here so they are a click away.
    mergedFrom: (
      await connection.query
        .selectFrom('tickets')
        .select(['id', 'number', 'title', 'source'])
        .where('mergedIntoId', '=', str(row.id))
        .orderBy('number', 'asc')
        .execute()
    ).map((one) => ({
      id: str(one.id),
      number: Number(one.number),
      title: str(one.title),
      source: str(one.source),
    })),
    externalId: text(row.externalId),
    portalAudience,
    ...summary,
    description: text(row.description),
    company: companyRow
      ? {
          id: str(companyRow.id),
          name: str(companyRow.name),
          shortName: text(companyRow.shortName),
          logo: summary.company?.logo ?? null,
          status:
            companyRow.status === 'inactive'
              ? ('inactive' as const)
              : ('active' as const),
        }
      : null,
    contact: contactRow
      ? {
          id: str(contactRow.id),
          name: str(contactRow.name),
          email: text(contactRow.email),
          phone: text(contactRow.phone),
          employed: Boolean(contactRow.employed),
        }
      : null,
    service,
    impact: (TICKET_IMPACTS as readonly unknown[]).includes(row.impact)
      ? (row.impact as TicketImpact)
      : null,
    participants: summary.participantIds.map(
      (id) => people.get(id) ?? { id, name: id },
    ),
    createdBy: createdById ? (people.get(createdById) ?? null) : null,
    pausedUntil: iso(row.pausedUntil),
    completedAt: iso(row.completedAt),
    reopenUntil:
      status === 'done'
        ? (reopenUntil(
            row.completedAt,
            extras.reopenWithinDays ?? REOPEN_WINDOW_DEFAULT,
          )?.toISOString() ?? null)
        : null,
    statusChangedAt: iso(row.statusChangedAt) ?? '',
    sla: slaView(
      slaPolicyOfRow(row),
      slaRecordOf(row),
      now,
      await nextResponseRoundsOf(connection, str(row.id)),
    ),
    version: Number(row.lifecycleVersion ?? 0),
    taskCount: extras.taskCount,
    approvalCount: extras.approvalCount,
    descriptionFiles:
      (await filesOf(connection, 'ticket', [str(row.id)])).get(str(row.id)) ??
      [],
    available: extras.available,
    can: extras.can,
  };
}

export type TicketDetailView = Awaited<ReturnType<typeof ticketDetail>>;

/**
 * Who sees this ticket's replies in the customer portal: its contact (`contact`), its company's contacts who sign
 * in (`company`, when the company shares tickets), or nobody (null) — a ticket entered by hand stays internal.
 */
export async function portalAudienceOf(
  connection: DatabaseConnection,
  ticket: Row,
): Promise<'contact' | 'company' | null> {
  if (ticket.source !== 'portal') return null;
  const company = await connection.query
    .selectFrom('companies')
    .select(['status', 'shareTickets'])
    .where('id', '=', str(ticket.companyId))
    .executeTakeFirst();
  if (!company || company.status !== 'active') return null;
  const admitted = (
    query: ReturnType<DatabaseConnection['query']['selectFrom']>,
  ) =>
    query
      .select('id')
      .where('portalAccess', '=', true)
      .where('employed', '=', true)
      .where('userId', 'is not', null)
      .executeTakeFirst();
  if (company.shareTickets)
    return (await admitted(
      connection.query
        .selectFrom('contacts')
        .where('companyId', '=', str(ticket.companyId)),
    ))
      ? 'company'
      : null;
  return (await admitted(
    connection.query
      .selectFrom('contacts')
      .where('id', '=', str(ticket.contactId)),
  ))
    ? 'contact'
    : null;
}

export interface EntryView {
  id: string;
  ticketId: string;
  at: string;
  type: string;
  actorType: string;
  actorId: string | null;
  actor: Named | null;
  content: string | null;
  action: string | null;
  changes: { field: string; from: unknown; to: unknown }[] | null;
  customerVisible: boolean;
  /** When its author last corrected it; only a note can change. */
  editedAt: string | null;
  /** When an internal note was deleted, and by whom: its words and files are gone, its place on the timeline stays. */
  deletedAt: string | null;
  deletedBy: Named | null;
  /** Whether an agent run is behind it: the agent's own change or note, or a reply a person sent from its draft. */
  viaAgent: boolean;
  /** What that run was doing, which names the agent's own entries. */
  agentCapability: string | null;
  /**
   * For a reply the automatic reply sent by itself: `open` while a colleague may still mark it wrong, `flagged` once
   * one has; null for any other entry, and for one followed by the customer asking for a person, which already counts
   * against it.
   */
  agentFlag: 'open' | 'flagged' | null;
  files: FileView[];
  /** A customer message's channel: by mail, a group or chat, the portal or the API; null when unknown. */
  channel: string | null;
}

/** The chat channels whose messages are matched to entries in `messagingInbound`. */
const ENTRY_CHAT_PROVIDERS: ReadonlySet<string> = new Set([
  'feishu',
  'slack',
  'whatsapp',
  'discord',
  'teams',
  'wechat',
]);

/**
 * Where each customer message came from: mail and chat messages are matched to the entries they became; the rest came
 * through the ticket's own channel when that is the portal or the API. A form ticket's words are its description, not
 * an entry (`form` on the ticket says what the form said).
 */
async function customerMessageChannels(
  connection: DatabaseConnection,
  rows: readonly Row[],
): Promise<Map<string, string>> {
  const channels = new Map<string, string>();
  const messages = rows.filter((row) => row.type === 'customerMessage');
  if (!messages.length) return channels;
  const entryIds = messages.map((row) => str(row.id));
  const ticketIds = [...new Set(messages.map((row) => str(row.ticketId)))];
  const [mail, chats, tickets] = await Promise.all([
    connection.query
      .selectFrom('supportMailMessages')
      .select('entryId')
      .where('entryId', 'in', entryIds)
      .execute(),
    connection.query
      .selectFrom('messagingInbound')
      .select(['resultId as entryId', 'platform as provider'])
      .where('subjectType', '=', 'ticket')
      .where('resultId', 'in', entryIds)
      .execute(),
    connection.query
      .selectFrom('tickets')
      .select(['id', 'source'])
      .where('id', 'in', ticketIds)
      .execute(),
  ]);
  for (const row of mail) channels.set(str(row.entryId), 'email');
  for (const row of chats)
    if (ENTRY_CHAT_PROVIDERS.has(str(row.provider)))
      channels.set(str(row.entryId), str(row.provider));
  const sources = new Map(tickets.map((row) => [str(row.id), str(row.source)]));
  for (const row of messages) {
    const id = str(row.id);
    const source = sources.get(str(row.ticketId));
    if (
      !channels.has(id) &&
      row.actorType === 'customer' &&
      (source === 'portal' || source === 'api')
    )
      channels.set(id, source);
  }
  return channels;
}

export interface EntryRefs {
  users: Record<string, { name: string }>;
  tags: Record<string, { name: string; color: string }>;
  substatuses: Record<
    string,
    { key: string; name: string | null; status: TicketState }
  >;
  services: Record<string, { name: string }>;
  /** Tasks the entries name, by id, with the number they are known by; a deleted one is absent. */
  tasks: Record<string, { number: number }>;
}

const USER_FIELDS = new Set(['ownerId', 'participantIds']);
const TAG_FIELDS = new Set(['tagIds']);
const SUBSTATUS_FIELDS = new Set(['substatusId']);
const SERVICE_FIELDS = new Set(['serviceId']);
const TASK_FIELDS = new Set(['taskId']);

/**
 * The contacts behind customer portal accounts, by user id, as `{ id: contactId, name }`: a customer entry names the
 * contact, never the account.
 */
export async function customerContacts(
  connection: DatabaseConnection,
  userIds: readonly unknown[],
): Promise<Map<string, Named>> {
  const wanted = [
    ...new Set(
      userIds.filter((id): id is string => typeof id === 'string' && id !== ''),
    ),
  ];
  if (!wanted.length) return new Map();
  const rows = await connection.query
    .selectFrom('contacts')
    .select(['id', 'name', 'userId'])
    .where('userId', 'in', wanted)
    .execute();
  return new Map(
    rows.map((row) => [
      str(row.userId),
      { id: str(row.id), name: str(row.name) },
    ]),
  );
}

/** Timeline entries with their actors, and the names of every id their changes mention. */
export async function entryViews(
  connection: DatabaseConnection,
  rows: readonly Row[],
): Promise<{ entries: EntryView[]; refs: EntryRefs }> {
  const ids = {
    users: [] as unknown[],
    tags: [] as unknown[],
    substatuses: [] as unknown[],
    services: [] as unknown[],
    tasks: [] as unknown[],
  };
  const customerIds: unknown[] = [];
  // The paged timeline already joined provenance. Newly returned write results need only their missing run IDs.
  const missingRuns = await byIds(
    connection,
    'supportAgentRuns',
    ['id', 'trigger', 'authorizedById', 'capability'],
    rows
      .filter(
        (row) =>
          !('runTrigger' in row) && row.agentRunId && !row.agentExecutionId,
      )
      .map((row) => row.agentRunId),
  );
  const sourcedRows = rows.map((row) => {
    const run = missingRuns.get(str(row.agentRunId));
    return run
      ? {
          ...row,
          runTrigger: run.trigger,
          runAuthorizedById: run.authorizedById,
          runCapability: run.capability,
        }
      : row;
  });
  const parsed = sourcedRows.map((row) => {
    const changes = parseJson<{ field: string; from: unknown; to: unknown }[]>(
      row.changes,
    );
    if (row.actorType === 'person') ids.users.push(row.actorId);
    ids.users.push(row.runAuthorizedById);
    ids.users.push(row.deletedById);
    if (row.actorType === 'customer') customerIds.push(row.actorId);
    for (const change of changes ?? []) {
      const values = [change.from, change.to].flatMap((value): unknown[] =>
        Array.isArray(value) ? (value as unknown[]) : [value],
      );
      if (USER_FIELDS.has(change.field)) ids.users.push(...values);
      if (TAG_FIELDS.has(change.field)) ids.tags.push(...values);
      if (SUBSTATUS_FIELDS.has(change.field)) ids.substatuses.push(...values);
      if (SERVICE_FIELDS.has(change.field)) ids.services.push(...values);
      if (TASK_FIELDS.has(change.field)) ids.tasks.push(...values);
    }
    return { row, changes };
  });
  const customers = await customerContacts(connection, customerIds);
  const channels = await customerMessageChannels(connection, rows);
  // A reply the customer agent prepared: what it drafted, which a colleague sent as written or changed, and the name one
  // it sent by itself goes under.
  const replyRuns = await byIds(
    connection,
    'supportAgentRuns',
    ['id', 'result'],
    sourcedRows
      .filter((row) => row.type === 'reply' && row.runCapability === 'reply')
      .map((row) => row.agentRunId),
  );
  const agentName = sourcedRows.some(
    (row) =>
      row.type === 'reply' &&
      row.actorType === 'agent' &&
      row.runCapability === 'reply',
  )
    ? (await readSetting(connection, 'agent')).values.customerAgentName || null
    : null;
  // What became of each reply it sent by itself: still standing, or marked wrong by a colleague.
  const sentByItself = sourcedRows
    .filter(
      (row) =>
        row.type === 'reply' &&
        row.actorType === 'agent' &&
        row.runCapability === 'reply' &&
        row.agentRunId,
    )
    .map((row) => str(row.agentRunId));
  const flags = new Map<string, 'open' | 'flagged'>();
  if (sentByItself.length)
    for (const suggestion of await connection.query
      .selectFrom('supportAgentSuggestions')
      .select(['runId', 'status', 'decidedById'])
      .where('runId', 'in', sentByItself)
      .where('action', '=', 'customerReply')
      .execute()) {
      if (suggestion.status === 'sent')
        flags.set(str(suggestion.runId), 'open');
      else if (suggestion.status === 'rejected' && suggestion.decidedById)
        flags.set(str(suggestion.runId), 'flagged');
    }
  const [users, tags, substatuses, services, tasks, files] = await Promise.all([
    userNames(connection, ids.users),
    byIds(connection, 'tags', ['id', 'name', 'color'], ids.tags),
    substatusesById(connection, ids.substatuses),
    byIds(connection, 'services', ['id', 'name'], ids.services),
    byIds(connection, 'tasks', ['id', 'number'], ids.tasks),
    filesOf(
      connection,
      'ticketEntry',
      rows.map((row) => str(row.id)),
    ),
  ]);
  const entries = parsed.map(({ row, changes }) => {
    const actorId = text(row.actorId);
    return {
      id: str(row.id),
      ticketId: str(row.ticketId),
      at: iso(row.at) ?? '',
      type: str(row.type),
      actorType: str(row.actorType),
      actorId,
      actor:
        actorId && row.actorType === 'customer'
          ? (customers.get(actorId) ?? null)
          : actorId && row.actorType === 'person'
            ? (users.get(actorId) ?? null)
            : null,
      content: text(row.content),
      action: text(row.action),
      changes,
      customerVisible: Boolean(row.customerVisible),
      editedAt: iso(row.editedAt),
      deletedAt: iso(row.deletedAt),
      deletedBy: row.deletedById
        ? (users.get(str(row.deletedById)) ?? null)
        : null,
      viaAgent: Boolean(row.agentRunId),
      agentRunId: text(row.agentRunId),
      agentExecutionId: text(row.agentExecutionId),
      // What the run behind it was doing, so an agent's own entry can be named by it: triage, an investigation.
      agentCapability: row.agentExecutionId ? null : text(row.runCapability),
      agentFlag:
        row.type === 'reply' && row.actorType === 'agent'
          ? (flags.get(str(row.agentRunId)) ?? null)
          : null,
      // As the draft's suggestion was settled when it was sent (`settleDraftOnReply`): its words, or changed.
      agentEdited:
        row.actorType === 'person' && replyRuns.has(str(row.agentRunId))
          ? !sameDraftWords(
              str(
                parseJson<{ text?: unknown }>(
                  replyRuns.get(str(row.agentRunId))?.result,
                )?.text,
              ),
              str(row.content),
            )
          : false,
      agentName:
        row.type === 'reply' &&
        row.actorType === 'agent' &&
        row.runCapability === 'reply'
          ? agentName
          : null,
      trigger: row.agentExecutionId ? 'person' : text(row.runTrigger),
      authorizedBy: row.agentExecutionId
        ? (users.get(str(row.actorId)) ?? null)
        : (users.get(str(row.runAuthorizedById)) ?? null),
      files: files.get(str(row.id)) ?? [],
      channel: channels.get(str(row.id)) ?? null,
      original:
        typeof row.originalContent === 'string' && row.originalContent
          ? {
              content: row.originalContent,
              language: str(row.originalLanguage) || null,
            }
          : null,
    };
  });
  return {
    entries,
    refs: {
      users: Object.fromEntries(
        [...users].map(([id, u]) => [id, { name: u.name }]),
      ),
      tags: Object.fromEntries(
        [...tags].map(([id, t]) => [
          id,
          { name: str(t.name), color: str(t.color) },
        ]),
      ),
      substatuses: Object.fromEntries(
        [...substatuses].map(([id, s]) => [
          id,
          { key: s.key, name: s.name, status: s.status },
        ]),
      ),
      services: Object.fromEntries(
        [...services].map(([id, s]) => [id, { name: str(s.name) }]),
      ),
      tasks: Object.fromEntries(
        [...tasks].map(([id, task]) => [id, { number: Number(task.number) }]),
      ),
    },
  };
}
