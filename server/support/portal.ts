// The customer portal's accounts: one authentication user per contact who may sign in, kept in step with the
// contact through the authentication plugin's administration service, in the caller's transaction. A generated
// password is returned to the caller once and is never stored, logged or returned again.

import { randomInt } from 'node:crypto';

import {
  UserAdministrationError,
  type UserAdministrationService,
} from '@nocobase/app-plugin-authentication';
import { ApiError } from '@nocobase/app-server/router';
import {
  isUniqueConstraintViolation,
  type DatabaseConnection,
} from '@nocobase/db';

import { portalEnabled } from './settings.js';

type Row = Record<string, unknown>;

export const SUPPORT_DOMAIN = 'support';

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

// No 0/O, 1/l/I: the password is read out or typed by hand.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const PASSWORD_LENGTH = 16;

/** A password from the operating system's random source: 16 characters, about 92 bits. */
export function generatePassword(): string {
  let password = '';
  for (let index = 0; index < PASSWORD_LENGTH; index++)
    password += ALPHABET[randomInt(ALPHABET.length)];
  return password;
}

function refuse(field: string, reason: string, message: string): never {
  throw new ApiError({
    status:
      reason === 'PORTAL_EMAIL_TAKEN'
        ? 'ALREADY_EXISTS'
        : 'FAILED_PRECONDITION',
    reason,
    domain: SUPPORT_DOMAIN,
    message,
    fieldViolations: [{ field, reason, description: message }],
  });
}

/** The account changes a user-administration error answers with, as the standard error body. */
function accountError(error: unknown): never {
  if (
    isUniqueConstraintViolation(error) ||
    (error instanceof UserAdministrationError &&
      (error.code === 'USER_EMAIL_CONFLICT' ||
        error.code === 'USER_IDENTITY_CONFLICT' ||
        error.code === 'USER_USERNAME_CONFLICT'))
  )
    return refuse(
      'email',
      'PORTAL_EMAIL_TAKEN',
      'Another account already uses this email: a colleague, or another contact who signs in to the portal.',
    );
  throw error;
}

export interface PortalChange {
  /** The contact as it will be saved. */
  readonly contact: Row;
  /** The contact as it was, or null for a new one. */
  readonly previous: Row | null;
  /** The contact's company. */
  readonly company: Row;
  /** Whether the person asked for portal access in this change (rather than it following from another field). */
  readonly requested: boolean;
  /** The password staff chose for an account this change turns on; generated without one. */
  readonly password?: string;
}

export interface PortalOutcome {
  /** What `contacts.portalAccess` and `contacts.userId` become. */
  readonly portalAccess: boolean;
  readonly userId: string | null;
  /** Only when one was just generated. */
  readonly password?: string;
}

/**
 * Records `userId` as a customer portal account, once: user management lists these apart from staff, also after the
 * contact is gone (its account is disabled, never deleted). Called with the account a sync answered.
 */
export async function markCustomerAccount(
  connection: DatabaseConnection,
  userId: string,
): Promise<void> {
  const known = await connection.query
    .selectFrom('supportCustomerAccounts')
    .select('userId')
    .where('userId', '=', userId)
    .executeTakeFirst();
  if (!known)
    await connection.query
      .insertInto('supportCustomerAccounts')
      .values({ userId, createdAt: new Date() })
      .execute();
}

/**
 * Brings the contact's account in line with the contact. Access needs an email, an employed contact and an active
 * company: asked for without them it is refused; lost through another change it is turned off. Turning it on creates
 * the account, or re-enables the linked one, with a new password; turning it off disables the account, which ends
 * its sessions. An email or name change follows to an account that is on.
 */
export async function syncPortalAccount(
  accounts: UserAdministrationService,
  change: PortalChange,
  /** Runs on an account just created, in the same transaction: a customer holds no role. */
  created: (userId: string) => Promise<void>,
): Promise<PortalOutcome> {
  const { contact, previous, company } = change;
  const userId = contact.userId ? str(contact.userId) : null;
  const wanted = Boolean(contact.portalAccess);
  const email = contact.email ? str(contact.email) : null;
  const eligible =
    Boolean(email) && Boolean(contact.employed) && company.status === 'active';
  if (wanted && !eligible && change.requested) {
    if (!email)
      refuse(
        'portalAccess',
        'PORTAL_EMAIL_REQUIRED',
        'A contact who signs in to the customer portal needs an email.',
      );
    if (!contact.employed)
      refuse(
        'portalAccess',
        'CONTACT_NOT_EMPLOYED',
        'Only a contact still employed by the company can sign in to the customer portal.',
      );
    refuse(
      'portalAccess',
      'COMPANY_INACTIVE',
      'Contacts of an inactive company cannot sign in to the customer portal.',
    );
  }
  const on = wanted && eligible;
  const wasOn = Boolean(previous?.portalAccess) && Boolean(userId);
  if (!on) {
    if (userId) {
      const account = await accounts.get(userId);
      if (account && !account.disabledAt) await accounts.disable(userId);
    }
    return { portalAccess: false, userId };
  }
  const name = str(contact.name);
  if (!userId) {
    const password = change.password ?? generatePassword();
    const account = await accounts
      .create({ name, email: email!, password })
      .catch(accountError);
    await created(account.id);
    return { portalAccess: true, userId: account.id, password };
  }
  const account = await accounts.get(userId);
  if (!account) {
    // The linked account is gone: link a new one.
    const password = change.password ?? generatePassword();
    const account2 = await accounts
      .create({ name, email: email!, password })
      .catch(accountError);
    await created(account2.id);
    return { portalAccess: true, userId: account2.id, password };
  }
  if (account.email !== email || account.name !== name)
    await accounts.update(userId, { email: email!, name }).catch(accountError);
  if (wasOn && !account.disabledAt) return { portalAccess: true, userId };
  // Turned on again: a new password, since the person may never have had the old one.
  const password = change.password ?? generatePassword();
  if (account.disabledAt) await accounts.enable(userId);
  await accounts.resetPassword(userId, password);
  return { portalAccess: true, userId, password };
}

