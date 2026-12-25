import type { AuthEnv } from '@nocobase/app-plugin-authentication';
import type {
  AuthorizationContext,
  AuthorizationEnv,
} from '@nocobase/app-plugin-authorization/server';
import { ApiError } from '@nocobase/app-server/router';
import {
  actionAccess,
  AuthorizationDeniedError,
  type AuthorizationDecision,
} from '@nocobase/authorization/core';
import {
  isUniqueConstraintViolation,
  RepositoryError,
  type DatabaseManager,
  type Expression,
  type ExpressionBuilder,
  type RepositoryPolicy,
  type SqlBool,
} from '@nocobase/db';
import type { FilterBuilder, FilterNode } from '@nocobase/repository-input';
import type { Context, MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { READ_BACK } from '../../support/resources.js';
import { nameWidth, REQUEST_TEXT_WIDTH } from '../../support/values.js';

export const SUPPORT_DOMAIN = 'support';

export type SupportCollection =
  | 'companies'
  | 'contacts'
  | 'companyServices'
  | 'services'
  | 'tickets'
  | 'tasks';

export type Policies<K extends SupportCollection> = Record<K, RepositoryPolicy>;

export type SupportEnv = {
  Variables: AuthEnv['Variables'] &
    AuthorizationEnv['Variables'] & {
      policies: Partial<Record<SupportCollection, RepositoryPolicy>>;
    };
};

interface ActionChoice {
  resource: string;
  action: string;
}

/**
 * What `action` lets the caller see of the rows it reaches: a write's rows show the fields and relations View shows,
 * within the write's own row scope. A create reaches no existing row, so it reads back only what the caller created.
 */
function withReadBack(
  collection: SupportCollection,
  policy: RepositoryPolicy,
  userId: string,
): RepositoryPolicy {
  const shown = READ_BACK[collection];
  if (!shown) return policy;
  const write = [policy.update, policy.delete].find(
    (rule) => typeof rule === 'object',
  );
  if (write) return { ...policy, read: { scope: write.scope, ...shown } };
  return policy.create
    ? { ...policy, read: { scope: { createdById: userId }, ...shown } }
    : policy;
}

/** The policy of each collection an action needs, or the decision that refused it. */
export async function authorizeAction<K extends SupportCollection>(
  authz: AuthorizationContext,
  { resource, action }: ActionChoice,
  collections: readonly K[],
): Promise<
  | { policies: Policies<K>; decision?: never }
  | { policies?: never; decision: AuthorizationDecision }
> {
  let held: Readonly<Record<string, RepositoryPolicy>>;
  try {
    held = await authz.policies(actionAccess(resource, action));
  } catch (error) {
    if (error instanceof AuthorizationDeniedError)
      return { decision: error.decision };
    throw error;
  }
  const policies = {} as Policies<K>;
  for (const collection of collections) {
    const policy = held[collection];
    if (!policy)
      throw new Error(`${resource}.${action} declares no ${collection}.`);
    policies[collection] = withReadBack(
      collection,
      policy,
      authz.identity.principal.id,
    );
  }
  return { policies };
}

/**
 * Whether a policy reads every record of its collection, so a record just read is within it without asking the
 * database again.
 */
export function readsEverything(policy: RepositoryPolicy): boolean {
  return (
    policy.read === true ||
    (typeof policy.read === 'object' && policy.read.scope === true)
  );
}

/**
 * Permission middleware for a route: authorizes the first of `choices` the caller may perform and keeps the policy
 * of each collection it needs for the handler. It runs before the validators, so a caller without permission gets
 * 403 whatever the request holds.
 */
export function requireAction(
  choices: ActionChoice | readonly ActionChoice[],
  collections: readonly SupportCollection[],
): MiddlewareHandler<SupportEnv> {
  const list: readonly ActionChoice[] =
    'resource' in choices ? [choices] : choices;
  return async (c, next) => {
    let denied: AuthorizationDecision | undefined;
    for (const choice of list) {
      const result = await authorizeAction(c.get('authz'), choice, collections);
      if (result.policies) {
        c.set('policies', result.policies);
        return next();
      }
      denied ??= result.decision;
    }
    throw new AuthorizationDeniedError(denied!);
  };
}

/** Permission middleware for a settings item's read or update. */
export function requireSettings(
  id: string,
  action: 'read' | 'update',
): MiddlewareHandler<SupportEnv> {
  return async (c, next) => {
    await c
      .get('authz')
      .require({ resource: { type: 'resource', id }, action });
    return next();
  };
}

/** Admits a caller holding the action on any of the settings items: work two items' holders share. */
export function requireAnySettings(
  ids: readonly string[],
  action: 'read' | 'update',
): MiddlewareHandler<SupportEnv> {
  return async (c, next) => {
    const authz = c.get('authz');
    let denial: Awaited<ReturnType<typeof authz.authorize>> | undefined;
    for (const id of ids) {
      const decision = await authz.authorize({
        resource: { type: 'resource', id },
        action,
      });
      if (decision.effect !== 'deny') return next();
      denial ??= decision;
    }
    throw new AuthorizationDeniedError(denial!);
  };
}

/**
 * Admits a caller holding any of the business actions or the settings item's permission: for a read that a form and
 * a settings page both need, such as the approval items. Sets no policies; the route reads unscoped data.
 */
export function requireActionOrSettings(
  choices: readonly ActionChoice[],
  settings: { id: string; action: 'read' | 'update' },
): MiddlewareHandler<SupportEnv> {
  return async (c, next) => {
    const authz = c.get('authz');
    for (const choice of choices)
      if ((await authorizeAction(authz, choice, [])).policies) return next();
    const decision = await authz.authorize({
      resource: { type: 'resource', id: settings.id },
      action: settings.action,
    });
    if (decision.effect !== 'deny') return next();
    throw new AuthorizationDeniedError(decision);
  };
}

/** The policy `requireAction` kept for a collection. */
export function policyOf(
  c: Context<SupportEnv>,
  collection: SupportCollection,
): RepositoryPolicy {
  const policy = c.get('policies')[collection];
  if (!policy) throw new Error(`No policy was resolved for ${collection}.`);
  return policy;
}

/** The signed-in user's id. */
export function userIdOf(c: Context<SupportEnv>): string {
  const auth = c.get('auth');
  if (!auth) throw new Error('The route runs without a session.');
  return auth.user.id;
}

export function notFound(reason: string, message: string): ApiError {
  return new ApiError({
    status: 'NOT_FOUND',
    reason,
    domain: SUPPORT_DOMAIN,
    message,
  });
}

/** A request refused because of one of its fields, answered with that field's violation. */
export function fieldError(
  field: string,
  reason: string,
  message: string,
  status:
    | 'INVALID_ARGUMENT'
    | 'ALREADY_EXISTS'
    | 'FAILED_PRECONDITION' = 'INVALID_ARGUMENT',
): ApiError {
  return new ApiError({
    status,
    reason,
    domain: SUPPORT_DOMAIN,
    message,
    fieldViolations: [{ field, reason, description: message }],
  });
}

/** Translate a racing business key only after the failed transaction has rolled back. */
export function onDuplicate(taken: () => ApiError) {
  return (error: unknown): never => {
    if (isUniqueConstraintViolation(error)) throw taken();
    throw error;
  };
}

export function precondition(reason: string, message: string): ApiError {
  return new ApiError({
    status: 'FAILED_PRECONDITION',
    reason,
    domain: SUPPORT_DOMAIN,
    message,
  });
}

/** Someone else saved the record since the caller read it; the error carries the latest version to show. */
export function recordChanged(record: unknown): ApiError {
  return new ApiError({
    status: 'ABORTED',
    reason: 'RECORD_CHANGED',
    domain: SUPPORT_DOMAIN,
    message: 'The record was changed after it was read.',
    metadata: { record },
  });
}

export function isVersionConflict(error: unknown): boolean {
  return error instanceof RepositoryError && error.code === 'VERSION_CONFLICT';
}

/** A datetime as the API answers it. */
export function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return new Date(str(value)).toISOString();
}

