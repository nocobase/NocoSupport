import { randomUUID } from 'node:crypto';

import {
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
  listResponse,
  resolver,
} from '@nocobase/app-server/router';
import type {
  DatabaseConnection,
  DatabaseManager,
  RepositoryPolicy,
} from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { MessagingChannel } from '@nocobase/app-plugin-messaging/server';
import {
  isPeopleChannelOn,
  linkPerson,
  peopleOf,
} from '../../providers/support-im/ticket-handler.js';
import { IM_CHAT_CONTACTS } from '../../providers/support-im/values.js';

import { companyLogos, type CompanyLogoView } from '../../support/files.js';
import { aggregateInstant } from '../../support/ticket-rows.js';
import { contactPhoneFields, normalizePhone } from '../../support/values.js';
import {
  Contact as ContactSchema,
  ContactDetail,
  ContactListItem,
  ContactParams,
  ContactSummary,
  CreateContactInput,
  ListContactsQuery,
  PortalPassword,
  UpdateContactInput,
  UpdatedContact,
} from './schemas.js';
import { ticketStatsOf } from './company-overview.js';
import { ticketPolicy } from './ticket-access.js';
import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import {
  resetPortalPassword,
  markCustomerAccount,
  syncPortalAccount,
} from '../../support/portal.js';
import {
  allOf,
  authorizeAction,
  fieldError,
  findByIds,
  isActiveUser,
  isVersionConflict,
  iso,
  ListMeta,
  notFound,
  onDuplicate,
  ownerInvalid,
  policyOf,
  precondition,
  presentValues,
  recordChanged,
  requireAction,
  text,
  userIdOf,
  userNames,
  str,
  type SupportEnv,
} from './shared.js';

type ContactView = z.infer<typeof ContactSchema>;
type ContactSummaryView = z.infer<typeof ContactSummary>;
type Row = Record<string, unknown>;

const RESOURCE = 'support.contacts';
const tags = ['Contacts'];

/** When each portal account's latest open session began, for the accounts given. */
async function lastSignIns(
  database: DatabaseManager,
  userIds: readonly unknown[],
): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.filter(Boolean).map(str))];
  if (ids.length === 0) return new Map();
  const rows = await database
    .query()
    .selectFrom('session')
    .select((eb) => ['userId', eb.fn.max('createdAt').as('at')])
    .where('userId', 'in', ids)
    .groupBy('userId')
    .execute();
  return new Map(
    rows
      .filter((row) => row.at)
      .map((row) => [
        str(row.userId),
        iso(aggregateInstant(database.connection(), row.at)),
      ]),
  );
}

/**
 * The logos of the companies given. The contact grants read a company's name only, so the logo's file is read here, as
 * a ticket reads its company's; the image itself is still served only to whoever may view the company.
 */
async function logosOf(
  database: DatabaseManager,
  companies: Map<string, Row>,
): Promise<Map<string, CompanyLogoView>> {
  const ids = [...companies.keys()];
  if (!ids.length) return new Map();
  const rows = await database
    .query()
    .selectFrom('companies')
    .select(['id', 'logoFileId'])
    .where('id', 'in', ids)
    .execute();
  return companyLogos(database.connection(), rows);
}

function contactSummaryView(
  row: Row,
  companies: Map<string, Row>,
  logos: Map<string, CompanyLogoView>,
  signIns: Map<string, string> = new Map(),
): ContactSummaryView {
  const companyId = str(row.companyId);
  const company = companies.get(companyId);
  return {
    id: str(row.id),
    name: str(row.name),
    companyId,
    company: company
      ? {
          id: companyId,
          name: str(company.name),
          shortName: text(company.shortName),
          logo: logos.get(companyId) ?? null,
        }
      : null,
    phone: text(row.phone),
    email: text(row.email),
    jobTitle: text(row.jobTitle),
    gender: str(row.gender) as ContactSummaryView['gender'],
    employed: Boolean(row.employed),
    primary: Boolean(row.primary),
    portalAccess: Boolean(row.portalAccess),
    portal: {
      enabled: Boolean(row.portalAccess) && Boolean(row.userId),
      userId: row.userId ? str(row.userId) : null,
      lastSignInAt: row.userId ? (signIns.get(str(row.userId)) ?? null) : null,
    },
    updatedAt: iso(row.updatedAt),
  };
}

