import { useEffect, useRef, useSyncExternalStore } from 'react';

/** What to open the composer with: a reply or a note, words to start from, and how a reply should go. */
export interface ComposerRequest {
  readonly mode: 'reply' | 'note';
  /** Put beside whatever is already written, never over it. */
  readonly text?: string;
  readonly action?: 'reply' | 'wait' | 'done' | 'close';
  /** Ask an agent to draft the reply as the box opens, as the assistant panel's Draft a reply does. */
  readonly draft?: boolean;
}

const listeners = new Set<
  (ticketId: string, request: ComposerRequest) => void
>();

/** Asks the ticket's composer to open, as a next step on the Agent card does: the card and the composer are apart. */
export function askComposer(ticketId: string, request: ComposerRequest): void {
  for (const listener of [...listeners]) listener(ticketId, request);
}

/** For the composer: `onRequest` whenever something on its ticket's page asks it to open. */
export function useComposerRequests(
  ticketId: string,
  onRequest: (request: ComposerRequest) => void,
): void {
  const latestRef = useRef(onRequest);
  useEffect(() => {
    latestRef.current = onRequest;
  });
  useEffect(() => {
    const listener = (id: string, request: ComposerRequest) => {
      if (id === ticketId) latestRef.current(request);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [ticketId]);
}

/** Whether the ticket's composer can send a reply now, and, when not, why, in the words its Reply tab shows. */
export interface ReplyAvailability {
  readonly canReply: boolean;
  readonly reason: string | null;
}

const availability = new Map<string, ReplyAvailability>();
const availabilityListeners = new Set<() => void>();
const notifyAvailability = () => {
  for (const listener of [...availabilityListeners]) listener();
};
const subscribeAvailability = (listener: () => void) => {
  availabilityListeners.add(listener);
  return () => {
    availabilityListeners.delete(listener);
  };
};

/**
 * For the composer: tells the rest of the page whether a reply can be sent, as its own Reply tab decides, so Draft a
 * reply on the assistant panel never asks for a reply the box would turn into a note.
 */
export function usePublishReplyAvailability(
  ticketId: string,
  canReply: boolean,
  reason: string | null,
): void {
  useEffect(() => {
    availability.set(ticketId, { canReply, reason });
    notifyAvailability();
  }, [ticketId, canReply, reason]);
  useEffect(
    () => () => {
      availability.delete(ticketId);
      notifyAvailability();
    },
    [ticketId],
  );
}

/** What the ticket's composer says of replying; `undefined` while no composer for it is on the page. */
export function useReplyAvailability(
  ticketId: string,
): ReplyAvailability | undefined {
  return useSyncExternalStore(subscribeAvailability, () =>
    availability.get(ticketId),
  );
}
