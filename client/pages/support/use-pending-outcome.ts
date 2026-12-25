import {
  PendingSubmissionError,
  type Submission,
  useSubmission,
} from '@nocobase/app-client';
import { useCallback, useRef, useState } from 'react';

/** The attempt whose result is unknown, while this page still has it (gone after a reload). */
export interface OriginalAttempt<I> {
  readonly input: I;
  /** When the attempt started (browser clock), to match it against what the server recorded. */
  readonly at: number;
}

export interface PendingOutcome<I> {
  readonly submission: Submission;
  /** The last attempt's result is unknown (5xx, timeout, lost response): its operation key is still held. */
  readonly unknown: boolean;
  readonly original: OriginalAttempt<I> | undefined;
  /** A changed input was refused while the result is unknown. */
  readonly blocked: boolean;
  /**
   * `submission.run` that remembers the attempt; a changed input while the result is unknown answers `undefined`
   * (as a busy controller does) and sets `blocked`, instead of throwing.
   */
  run<R>(
    input: I,
    execute: (key: string, signal: AbortSignal) => Promise<R>,
  ): Promise<R | undefined>;
  /** Releases the operation after the person or an authoritative read settled it (submission.md). */
  release(outcome: 'committed' | 'not-committed'): void;
}

/**
 * A submission controller for a form whose write can end with an unknown result. While the result is unknown the
 * controller refuses a changed input (submission.md); this keeps the original attempt so the page can send it again
 * with the same key, and tracks a refused change so the page can explain it instead of failing silently.
 */
export function usePendingOutcome<I>(scope: string): PendingOutcome<I> {
  const submission = useSubmission({ scope });
  const originalRef = useRef<OriginalAttempt<I> | undefined>(undefined);
  const [original, setOriginal] = useState<OriginalAttempt<I>>();
  const [blocked, setBlocked] = useState(false);
  // Whether the attempt in flight repeats an unknown one (the explanation stays up while it runs).
  const [recovering, setRecovering] = useState(false);
  const { pending } = submission;
  const run = useCallback(
    async <R>(
      input: I,
      execute: (key: string, signal: AbortSignal) => Promise<R>,
    ): Promise<R | undefined> => {
      setRecovering(pending);
      // A fresh operation: this input is the one a later Send again must repeat exactly.
      if (!pending) {
        const attempt = { input: structuredClone(input), at: Date.now() };
        originalRef.current = attempt;
        setOriginal(attempt);
      }
      try {
        const result = await submission.run(input, (key, signal) =>
          execute(key, signal),
        );
        setBlocked(false);
        return result;
      } catch (error: unknown) {
        if (error instanceof PendingSubmissionError) {
          setBlocked(true);
          return undefined;
        }
        throw error;
      }
    },
    [pending, submission],
  );
  const release = useCallback(
    (outcome: 'committed' | 'not-committed') => {
      submission.acknowledgeOutcome(outcome);
      originalRef.current = undefined;
      setOriginal(undefined);
      setBlocked(false);
    },
    [submission],
  );
  const unknown = pending && (!submission.submitting || recovering);
  return {
    submission,
    unknown,
    // Only an attempt made on this page; after a reload the controller has the key but not the input.
    original: pending ? original : undefined,
    blocked: blocked && pending,
    run,
    release,
  };
}

/**
 * Runs a write that a page repeats without asking, because repeating it is harmless: a whole value saved over the one
 * before, or an action the server takes once whatever the key. An earlier one whose result is unknown would otherwise
 * refuse every different one until the page is loaded again; here the later one takes its place. The same input again
 * keeps its key.
 */
export async function runLatest<I, R>(
  submission: Submission,
  input: I,
  execute: (key: string, signal: AbortSignal) => Promise<R>,
): Promise<R | undefined> {
  try {
    return await submission.run(input, execute);
  } catch (error: unknown) {
    if (!(error instanceof PendingSubmissionError)) throw error;
    submission.acknowledgeOutcome('not-committed');
    return submission.run(input, execute);
  }
}

/**
 * What a check found: the attempt is there, it is not, or the page cannot tell by itself (it refreshed what it
 * shows and the person looks).
 */
export type CheckResult = 'found' | 'notFound' | 'unclear';

/** Browser and server clocks differ; a record this long before the attempt started can still be it. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

/** Whether a record the server timestamped `at` could have come from the attempt. */
export function recordedSince(
  at: string,
  original: OriginalAttempt<unknown>,
): boolean {
  const time = Date.parse(at);
  return Number.isFinite(time) && time >= original.at - CLOCK_SKEW_MS;
}