/** A new password for a contact who signs in, ending the account's sessions. */
export async function resetPortalPassword(
  accounts: UserAdministrationService,
  userId: string,
): Promise<string> {
  const password = generatePassword();
  await accounts.resetPassword(userId, password);
  return password;
}

/** Turns portal access off for every contact of a company, as a company becoming inactive does. */
export async function closeCompanyPortal(
  connection: DatabaseConnection,
  accounts: UserAdministrationService,
  companyId: string,
): Promise<number> {
  const contacts = await connection.query
    .selectFrom('contacts')
    .select(['id', 'userId'])
    .where('companyId', '=', companyId)
    .where('portalAccess', '=', true)
    .execute();
  for (const contact of contacts) {
    if (contact.userId) {
      const account = await accounts.get(str(contact.userId));
      if (account && !account.disabledAt)
        await accounts.disable(str(contact.userId));
    }
    await connection.query
      .updateTable('contacts')
      .set({ portalAccess: false, updatedAt: new Date() })
      .where('id', '=', str(contact.id))
      .execute();
  }
  return contacts.length;
}

export async function isCustomerAccount(
  connection: DatabaseConnection,
  userId: string,
): Promise<boolean> {
  return Boolean(
    await connection.query
      .selectFrom('supportCustomerAccounts')
      .select('userId')
      .where('userId', '=', userId)
      .executeTakeFirst(),
  );
}

export interface PortalCaller {
  contact: Row;
  company: Row;
}

/** The contact whose portal account `userId` is, with its company, or undefined for anyone else. */
export async function portalContactOf(
  connection: DatabaseConnection,
  userId: string,
): Promise<PortalCaller | undefined> {
  const contact = await connection.query
    .selectFrom('contacts')
    .selectAll()
    .where('userId', '=', userId)
    .executeTakeFirst();
  if (!contact) return undefined;
  const company = await connection.query
    .selectFrom('companies')
    .selectAll()
    .where('id', '=', str(contact.companyId))
    .executeTakeFirst();
  return company ? { contact, company } : undefined;
}

/** Whether a portal contact may use the portal now: access on, still employed, the company active. */
export function portalAdmitted(
  caller: PortalCaller | undefined,
): caller is PortalCaller {
  return Boolean(
    caller?.contact.portalAccess &&
    caller.contact.employed &&
    caller.company.status === 'active',
  );
}

const accessDenied = () =>
  new ApiError({
    status: 'PERMISSION_DENIED',
    reason: 'PORTAL_ACCESS_DENIED',
    domain: SUPPORT_DOMAIN,
    message: 'The customer portal is for customers who may sign in to it.',
  });
/** The portal as a whole is off: told apart from `accessDenied`, which is about this person. */
const portalClosed = () =>
  new ApiError({
    status: 'PERMISSION_DENIED',
    reason: 'PORTAL_CLOSED',
    domain: SUPPORT_DOMAIN,
    message: 'The customer portal is closed for now.',
  });

export async function portalAccess(
  connection: DatabaseConnection,
  caller: PortalCaller | undefined,
) {
  if (!portalAdmitted(caller)) return accessDenied();
  if (!(await portalEnabled(connection))) return portalClosed();
  return caller;
}

/**
 * Whether a portal contact sees a ticket: one submitted in the portal, theirs or, when the company shares tickets,
 * their company's — the rule of the portal's ticket routes.
 */
export function portalSeesTicket(
  caller: { contact: Row; company: Row },
  ticket: Row,
): boolean {
  if (ticket.source !== 'portal') return false;
  if (str(ticket.contactId) === str(caller.contact.id)) return true;
  return (
    Boolean(caller.company.shareTickets) &&
    str(ticket.companyId) === str(caller.company.id)
  );
}
