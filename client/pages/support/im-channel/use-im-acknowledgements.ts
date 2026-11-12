import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { useListData } from '#hooks/use-list-data';

import type { RefusedFile } from '../mail/types.js';
import { OPENING } from '../tickets/detail/translation-data.js';
import type { TicketSource } from '../tickets/types.js';
import type { AckDelivery } from './acknowledgement-lines.js';

// The channels whose bot confirms a new ticket where the customer asked.
export const IM_SOURCES: ReadonlySet<string> = new Set([
  'feishu',
  'slack',
  'whatsapp',
  'discord',
  'teams',
  'wechat',
]);

interface ThreadDelivery extends AckDelivery {
  readonly entryId: string | null;
}

interface ImThreadData {
  readonly deliveries: readonly ThreadDelivery[];
  readonly bot?: string | null;
  readonly colleagues?: readonly {
    readonly entryId: string;
    readonly name: string | null;
  }[];
  readonly refusedFiles?: readonly {
    readonly entryId: string | null;
    readonly files: readonly RefusedFile[];
  }[];
}

/** What a ticket's group says about its messages beyond their words. */
export interface ImThreadFacts {
  /** The confirmations its creation was sent. */
  readonly acks: readonly AckDelivery[];
  /** The name replies reach the customer under: the channel's bot, or WhatsApp's business account. */
  readonly bot: string | null;
  /** How each reply sent from here fared in the group, by its entry. */
  readonly replies: ReadonlyMap<string, AckDelivery>;
  /** The replies a colleague wrote in the group itself, by entry, with the name the channel gives them. */
  readonly colleagues: ReadonlyMap<string, string | null>;
  /** Files a message brought that the ticket did not take, by entry; the opening message's under `OPENING`. */
  readonly refusedFiles: ReadonlyMap<string, readonly RefusedFile[]>;
  /** Sends a failed reply or confirmation again, saying how that went. */
  readonly retry: (deliveryId: string) => Promise<void>;
}

const NONE: Omit<ImThreadFacts, 'retry'> = {
  acks: [],
  bot: null,
  replies: new Map(),
  colleagues: new Map(),
  refusedFiles: new Map(),
};

/**
 * What a ticket from a group or a chat has to say about its messages there; nothing for any other ticket. Read again
 * when the ticket changes, and every few seconds while something is still being sent.
 */
export function useImThread(
  ticketId: string,
  source: TicketSource,
  revision: number | string,
): ImThreadFacts {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const active = IM_SOURCES.has(source);
  const path = `tickets/${encodeURIComponent(ticketId)}/imThread`;
  const request = useListData<{ data: ImThreadData }>(path, { active });
  const { reload } = request;
  const retry = useCallback(
    async (deliveryId: string): Promise<void> => {
      try {
        await api.request({
          path: `${path}/deliveries/${encodeURIComponent(deliveryId)}/retry`,
          method: 'POST',
        });
        toaster.show({ type: 'success', title: t('imChannel.panel.queued') });
      } catch {
        toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
      } finally {
        reload();
      }
    },
    [api, path, reload, t, toaster],
  );
  const seenRef = useRef(revision);
  useEffect(() => {
    if (seenRef.current === revision) return;
    seenRef.current = revision;
    reload();
  }, [revision, reload]);
  const data = active ? request.data?.data : undefined;
  const sending = data?.deliveries.some(
    ({ state }) => state === 'pending' || state === 'processing',
  );
  useEffect(() => {
    if (!sending) return;
    const timer = window.setTimeout(reload, 5000);
    return () => window.clearTimeout(timer);
  }, [sending, reload, request.revision]);
  return useMemo(() => {
    if (!data) return { ...NONE, retry };
    return {
      retry,
      acks: data.deliveries.filter((delivery) => delivery.kind === 'ack'),
      bot: data.bot ?? null,
      replies: new Map(
        data.deliveries.flatMap((delivery) =>
          delivery.kind === 'reply' && delivery.entryId
            ? [[delivery.entryId, delivery] as const]
            : [],
        ),
      ),
      colleagues: new Map(
        (data.colleagues ?? []).map(({ entryId, name }) => [entryId, name]),
      ),
      refusedFiles: new Map(
        (data.refusedFiles ?? []).map(({ entryId, files }) => [
          entryId ?? OPENING,
          files,
        ]),
      ),
    };
  }, [data, retry]);
}
