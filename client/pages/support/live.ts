import { useRealtimeTopic } from '@nocobase/app-client';
import { useEffect, useRef } from 'react';

// The server's topics (server/providers/support-live.ts): which tickets, tasks or approvals changed, and that mail or
// form requests did.
export const TICKETS_TOPIC = 'support:tickets';
export const INTAKE_TOPIC = 'support:intake';
export const TASKS_TOPIC = 'support:tasks';
export const APPROVALS_TOPIC = 'support:approvals';
// server/providers/support-knowledge-sources.ts: an external document source changed, or its sync moved on.
export const KNOWLEDGE_SOURCES_TOPIC = 'support:knowledge-sources';

interface TicketsChanged {
  readonly ids: readonly string[];
}
interface IntakeChanged {
  readonly kind: 'mail' | 'forms';
}

// A burst of writes, such as a reply and the mail it sends, is read once.
const SETTLE_MS = 150;

/**
 * Calls back as tickets change, with their ids; with none when the change did not say which, and after the connection
 * comes back, when what was missed is not known. Not on first subscribing: the page has just read. The pages keep their
 * minute refresh for what is not announced.
 */
export function useTicketsChanged(
  onChange: (ids: readonly string[]) => void,
  enabled = true,
): void {
  const settle = useSettled(onChange);
  const readyRef = useRef(false);
  useRealtimeTopic<TicketsChanged>(
    enabled ? TICKETS_TOPIC : null,
    (event) => settle(event.payload.ids.length ? event.payload.ids : null),
    {
      onReady: () => {
        if (readyRef.current) settle(null);
        readyRef.current = true;
      },
    },
  );
}

/**
 * Calls back as tasks change, with their ids; with none when the change did not say which, and after the connection
 * comes back. A task changes on its own too, as GitHub closes an issue it follows.
 */
export function useTasksChanged(
  onChange: (ids: readonly string[]) => void,
  enabled = true,
): void {
  const settle = useSettled(onChange);
  const readyRef = useRef(false);
  useRealtimeTopic<TicketsChanged>(
    enabled ? TASKS_TOPIC : null,
    (event) => settle(event.payload.ids.length ? event.payload.ids : null),
    {
      onReady: () => {
        if (readyRef.current) settle(null);
        readyRef.current = true;
      },
    },
  );
}

/**
 * Calls back as approvals change, with their ids; with none when the change did not say which, and after the connection
 * comes back. Someone else edits, decides or comments on an approval while it is open.
 */
export function useApprovalsChanged(
  onChange: (ids: readonly string[]) => void,
  enabled = true,
): void {
  const settle = useSettled(onChange);
  const readyRef = useRef(false);
  useRealtimeTopic<TicketsChanged>(
    enabled ? APPROVALS_TOPIC : null,
    (event) => settle(event.payload.ids.length ? event.payload.ids : null),
    {
      onReady: () => {
        if (readyRef.current) settle(null);
        readyRef.current = true;
      },
    },
  );
}

/** Calls back as mail, or form requests, change, and after the connection comes back. */
export function useIntakeChanged(
  kind: IntakeChanged['kind'],
  onChange: () => void,
  enabled = true,
): void {
  const settle = useSettled(() => onChange());
  const readyRef = useRef(false);
  useRealtimeTopic<IntakeChanged>(
    enabled ? INTAKE_TOPIC : null,
    (event) => {
      if (event.payload.kind === kind) settle(null);
    },
    {
      onReady: () => {
        if (readyRef.current) settle(null);
        readyRef.current = true;
      },
    },
  );
}

/** Calls back as an external document source changes or its sync moves on, and after the connection comes back. */
export function useKnowledgeSourcesChanged(onChange: () => void): void {
  const settle = useSettled(() => onChange());
  const readyRef = useRef(false);
  useRealtimeTopic<{ readonly id: string }>(
    KNOWLEDGE_SOURCES_TOPIC,
    () => settle(null),
    {
      onReady: () => {
        if (readyRef.current) settle(null);
        readyRef.current = true;
      },
    },
  );
}

/** Gathers what comes within SETTLE_MS and calls once: with the ids, or none when any of it did not say. */
function useSettled(
  onChange: (ids: readonly string[]) => void,
): (ids: readonly string[] | null) => void {
  const latestRef = useRef(onChange);
  useEffect(() => {
    latestRef.current = onChange;
  });
  const pendingRef = useRef<{ ids: Set<string> | null } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timerRef.current), []);
  return (ids) => {
    if (!pendingRef.current) pendingRef.current = { ids: new Set() };
    if (ids === null) pendingRef.current.ids = null;
    else for (const id of ids) pendingRef.current.ids?.add(id);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const gathered = pendingRef.current;
      pendingRef.current = null;
      if (gathered) latestRef.current(gathered.ids ? [...gathered.ids] : []);
    }, SETTLE_MS);
  };
}
