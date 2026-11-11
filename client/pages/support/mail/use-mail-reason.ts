import type { PendingMail } from './types.js';
import { useTranslation } from '@nocobase/i18n/client';
export const MAIL_REASONS = new Set([
  'MAIL_SENDER_UNKNOWN',
  'MAIL_CONTACT_INACTIVE',
  'MAIL_CONTENT_INCOMPLETE',
  'MAIL_PROCESSING_FAILED',
  'MAIL_SYNC_FAILED',
  'MAIL_THREAD_NOT_FOUND',
  'MAIL_THREAD_FORBIDDEN',
  'MAIL_THREAD_CONFLICT',
  'MAIL_TICKET_CLOSED',
  'MAILBOX_DISABLED',
  'MAIL_SUBMIT_UNCERTAIN',
  'SMTP_RECIPIENTS_REJECTED',
  'MAIL_RETRY_NOT_ELIGIBLE',
  'MAIL_MERGE_CUSTOMER_MISMATCH',
  'MAIL_MERGE_SELF',
  'MAIL_ALREADY_MERGED',
  'MAIL_CONTACT_INVALID',
  'MAIL_ACCOUNT_INVALID',
  'MAIL_ACCOUNT_INACTIVE',
  'MAIL_SERVICE_USER_REQUIRED',
  'MAIL_TOO_MANY_ATTACHMENTS',
  'FILE_TOO_LARGE',
  'MAIL_SERVER_IN_USE',
  'MAIL_SERVER_NOT_FOUND',
  'MAIL_ADDRESS_TAKEN',
  'MAIL_CONTACT_EMAIL_DIFFERS',
  'MAIL_CONTACT_EMAIL_TAKEN',
  'MAIL_CC_INVALID',
  'MAIL_IGNORED',
  'MAIL_FILTERED',
  'MAIL_SENDER_IGNORED',
]);
export function useMailReason() {
  const { t } = useTranslation();
  return (reason: string | null | undefined) =>
    t(`mail.reasons.${reason && MAIL_REASONS.has(reason) ? reason : 'other'}`);
}

/**
 * Why a mail is where it is: for ignored mail, why it was ignored, by the automatic filter, its mailbox's ignored
 * senders or a person, rather than
 * why it waited before someone set it aside; for waiting mail, why it waits.
 */
export function ignoredReason(
  mail: Pick<PendingMail, 'state' | 'reason'>,
  reason: (code: string | null | undefined) => string,
  t: (key: string) => string,
): string {
  if (mail.state !== 'ignored') return reason(mail.reason);
  return mail.reason === 'MAIL_FILTERED' ||
    mail.reason === 'MAIL_SENDER_IGNORED'
    ? reason(mail.reason)
    : t('mail.ignoredByPerson');
}
