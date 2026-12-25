import { useApiClient, useSubmission } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';

import { useListData } from '#hooks/use-list-data';

import { runLatest } from '../use-pending-outcome.js';
import type {
  Delivery,
  FullBody,
  MailEnvelope,
  RefusedFile,
  TicketMail,
} from './types.js';

/**
 * A ticket's mail as its timeline shows it: each reply's send beside that reply, the acknowledgement beside the
 * ticket's creation, where a merged ticket went, and how many contacts later replies are copied to.
 */
export interface TicketMailState {
  readonly byEntry: ReadonlyMap<string, Delivery>;
  /** Sends that are no reply of a person's, as the acknowledgement of a new ticket. */
  readonly acknowledgements: readonly Delivery[];
  readonly followers: number;
  readonly mergedIntoId: string | null;
  readonly mergedIntoNumber: number | null;
  /** The customer messages shown cut short, by entry, with their mail's whole text. */
  readonly cutBodies: ReadonlyMap<string, FullBody>;
  /** The customer messages made from mail whose body could not be downloaded, by entry. */
  readonly missingBodies: ReadonlySet<string>;
  /** Who the customer messages that came by mail were from and copied to, by entry. */
  readonly envelopes: ReadonlyMap<string, MailEnvelope>;
  /** The customer messages from replies shown without the mail they quoted: where each whole mail is read, by entry. */
  readonly quoteHidden: ReadonlyMap<string, string>;
  /** The attachments left out of the customer messages that came by mail, by entry. */
  readonly refusedFiles: ReadonlyMap<string, readonly RefusedFile[]>;
  /** Whoever may handle the ticket and retry sends. */
  readonly canRetry: boolean;
  readonly busy: boolean;
  readonly error: unknown;
  readonly retry: (deliveryId: string) => Promise<void>;
}

export const TicketMailContext = createContext<TicketMailState | null>(null);

export function useTicketMail(): TicketMailState | null {
  return useContext(TicketMailContext);
}

// While a send is still on its way, how soon its outcome is read again.
const PENDING_REFRESH_MS = 10_000;

/**
 * Reads the ticket's mail when it has any (`enabled`), again when the ticket changes (`revision`), and every ten seconds
 * while a send is under way. Nothing for a ticket without mail.
 */
export function useTicketMailState(
  ticketId: string,
  {
    enabled,
    canHandle,
    revision,
  }: {
    readonly enabled: boolean;
    readonly canHandle: boolean;
    readonly revision: number | string;
  },
): TicketMailState | null {
  const api = useApiClient();
  const submission = useSubmission();
  const retryGrant = useCan({
    resource: { type: 'resource', id: 'support.mailOperations' },
    action: 'retry',
  });
  const request = useListData<{ data: TicketMail }>(
    `tickets/${encodeURIComponent(ticketId)}/mail`,
    { active: enabled },
  );
  const { reload } = request;
  const lastRevisionRef = useRef(revision);
  useEffect(() => {
    if (lastRevisionRef.current === revision) return;
    lastRevisionRef.current = revision;
    if (enabled) reload();
  }, [revision, enabled, reload]);
  const data = request.data?.data;
  const underWay = data?.deliveries.some((d) =>
    ['unsubmitted', 'pending', 'submitting'].includes(d.status),
  );
  useEffect(() => {
    if (!underWay) return;
    const timer = window.setTimeout(reload, PENDING_REFRESH_MS);
    return () => window.clearTimeout(timer);
  }, [underWay, reload, request.revision]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  if (!enabled || !data) return null;
  const byEntry = new Map<string, Delivery>();
  const acknowledgements: Delivery[] = [];
  for (const delivery of data.deliveries)
    if (delivery.entryId) byEntry.set(delivery.entryId, delivery);
    else acknowledgements.push(delivery);
  return {
    byEntry,
    acknowledgements,
    followers: data.followers.length,
    mergedIntoId: data.mergedIntoId,
    mergedIntoNumber: data.mergedIntoNumber ?? null,
    cutBodies: new Map(
      (data.cutBodies ?? []).map(({ entryId, ...body }) => [entryId, body]),
    ),
    missingBodies: new Set(data.missingBodies ?? []),
    envelopes: new Map(
      (data.envelopes ?? []).map(({ entryId, ...envelope }) => [
        entryId,
        envelope,
      ]),
    ),
    quoteHidden: new Map(
      (data.quoteHidden ?? []).map(({ entryId, url }) => [entryId, url]),
    ),
    refusedFiles: new Map(
      (data.refusedFiles ?? []).map(({ entryId, files }) => [entryId, files]),
    ),
    canRetry: canHandle && retryGrant.can,
    busy,
    error,
    retry: async (deliveryId) => {
      setBusy(true);
      setError(undefined);
      try {
        await runLatest(submission, { ticketId, id: deliveryId }, (key) =>
          api.request({
            path: `tickets/${encodeURIComponent(ticketId)}/mail/${encodeURIComponent(deliveryId)}/retry`,
            method: 'POST',
            json: {},
            headers: { 'Idempotency-Key': key },
          }),
        );
        reload();
      } catch (e) {
        setError(e);
        // It may have been taken all the same: what shows is read again.
        reload();
      } finally {
        setBusy(false);
      }
    },
  };
}
