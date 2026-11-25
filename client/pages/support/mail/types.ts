import type { AttachedFile } from '../attachments/types.js';
import type {
  MailAccountView,
  MailIdentity,
  MailProviderView,
} from '@nocobase/app-plugin-mail/client';
import type { MailMessage } from '@nocobase/app-plugin-mail';
import type { CompanyLogo } from '../types.js';
import type { Priority } from '../values.js';
export interface Mailbox {
  id: string;
  serviceUserId: string;
  accountId: string;
  identityId: string;
  address: string;
  displayName: string;
  enabled: boolean;
  serviceId: string | null;
  priority: Priority;
  tagIds: string[];
  /** Senders whose mail goes straight to ignored mail unless they are contacts: addresses, or `@domain`. */
  ignoredSenders: string[] | null;
  acknowledge: boolean;
  /** The acknowledgement by language; the server answers every language, a new mailbox sends none. */
  acks: Readonly<Record<string, string>>;
  syncError: string | null;
  /** The demo dataset's mailbox, which takes in and sends no mail. */
  demo?: boolean;
}
export interface MailServerInput {
  name: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  sentCopyMode: 'server' | 'client';
}
export interface MailServer extends MailServerInput {
  id: string;
  key: string;
}
export interface AccountOptions {
  accounts: MailAccountView[];
  identities: MailIdentity[];
  providers: MailProviderView[];
}
export interface PendingMail {
  id: string;
  mailboxId: string;
  state: string;
  reason: string | null;
  subject: string;
  from?: { address: string; name?: string };
  preview: string;
  createdAt: string;
  receivedAt?: string;
  ignoredAt?: string | null;
  /** Who ignored it by hand; null when a filter did. */
  ignoredBy?: { id: string; name: string } | null;
  /** How processed mail went into its ticket, and who did it by hand. */
  outcome?: 'created' | 'added' | null;
  processedAt?: string | null;
  processedBy?: { id: string; name: string } | null;
  /** The ticket processed mail went into. */
  ticket?: { id: string; number: number; title: string } | null;
  /** The support mailbox it came to. */
  mailbox?: { id: string; address: string; displayName: string } | null;
  hasAttachments: boolean;
}
export interface PendingDetail extends PendingMail {
  snapshot: { message: MailMessage; ready: boolean };
  /** Its attachments, opened from Mail until the mail is claimed, each with why the upload policy will leave it out. */
  files: (AttachedFile & { refusal?: RefusedFile['reason'] | null })[];
  /** When the text in `snapshot` is only its beginning: the whole text's length, and where it is read. */
  fullBody: FullBody | null;
  /** A reply's text without the earlier mail it quotes, as its ticket would keep it; null when there is none. */
  replyText?: string | null;
  /** The ticket it replies to but did not go into on its own: closed, or its sender not one of its contacts. */
  ticket: { id: string; number: number; title: string } | null;
  /** Waiting mail whose thread names several tickets (its subject's number and the mail it replies to disagree). */
  tickets?: {
    id: string;
    number: number;
    title: string;
    /** How it is named: the mail answers one of its messages, has one in its thread, or the subject has its number. */
    via: ('reply' | 'thread' | 'subject')[];
  }[];
  /** Processed mail: who made it a ticket by hand (nobody when it went in on its own), and when. */
  processedBy?: { id: string; name: string } | null;
  processedAt?: string | null;
  /** The one active contact with the sender's address, of an active company: where the claim form starts. */
  senderContact: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    jobTitle: string | null;
    company: { id: string; name: string; logo: CompanyLogo | null };
  } | null;
}
/** How a retry went: processed into a ticket, or still waiting and why. */
export interface RetryResult {
  id: string;
  state: string;
  reason: string | null;
  outcome: 'created' | 'added' | null;
  ticket: { id: string; number: number; title: string } | null;
}
/** A mail's whole text, of which only the beginning is shown. */
export interface FullBody {
  length: number;
  url: string;
}
export interface Delivery {
  id: string;
  entryId: string | null;
  status: string;
  error: string | null;
  canRetry: boolean;
  refreshUnavailable?: boolean;
  createdAt: string;
  deliveryError?: { rejectedRecipients?: readonly string[] };
  /** Whom it went to and was copied to, once composed. */
  to?: MailAddress[];
  cc?: MailAddress[];
  /** An acknowledgement's text as it went. */
  text?: string | null;
}
export interface TicketMail {
  deliveries: Delivery[];
  followers: { id: string; contactId: string }[];
  mergedIntoId: string | null;
  /** The number of the ticket it was merged into; absent from an older server. */
  mergedIntoNumber?: number | null;
  /** The ticket's messages shown cut short, and their mail's whole text. */
  cutBodies: (FullBody & { entryId: string })[];
  /** The customer messages made from mail whose body could not be downloaded. */
  missingBodies: string[];
  /** Who each customer message that came by mail was from and copied to. */
  envelopes?: (MailEnvelope & { entryId: string })[];
  /** The messages from replies shown without the earlier mail they quoted, and where the whole mail is read. */
  quoteHidden?: { entryId: string; url: string }[];
  /** The attachments each message's mail had that the upload policy left out of the ticket. */
  refusedFiles?: { entryId: string; files: RefusedFile[] }[];
}
/** An attachment left out of a ticket, and why. */
export interface RefusedFile {
  name: string;
  reason:
    | 'FILE_TYPE_BLOCKED'
    | 'FILE_TOO_LARGE'
    | 'FILE_TYPE_MISMATCH'
    | 'MAIL_TOO_MANY_ATTACHMENTS'
    // A group's message: more files than one message holds, or one the channel did not hand over.
    | 'FILES_TOO_MANY'
    | 'FILE_NOT_FETCHED';
}
export interface MailAddress {
  address: string;
  name?: string;
}
export interface MailEnvelope {
  from: MailAddress | null;
  /** Whom a reply was sent to; a customer's mail says only whom it was copied to. */
  to?: MailAddress[];
  cc: MailAddress[];
}