/** A stored scalar as a string; anything else is the empty string. */
export function str(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (value instanceof Date) return value.toISOString();
  return '';
}

export function text(value: unknown): string | null {
  return value === null || value === undefined ? null : str(value);
}

export function unique(values: readonly unknown[]): string[] {
  return [
    ...new Set(
      values.filter((v): v is string => typeof v === 'string' && v !== ''),
    ),
  ];
}

export interface UserRef {
  id: string;
  name: string;
}

/** The names of the given users, enabled or not, read once for a whole list. */
export async function userNames(
  database: DatabaseManager,
  ids: readonly unknown[],
): Promise<Map<string, UserRef>> {
  const wanted = unique(ids);
  if (!wanted.length) return new Map();
  const rows = await database
    .query()
    .selectFrom('user')
    .select(['id', 'name'])
    .where('id', 'in', wanted)
    .execute();
  return new Map(
    rows.map((row) => [
      String(row.id),
      { id: String(row.id), name: String(row.name) },
    ]),
  );
}

/**
 * Leaves out customer portal accounts: a user linked to a contact, or once made for one, is a customer, never a colleague, whatever roles
 * someone may have given it.
 */
export function notCustomer(eb: ExpressionBuilder): Expression<SqlBool> {
  return eb.and([
    eb(
      'id',
      'not in',
      eb
        .selectFrom('contacts')
        .select('userId')
        .where('userId', 'is not', null),
    ),
    // The account stays a customer's when its contact is deleted.
    eb(
      'id',
      'not in',
      eb.selectFrom('supportCustomerAccounts').select('userId'),
    ),
  ]);
}

