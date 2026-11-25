import { MOST_OUTPUT_TOKENS_OVER_MANY } from './triage.js';

/** Roomy, because a reasoning model spends these on thinking before it says anything. */
export const MOST_OUTPUT_TOKENS = 4000;
/**
 * An investigation weighs everything gathered for it before writing a note of four parts. With 4000 a reasoning model
 * was found to spend them all on thinking and answer nothing on its first attempt, time after time, so every ticket
 * waited a minute for the retry. Three times as much leaves it room, and still fits the time one call is given.
 */
export const MOST_OUTPUT_TOKENS_INVESTIGATION = 12_000;
/**
 * Work that reads many tickets at once: a reasoning model thinks for longer over them, so it is allowed more output
 * (`MOST_OUTPUT_TOKENS_OVER_MANY`) and more time, which it was found to need: over 90 seconds for 16000 tokens. Within
 * the lease.
 */
export const OVER_MANY_TICKETS: ReadonlySet<string> = new Set([
  'grouping',
  'insight',
]);

/**
 * How much a queued run of a capability may answer, so an evaluation gives the model the room the product gives it:
 * with less, a reasoning model's answer is cut off and judged the wrong shape for a fault the product does not have.
 */
export function mostOutputTokens(
  capability: string | null | undefined,
): number {
  if (capability && OVER_MANY_TICKETS.has(capability))
    return MOST_OUTPUT_TOKENS_OVER_MANY;
  return capability === 'investigation'
    ? MOST_OUTPUT_TOKENS_INVESTIGATION
    : MOST_OUTPUT_TOKENS;
}
