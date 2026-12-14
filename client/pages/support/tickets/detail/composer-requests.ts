import { useEffect, useRef } from 'react';

/** What to open the composer with: a reply or a note, words to start from, and how a reply should go. */
export interface ComposerRequest {
  readonly mode: 'reply' | 'note';
  /** Put beside whatever is already written, never over it. */
  readonly text?: string;
  readonly action?: 'reply' | 'wait' | 'done' | 'close';
  /** Ask an agent to draft the reply as the box opens. */
  readonly draft?: boolean;
}

const listeners = new Set<
  (ticketId: string, request: ComposerRequest) => void
>();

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