/** Whether a user exists, is an enabled person and not a customer: who may own a company or a contact. */
export async function isActiveUser(
  database: DatabaseManager,
  id: string,
): Promise<boolean> {
  const row = await database
    .query()
    .selectFrom('user')
    .select('id')
    .where('id', '=', id)
    .where('kind', '=', 'person')
    .where('disabledAt', 'is', null)
    .where('deletedAt', 'is', null)
    .where(notCustomer)
    .executeTakeFirst();
  return Boolean(row);
}

export function ownerInvalid(): ApiError {
  return fieldError(
    'ownerId',
    'OWNER_INVALID',
    'The owner does not exist or is disabled.',
  );
}

// Query schemas shared by the lists.

export const Page = z.coerce.number().int().min(1).default(1);
export const PageSize = z.coerce.number().int().min(1).max(100).default(20);
export const Order = z.enum(['asc', 'desc']).default('desc');
export const Search = z.string().trim().max(255).optional();
/** On a list: `true` answers only its totals, reading no rows, for a count of it such as the staff sidebar shows. */
export const CountOnly = z.enum(['true', 'false']).optional().meta({
  description:
    '`true`: answer only `meta.total` (and the list’s other totals) with an empty `data`, reading no rows; a count of the list under the same permissions and filters.',
});

/**
 * A name held to `max` characters as one sees them (`nameWidth`), in every language. Its raw length is capped too,
 * loosely enough for letters with combining marks and emoji, within the name's column (64 characters unless given).
 */
export const NameWithin = (max: number, column = 64) =>
  z
    .string()
    .trim()
    .min(1)
    .max(Math.min(max * 4, column))
    .refine((name) => nameWidth(name) <= max, `At most ${max} characters.`);

/**
 * What someone asks in a new ticket, counted as a name is (`REQUEST_TEXT_WIDTH`). Markdown counts with the words, links
 * and images included.
 */
export const RequestText = z
  .string()
  .trim()
  .max(REQUEST_TEXT_WIDTH * 4)
  .refine(
    (text) => nameWidth(text) <= REQUEST_TEXT_WIDTH,
    `At most ${REQUEST_TEXT_WIDTH} characters.`,
  );

export const Version = z
  .number()
  .int()
  .min(1)
  .meta({ description: 'The `version` of the record as it was read.' });

export const ListMeta = z.object({
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});

/** A short list on a record's page: its first `limit` rows, and how many there are in all. */
export const BatchQuery = z.object({
  limit: z.coerce.number().int().min(1).max(400).default(400),
});
export const BatchMeta = z.object({ total: z.number().int() });

/** Turns a PATCH body's present keys into Repository values, leaving out what was not sent. */
export function presentValues<T extends Record<string, unknown>>(
  input: T,
  keys: readonly (keyof T & string)[],
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const key of keys)
    if (input[key] !== undefined) values[key] = input[key];
  return values;
}

export type Condition = (f: FilterBuilder) => FilterNode;

/**
 * A record number beginning with these digits, as ranges a database can use its index for: `16` is 16, 160 to 169, 1600
 * to 1699 and so on, as far as a number goes (nine digits).
 */
export function numberStartsWith(
  f: FilterBuilder,
  digits: string,
): FilterNode[] {
  const start = Number(digits);
  const nodes: FilterNode[] = [];
  for (let scale = 1; String(start * scale).length <= 9; scale *= 10)
    nodes.push(
      f.and([
        f.number('number').gte(start * scale),
        f.number('number').lt((start + 1) * scale),
      ]),
    );
  return nodes;
}

/** The conjunction of the conditions a list was given, or nothing when none applies. */
export function allOf(
  conditions: readonly (Condition | false | undefined | null | '')[],
): { filter?: Condition } {
  const present = conditions.filter(
    (c): c is Condition => typeof c === 'function',
  );
  if (!present.length) return {};
  return { filter: (f) => f.and(present.map((condition) => condition(f))) };
}

interface ScopedReader {
  findMany(options: {
    filter: Condition;
  }): PromiseLike<Record<string, unknown>[]>;
}

/** The rows with the given ids, read once for a whole list, keyed by id. */
export async function findByIds(
  repository: ScopedReader,
  ids: readonly unknown[],
): Promise<Map<string, Record<string, unknown>>> {
  const wanted = unique(ids);
  if (!wanted.length) return new Map();
  const rows = await repository.findMany({
    filter: (f) => f.or(wanted.map((id) => f.string('id').eq(id))),
  });
  return new Map(rows.map((row) => [String(row.id), row]));
}
