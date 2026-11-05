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
]);
export function useMailReason() {
  const { t } = useTranslation();
  return (reason: string | null | undefined) =>
    t(`mail.reasons.${reason && MAIL_REASONS.has(reason) ? reason : 'other'}`);
}