/** A contact with its company and owner, the company as far as the caller may see it. */
async function contactView(
  database: DatabaseManager,
  row: Row,
  companiesPolicy: RepositoryPolicy,
): Promise<ContactView> {
  const [companies, owners, session] = await Promise.all([
    findByIds(database.repository('companies').withPolicy(companiesPolicy), [
      row.companyId,
    ]),
    userNames(database, [row.ownerId]),
    row.userId
      ? database
          .query()
          .selectFrom('session')
          .select((eb) => [eb.fn.max('createdAt').as('at')])
          .where('userId', '=', str(row.userId))
          .executeTakeFirst()
      : undefined,
  ]);
  const ownerId = str(row.ownerId);
  const logos = await logosOf(database, companies);
  return {
    ...contactSummaryView(row, companies, logos),
    gender: str(row.gender) as ContactView['gender'],
    ownerId,
    owner: owners.get(ownerId) ?? null,
    portalAccess: Boolean(row.portalAccess),
    portal: {
      enabled: Boolean(row.portalAccess) && Boolean(row.userId),
      userId: text(row.userId),
      lastSignInAt: session?.at
        ? iso(aggregateInstant(database.connection(), session.at))
        : null,
    },
    createdAt: iso(row.createdAt),
    version: Number(row.version),
  };
}

const contactNotFound = (id: string) =>
  notFound('CONTACT_NOT_FOUND', `Contact ${id} was not found.`);

const emailTaken = () =>
  fieldError(
    'email',
    'EMAIL_TAKEN',
    'Another contact of this company uses this email.',
    'ALREADY_EXISTS',
  );

const phoneInvalid = () =>
  fieldError('phone', 'PHONE_INVALID', 'The phone number is invalid.');

/** The phone as it is kept, or the error for one that is no number. */
function phoneValue(
  phone: string | null | undefined,
): string | null | undefined {
  if (phone === undefined || phone === null) return phone;
  if (!phone.trim()) return null;
  const normalized = normalizePhone(phone);
  if (!normalized) throw phoneInvalid();
  return normalized;
}

async function emailUsed(
  database: DatabaseManager,
  companyId: string,
  email: string,
  exceptId?: string,
): Promise<boolean> {
  let query = database
    .query()
    .selectFrom('contacts')
    .select('id')
    .where('companyId', '=', companyId)
    .where('email', '=', email);
  if (exceptId) query = query.where('id', '!=', exceptId);
  return Boolean(await query.executeTakeFirst());
}

export interface ContactAccounts {
  /** The authentication plugin's account administration, for the contacts' portal accounts. */
  readonly accounts: UserAdministrationService;
  /** Records who changed a portal account; never the password. */
  readonly audit: (message: string, details: Record<string, string>) => void;
  /**
   * Takes away the roles every new account is given (the platform `member` set), in the account's transaction: a
   * customer is never a colleague.
   */
  readonly withoutRoles: (
    connection: DatabaseConnection,
    userId: string,
  ) => Promise<void>;
  /** The group channels, whose people a contact's page matches to the contact by hand. */
  readonly channels?: () => readonly MessagingChannel[];
}

