import {
  ApiClientError,
  useApiClient,
  useSubmission,
  useToaster,
} from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';

import { useListData } from '#hooks/use-list-data';

import { runLatest } from '../use-pending-outcome.js';
import { useMailReason } from './use-mail-reason.js';

/** Someone a mail reply goes to: a contact, or an address the ticket's mail was copied to that no contact has. */
export interface MailRecipient {
  readonly contactId: string | null;
  readonly name: string;
  readonly address: string;
}
export interface MailRecipients {
  /** The mailbox replies go from; one not enabled sends what is written once it is enabled again. */
  readonly mailbox: {
    readonly name: string;
    /** Its address, which the customer wrote to. */
    readonly address: string;
    readonly enabled: boolean;
  } | null;
  readonly to: MailRecipient | null;
  readonly cc: readonly MailRecipient[];
  /** Whether the Cc is, as by default, whom the customer's latest mail was copied to, rather than a person's choice. */
  readonly fromLatestMail: boolean;
  /** Whom the replies could also be copied to: the company's other contacts and the addresses its mail copied. */
  readonly options: readonly MailRecipient[];
}

export interface MailRecipientsState {
  readonly data: MailRecipients;
  readonly canEdit: boolean;
  readonly saving: boolean;
  readonly saveCc: (values: readonly string[]) => Promise<void>;
}

export const MailRecipientsContext = createContext<MailRecipientsState | null>(
  null,
);

export function useMailRecipients(): MailRecipientsState | null {
  return useContext(MailRecipientsContext);
}

/** A recipient as a choice: its address, contact or not. */
export const recipientValue = (recipient: MailRecipient): string =>
  recipient.address;

/** Whether text typed into the Cc reads as one email address. */
export const isMailAddress = (value: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value.trim());

/**
 * Whom the ticket's mail replies go to, read while the ticket has a mail thread (`enabled`) and again when the ticket
 * changes (`revision`). Changing the Cc saves at once: it is the ticket's, for every later reply.
 */
export function useMailRecipientsState(
  ticketId: string,
  {
    enabled,
    canEdit,
    revision,
    onSaved,
  }: {
    readonly enabled: boolean;
    readonly canEdit: boolean;
    readonly revision: number | string;
    /** After a change. */
    readonly onSaved?: () => void;
  },
): MailRecipientsState | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const submission = useSubmission();
  const toaster = useToaster();
  const mailReason = useMailReason();
  const request = useListData<{ data: MailRecipients }>(
    `tickets/${encodeURIComponent(ticketId)}/mailRecipients`,
    { active: enabled },
  );
  const { reload, replaceData } = request;
  const lastRevisionRef = useRef(revision);
  useEffect(() => {
    if (lastRevisionRef.current === revision) return;
    lastRevisionRef.current = revision;
    if (enabled) reload();
  }, [revision, enabled, reload]);
  const [saving, setSaving] = useState(false);
  const data = request.data?.data;
  if (!enabled || !data) return null;
  return {
    data,
    canEdit,
    saving,
    saveCc: async (values) => {
      // Nothing changed, as when typed text was no address: nothing to save.
      if (
        values.length === data.cc.length &&
        values.every((value, index) => value === data.cc[index]?.address)
      )
        return;
      // Each with the name the list knows it by; a typed address has none.
      const names = new Map(
        [...data.cc, ...data.options].map((item) => [item.address, item.name]),
      );
      const json = {
        cc: values.map((address) => ({
          address,
          ...(names.get(address) ? { name: names.get(address) } : {}),
        })),
      };
      setSaving(true);
      try {
        const result = await runLatest(
          submission,
          { ticketId, cc: values.join(',') },
          (key) =>
            api.request<{ data: MailRecipients }>({
              path: `tickets/${encodeURIComponent(ticketId)}/mailRecipients/cc`,
              method: 'PUT',
              json,
              headers: { 'Idempotency-Key': key },
            }),
        );
        if (result) replaceData(result);
        onSaved?.();
      } catch (error) {
        toaster.show({
          type: 'error',
          title: t('mail.recipients.saveFailed'),
          description:
            error instanceof ApiClientError && error.reason
              ? mailReason(error.reason)
              : undefined,
        });
        reload();
      } finally {
        setSaving(false);
      }
    },
  };
}