export function contactRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
  { accounts, audit, withoutRoles, channels }: ContactAccounts,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  /** The group channels connected and on: a contact's page offers each, matched or not. */
  const channelsOn = async () => {
    const all = channels?.() ?? [];
    const on = await Promise.all(
      all.map((service) => isPeopleChannelOn(service)),
    );
    return all.filter((_, index) => on[index]);
  };
  const channelOf = async (provider: string) => {
    const service = (await channelsOn()).find(
      (candidate) => candidate.platform === provider,
    );
    if (!service)
      throw notFound('CHANNEL_NOT_FOUND', 'That channel is not on.');
    return service;
  };

  routes.get(
    '/contacts',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'view' }, [
      'contacts',
      'companies',
    ]),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List contacts',
      operationId: 'listContacts',
      description:
        'Requires `support.contacts` `view`. `q` matches the name, email or phone. Each contact carries the open tickets it raised (`ticketStats`, counting only the tickets the caller may view; null without `support.tickets` `view`).',
      responses: {
        '200': listResponse(ContactListItem, ListMeta),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ListContactsQuery),
    async (c) => {
      const {
        page,
        pageSize,
        q,
        companyId,
        employed,
        portalAccess,
        userIds,
        sort,
        order,
      } = c.req.valid('query');
      const accounts = userIds ? userIds.split(',') : [];
      const phone = q ? normalizePhone(q) : null;
      const where = allOf([
        q &&
          ((f) =>
            f.or([
              f.string('name').includes(q, { mode: 'insensitive' }),
              f.string('email').includes(q, { mode: 'insensitive' }),
              f.string('phone').includes(q),
              ...(phone && phone !== q
                ? [f.string('phone').includes(phone)]
                : []),
            ])),
        companyId && ((f) => f.string('companyId').eq(companyId)),
        accounts.length > 0 &&
          ((f) => f.or(accounts.map((id) => f.string('userId').eq(id)))),
        employed &&
          ((f) =>
            employed === 'true'
              ? f.boolean('employed').isTrue()
              : f.boolean('employed').isFalse()),
        portalAccess &&
          ((f) =>
            portalAccess === 'true'
              ? f.boolean('portalAccess').isTrue()
              : f.boolean('portalAccess').isFalse()),
      ]);
      const contacts = database
        .repository('contacts')
        .withPolicy(policyOf(c, 'contacts'));
      const [rows, total] = await Promise.all([
        contacts.findMany({
          ...where,
          sort: (s) => [s.field(sort)[order](), s.field('id').asc()],
          limit: pageSize,
          offset: (page - 1) * pageSize,
        }),
        contacts.count(where),
      ]);
      const ticketView = await ticketPolicy(c.get('authz'), 'view');
      const [companies, signIns, stats] = await Promise.all([
        findByIds(
          database.repository('companies').withPolicy(policyOf(c, 'companies')),
          rows.map((row) => row.companyId),
        ),
        lastSignIns(
          database,
          rows.filter((row) => row.portalAccess).map((row) => row.userId),
        ),
        // The open tickets each contact raised, as the company list counts a company's.
        ticketStatsOf(
          database,
          ticketView,
          rows.map((row) => str(row.id)),
          new Date(),
          'contactId',
        ),
      ]);
      // The company column shows each company's logo beside its name.
      const logos = await logosOf(database, companies);
      return c.json({
        data: rows.map((row) => ({
          ...contactSummaryView(row, companies, logos, signIns),
          ticketStats: stats?.get(str(row.id)) ?? null,
        })),
        meta: { page, pageSize, total },
      });
    },
  );

  routes.get(
    '/contacts/:contactId',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'view' }, [
      'contacts',
      'companies',
    ]),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'Get a contact',
      operationId: 'getContact',
      description: 'Requires `support.contacts` `view`.',
      responses: {
        '200': dataResponse(ContactDetail),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The contact does not exist (`CONTACT_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', ContactParams),
    async (c) => {
      const { contactId } = c.req.valid('param');
      const authz = c.get('authz');
      const row = await database
        .repository('contacts')
        .withPolicy(policyOf(c, 'contacts'))
        .findOne({ filter: { id: contactId } });
      if (!row) throw contactNotFound(contactId);
      const reach = async (action: string) => {
        const result = await authorizeAction(
          authz,
          { resource: RESOURCE, action },
          ['contacts'],
        );
        return result.policies
          ? database
              .repository('contacts')
              .withPolicy(result.policies.contacts)
              .exists({ filter: { id: contactId } })
          : false;
      };
      const on = await channelsOn();
      const [view, edit, remove, people] = await Promise.all([
        contactView(database, row, policyOf(c, 'companies')),
        reach('edit'),
        reach('delete'),
        database
          .query()
          .selectFrom('supportImPeople')
          .select(['id', 'provider', 'name', 'createdAt'])
          .where('contactId', '=', contactId)
          .orderBy('createdAt', 'asc')
          .execute(),
      ]);
      return c.json({
        data: {
          ...view,
          can: { edit, delete: remove },
          channelsOn: on.map((service) => service.platform),
          channelPeople: people.map((person) => ({
            id: str(person.id),
            provider: str(person.provider),
            name: person.name ? str(person.name) : null,
            createdAt: iso(person.createdAt),
          })),
        },
      });
    },
  );

  routes.get(
    '/contacts/:contactId/channelCandidates/:provider',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'edit' }, [
      'contacts',
      'companies',
    ]),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List who in a group channel could be this contact',
      operationId: 'listContactChannelCandidates',
      description:
        'Who has written in the groups bound to the contact’s company, with the contact each is matched to now; `q` narrows by name. Requires `support.contacts` `edit`.',
      responses: {
        '200': {
          description: 'The candidates, one short page.',
        },
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'param',
      ContactParams.extend({ provider: z.string().min(1).max(32) }),
    ),
    apiValidator('query', z.object({ q: z.string().max(100).optional() })),
    async (c) => {
      const { contactId, provider } = c.req.valid('param');
      const q = (c.req.valid('query').q ?? '').trim().toLowerCase();
      const row = await database
        .repository('contacts')
        .withPolicy(policyOf(c, 'contacts'))
        .findOne({ filter: { id: contactId } });
      if (!row) throw contactNotFound(contactId);
      const people = await peopleOf(
        database.connection(),
        await channelOf(provider),
        str(row.companyId),
      );
      const contactIds = [
        ...new Set(people.flatMap((p) => (p.contactId ? [p.contactId] : []))),
      ];
      const names = contactIds.length
        ? await database
            .query()
            .selectFrom('contacts')
            .select(['id', 'name'])
            .where('id', 'in', contactIds)
            .execute()
        : [];
      const nameOf = new Map(names.map((n) => [str(n.id), str(n.name)]));
      // Two people of one name are told apart by the group each last wrote in.
      const counts = new Map<string, number>();
      for (const person of people)
        if (person.name)
          counts.set(person.name, (counts.get(person.name) ?? 0) + 1);
      return c.json({
        data: people
          .filter(
            (person) =>
              person.contactId !== contactId &&
              (!q || (person.name ?? '').toLowerCase().includes(q)),
          )
          .slice(0, 20)
          .map((person) => ({
            id: person.senderId,
            name: person.name ?? person.senderId,
            group:
              person.name && (counts.get(person.name) ?? 0) > 1
                ? person.group
                : null,
            contact: person.contactId
              ? {
                  id: person.contactId,
                  name: nameOf.get(person.contactId) ?? '',
                }
              : null,
          })),
      });
    },
  );

  routes.post(
    '/contacts/:contactId/channelPeople',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'edit' }, [
      'contacts',
      'companies',
    ]),
    describeRoute({
      tags,
      summary: 'Match someone in a group channel to this contact',
      operationId: 'createContactChannelPerson',
      description:
        'One of those who wrote in the groups bound to the contact’s company; whoever they were matched to before lets them go. Their later tickets go under this contact. Requires `support.contacts` `edit`.',
      responses: {
        '200': { description: 'The match, as the contact’s page lists it.' },
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The contact does not exist, the channel is not on, or the person has not written in the company’s groups.',
        ),
      },
    }),
    apiValidator('param', ContactParams),
    apiValidator(
      'json',
      z.strictObject({
        provider: z.string().min(1).max(32),
        senderId: z.string().min(1).max(255),
      }),
    ),
    async (c) => {
      const { contactId } = c.req.valid('param');
      const input = c.req.valid('json');
      const row = await database
        .repository('contacts')
        .withPolicy(policyOf(c, 'contacts'))
        .findOne({ filter: { id: contactId } });
      if (!row || !row.employed) throw contactNotFound(contactId);
      const service = await channelOf(input.provider);
      const person = (
        await peopleOf(database.connection(), service, str(row.companyId))
      ).find((candidate) => candidate.senderId === input.senderId);
      if (!person)
        throw notFound(
          'CHANNEL_PERSON_NOT_FOUND',
          'They have not written in this company’s groups.',
        );
      const linked = await database.transaction((connection) =>
        linkPerson(connection, service, {
          senderId: input.senderId,
          contactId,
          name: person.name,
        }),
      );
      return c.json({
        data: {
          id: linked.id,
          provider: input.provider,
          name: person.name,
          createdAt: iso(linked.createdAt),
        },
      });
    },
  );

  routes.delete(
    '/contacts/:contactId/channelPeople/:personId',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'edit' }, [
      'contacts',
      'companies',
    ]),
    describeRoute({
      tags,
      summary: 'Let go of who a contact is in a group channel',
      operationId: 'deleteContactChannelPerson',
      description:
        'Their next message in a group finds their contact again by name, or makes one. Requires `support.contacts` `edit`.',
      responses: {
        '204': { description: 'Let go.' },
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The contact does not exist (`CONTACT_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator(
      'param',
      ContactParams.extend({ personId: z.string().min(1).max(64) }),
    ),
    async (c) => {
      const { contactId, personId } = c.req.valid('param');
      const row = await database
        .repository('contacts')
        .withPolicy(policyOf(c, 'contacts'))
        .findOne({ filter: { id: contactId } });
      if (!row) throw contactNotFound(contactId);
      await database
        .query()
        .deleteFrom('supportImPeople')
        .where('id', '=', personId)
        .where('contactId', '=', contactId)
        .execute();
      return c.body(null, 204);
    },
  );

  routes.post(
    '/contacts',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'create' }, [
      'contacts',
      'companies',
    ]),
    describeRoute({
      tags,
      summary: 'Create a contact',
      operationId: 'createContact',
      description:
        'Requires `support.contacts` `create`. Without `ownerId` the contact belongs to the company’s owner. A contact created `primary` makes the company’s previous primary contact an ordinary one. With `portalAccess` the contact, who then needs an email, gets a portal account with `portalPassword` or a generated password, answered once as `data.portal.initialPassword`.',
      responses: {
        '201': {
          description: 'The created contact.',
          content: { 'application/json': { schema: resolver(UpdatedContact) } },
        },
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid (`COMPANY_NOT_FOUND`, `COMPANY_INACTIVE`, `PHONE_INVALID`, `OWNER_INVALID`), or portal access needs an email (`PORTAL_EMAIL_REQUIRED`).',
        ),
        '409': apiErrorResponse(
          409,
          'Another contact of the company uses this email (`EMAIL_TAKEN`), or another account uses it for the portal (`PORTAL_EMAIL_TAKEN`).',
        ),
      },
    }),
    apiValidator('json', CreateContactInput),
    async (c) => {
      const input = c.req.valid('json');
      const companiesPolicy = policyOf(c, 'companies');
      const company = await database
        .repository('companies')
        .withPolicy(companiesPolicy)
        .findOne({ filter: { id: input.companyId } });
      if (!company)
        throw fieldError(
          'companyId',
          'COMPANY_NOT_FOUND',
          'The company does not exist.',
        );
      if (company.status !== 'active')
        throw fieldError(
          'companyId',
          'COMPANY_INACTIVE',
          'The company is inactive.',
        );
      const phone = phoneValue(input.phone) ?? null;
      const email = input.email ?? null;
      if (email && (await emailUsed(database, input.companyId, email)))
        throw emailTaken();
      const ownerId = input.ownerId ?? str(company.ownerId);
      if (!(await isActiveUser(database, ownerId))) throw ownerInvalid();
      if (input.portalAccess && !email)
        throw fieldError(
          'portalAccess',
          'PORTAL_EMAIL_REQUIRED',
          'A contact who can sign in to the customer portal needs an email.',
          'FAILED_PRECONDITION',
        );
      const id = randomUUID();
      const now = new Date();
      const { record, previous, password } = await database.transaction(
        async (connection) => {
          let previous: { id: string; name: string } | null = null;
          if (input.primary) {
            const other = await connection.query
              .selectFrom('contacts')
              .select(['id', 'name'])
              .where('companyId', '=', input.companyId)
              .where('primary', '=', true)
              .executeTakeFirst();
            if (other) {
              previous = { id: str(other.id), name: str(other.name) };
              // One primary contact per company, as when a contact is edited.
              await connection.repository('contacts').updateOne({
                filter: { id: previous.id },
                values: { primary: false, updatedAt: now },
              });
            }
          }
          const { record: created } = await connection
            .repository('contacts')
            .withPolicy(policyOf(c, 'contacts'))
            .createOne({
              values: {
                id,
                name: input.name,
                companyId: input.companyId,
                ...contactPhoneFields(phone),
                email,
                jobTitle: input.jobTitle || null,
                gender: input.gender ?? 'unknown',
                employed: true,
                primary: input.primary ?? false,
                ownerId,
                portalAccess: input.portalAccess ?? false,
                createdById: userIdOf(c),
                createdAt: now,
                updatedAt: now,
              },
            })
            .catch(onDuplicate(emailTaken));
          if (!input.portalAccess)
            return { record: created, previous, password: undefined };
          // The portal account is created with the contact, in the same transaction, as an edit turning access on.
          const portal = await syncPortalAccount(
            accounts.withConnection(connection),
            {
              contact: { ...created, userId: null },
              previous: null,
              company,
              requested: true,
              password: input.portalPassword,
            },
            (userId) => withoutRoles(connection, userId),
          );
          if (portal.userId)
            await markCustomerAccount(connection, portal.userId);
          await connection.query
            .updateTable('contacts')
            .set({ portalAccess: portal.portalAccess, userId: portal.userId })
            .where('id', '=', id)
            .execute();
          return {
            record: {
              ...created,
              portalAccess: portal.portalAccess,
              userId: portal.userId,
            },
            previous,
            password: portal.password,
          };
        },
      );
      const view = await contactView(database, record, companiesPolicy);
      if (password)
        audit('Issued a customer portal password.', {
          contactId: id,
          userId: str(record.userId),
          actorId: userIdOf(c),
        });
      if (password) c.header('Cache-Control', 'private, no-store');
      return c.json(
        {
          data: password
            ? { ...view, portal: { ...view.portal, initialPassword: password } }
            : view,
          previousPrimary: previous,
        },
        201,
      );
    },
  );

  routes.patch(
    '/contacts/:contactId',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'edit' }, [
      'contacts',
      'companies',
    ]),
    describeRoute({
      tags,
      summary: 'Update a contact',
      operationId: 'updateContact',
      description:
        'Requires `support.contacts` `edit`. Send only the fields that change, with the `version` that was read. Making a contact primary makes the company’s previous primary contact an ordinary one. Turning `portalAccess` on creates (or re-enables) the contact’s portal account with a generated password, answered once as `data.portal.initialPassword`; turning it off, or the contact no longer being employed, disables the account and ends its sessions. An email or name change follows to the account.',
      responses: {
        '200': {
          description: 'The updated contact.',
          content: { 'application/json': { schema: resolver(UpdatedContact) } },
        },
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid (`PHONE_INVALID`, `OWNER_INVALID`), or portal access cannot be turned on (`PORTAL_EMAIL_REQUIRED`, `CONTACT_NOT_EMPLOYED`, `COMPANY_INACTIVE`).',
        ),
        '404': apiErrorResponse(
          404,
          'The contact does not exist (`CONTACT_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Another contact of the company uses this email (`EMAIL_TAKEN`), another account uses it for the portal (`PORTAL_EMAIL_TAKEN`), or someone saved the contact since it was read (`RECORD_CHANGED`, with the latest version in `metadata.record`).',
        ),
      },
    }),
    apiValidator('param', ContactParams),
    apiValidator('json', UpdateContactInput),
    async (c) => {
      const { contactId } = c.req.valid('param');
      const input = c.req.valid('json');
      const contactsPolicy = policyOf(c, 'contacts');
      const companiesPolicy = policyOf(c, 'companies');
      const current = await database
        .repository('contacts')
        .withPolicy(contactsPolicy)
        .findOne({ filter: { id: contactId } });
      if (!current) throw contactNotFound(contactId);
      const companyId = str(current.companyId);

      const values = presentValues(input, [
        'name',
        'gender',
        'employed',
        'primary',
        'ownerId',
        'portalAccess',
      ]);
      if (input.phone !== undefined)
        Object.assign(
          values,
          contactPhoneFields(phoneValue(input.phone) ?? null),
        );
      if (input.email !== undefined) values.email = input.email;
      if (input.jobTitle !== undefined)
        values.jobTitle = input.jobTitle || null;
      if (input.ownerId && !(await isActiveUser(database, input.ownerId)))
        throw ownerInvalid();
      if (
        input.email &&
        (await emailUsed(database, companyId, input.email, contactId))
      )
        throw emailTaken();
      const email =
        input.email !== undefined ? input.email : text(current.email);
      const portalAccess = input.portalAccess ?? Boolean(current.portalAccess);
      if (portalAccess && !email)
        throw fieldError(
          input.portalAccess ? 'portalAccess' : 'email',
          'PORTAL_EMAIL_REQUIRED',
          'A contact who can sign in to the customer portal needs an email.',
          'FAILED_PRECONDITION',
        );
      let password: string | undefined;
      try {
        const { record, previous } = await database.transaction(
          async (connection) => {
            let previous: { id: string; name: string } | null = null;
            if (input.primary === true && !current.primary) {
              const other = await connection.query
                .selectFrom('contacts')
                .select(['id', 'name'])
                .where('companyId', '=', companyId)
                .where('primary', '=', true)
                .where('id', '!=', contactId)
                .executeTakeFirst();
              if (other) {
                previous = { id: str(other.id), name: str(other.name) };
                // Keeping one primary contact per company is the server's invariant, whoever may edit that contact.
                await connection.repository('contacts').updateOne({
                  filter: { id: previous.id },
                  values: { primary: false, updatedAt: new Date() },
                });
              }
            }
            const { record: saved } = await connection
              .repository('contacts')
              .withPolicy(contactsPolicy)
              .updateOne({
                filter: { id: contactId },
                ifVersion: input.version,
                values: { ...values, updatedAt: new Date() },
              })
              .catch(onDuplicate(emailTaken));
            // The portal account follows the contact in the same transaction; the account link is the server's.
            const company = await connection.query
              .selectFrom('companies')
              .select(['id', 'status'])
              .where('id', '=', companyId)
              .executeTakeFirstOrThrow();
            const portal = await syncPortalAccount(
              accounts.withConnection(connection),
              {
                contact: { ...saved, userId: current.userId ?? null },
                previous: current,
                company,
                requested: input.portalAccess === true,
              },
              (userId) => withoutRoles(connection, userId),
            );
            if (portal.userId)
              await markCustomerAccount(connection, portal.userId);
            password = portal.password;
            let record = saved;
            if (
              portal.portalAccess !== Boolean(saved.portalAccess) ||
              portal.userId !== (current.userId ?? null)
            ) {
              await connection.query
                .updateTable('contacts')
                .set({
                  portalAccess: portal.portalAccess,
                  userId: portal.userId,
                })
                .where('id', '=', contactId)
                .execute();
              record = {
                ...saved,
                portalAccess: portal.portalAccess,
                userId: portal.userId,
              };
            }
            return { record, previous };
          },
        );
        const view = await contactView(database, record, companiesPolicy);
        if (password)
          audit('Issued a customer portal password.', {
            contactId,
            userId: str(record.userId),
            actorId: userIdOf(c),
          });
        if (password) c.header('Cache-Control', 'private, no-store');
        return c.json({
          data: password
            ? { ...view, portal: { ...view.portal, initialPassword: password } }
            : view,
          previousPrimary: previous,
        });
      } catch (error) {
        if (!isVersionConflict(error)) throw error;
        const latest = await database
          .repository('contacts')
          .withPolicy(contactsPolicy)
          .findOne({ filter: { id: contactId } });
        throw recordChanged(
          latest ? await contactView(database, latest, companiesPolicy) : null,
        );
      }
    },
  );

  routes.post(
    '/contacts/:contactId/portalPassword',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'edit' }, ['contacts']),
    describeRoute({
      tags,
      summary: 'Reset a contact’s portal password',
      operationId: 'resetContactPortalPassword',
      description:
        'Requires `support.contacts` `edit`. Generates a new password for the contact’s customer portal account and ends its sessions. The password is answered once and never again.',
      responses: {
        '200': dataResponse(PortalPassword),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The contact cannot sign in to the portal (`PORTAL_ACCESS_OFF`).',
        ),
        '404': apiErrorResponse(
          404,
          'The contact does not exist (`CONTACT_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', ContactParams),
    async (c) => {
      const { contactId } = c.req.valid('param');
      const row = await database
        .repository('contacts')
        .withPolicy(policyOf(c, 'contacts'))
        .findOne({ filter: { id: contactId } });
      if (!row) throw contactNotFound(contactId);
      if (!row.portalAccess || !row.userId)
        throw precondition(
          'PORTAL_ACCESS_OFF',
          'Turn portal access on before resetting the password.',
        );
      const password = await database.transaction((connection) =>
        resetPortalPassword(
          accounts.withConnection(connection),
          str(row.userId),
        ),
      );
      audit('Reset a customer portal password.', {
        contactId,
        userId: str(row.userId),
        actorId: userIdOf(c),
      });
      c.header('Cache-Control', 'private, no-store');
      return c.json({ data: { password } });
    },
  );

  routes.delete(
    '/contacts/:contactId',
    authenticate,
    authorization,
    requireAction({ resource: RESOURCE, action: 'delete' }, ['contacts']),
    describeRoute({
      tags,
      summary: 'Delete a contact',
      operationId: 'deleteContact',
      description:
        'Requires `support.contacts` `delete`. A contact with tickets cannot be deleted; mark it not employed instead.',
      responses: {
        '204': emptyResponse('The contact was deleted.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Tickets belong to the contact (`CONTACT_IN_USE`).',
        ),
        '404': apiErrorResponse(
          404,
          'The contact does not exist (`CONTACT_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', ContactParams),
    async (c) => {
      const { contactId } = c.req.valid('param');
      const policy = policyOf(c, 'contacts');
      await database.transaction(async (connection) => {
        const contacts = connection.repository('contacts').withPolicy(policy);
        if (!(await contacts.exists({ filter: { id: contactId } })))
          throw contactNotFound(contactId);
        // Whether tickets belong to the contact, whoever may see them: the tickets are not disclosed.
        const ticket = await connection.query
          .selectFrom('tickets')
          .select('id')
          .where('contactId', '=', contactId)
          .executeTakeFirst();
        if (ticket)
          throw precondition(
            'CONTACT_IN_USE',
            'Tickets belong to this contact; mark the contact as not employed instead.',
          );
        const row = await contacts.findOne({ filter: { id: contactId } });
        // The account stays, as accounts are never deleted, but can no longer sign in.
        if (row?.userId) {
          const scoped = accounts.withConnection(connection);
          const account = await scoped.get(str(row.userId));
          if (account && !account.disabledAt)
            await scoped.disable(str(row.userId));
        }
        await connection
          .repository('supportMailFollowers')
          .deleteMany({ filter: { contactId } });
        // Whoever in a group channel they were stands unmatched: their next message finds or makes their contact.
        await connection.query
          .deleteFrom('supportImPeople')
          .where('contactId', '=', contactId)
          .execute();
        // A chat they were the default contact of has none now.
        await connection.query
          .deleteFrom(IM_CHAT_CONTACTS)
          .where('contactId', '=', contactId)
          .execute();
        await contacts.deleteOne({ filter: { id: contactId } });
      });
      return c.body(null, 204);
    },
  );

  return routes;
}
