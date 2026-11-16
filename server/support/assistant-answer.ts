interface AnswerPart {
  readonly type: string;
  readonly text?: string;
  readonly data?: unknown;
}

const isTool = (part: AnswerPart): boolean =>
  part.type.startsWith('tool-') || part.type === 'dynamic-tool';

/** Whether the turn ran to its end: the plugin records the outcome on the answer. */
export function answerCompleted(parts: readonly AnswerPart[]): boolean {
  return parts.some(
    (part) =>
      part.type === 'data-turn' &&
      (part.data as { outcome?: string } | undefined)?.outcome === 'completed',
  );
}

/**
 * An assistant turn's answer: its text after the last tool call. A model narrates as it works ("I'll read the ticket
 * first…"), often in another language than the answer; those sentences come before tool calls and are not the
 * answer. Text before a last tool call that nothing follows is the answer only when the turn completed, as when it
 * answers and then writes a note; in a turn still running, stopped or failed it is narration.
 */
export function answerText(parts: readonly AnswerPart[]): string {
  const blocks: string[] = [''];
  for (const part of parts) {
    if (isTool(part)) blocks.push('');
    else if (part.type === 'text') blocks[blocks.length - 1] += part.text ?? '';
  }
  const last = blocks.at(-1)!.trim();
  if (last || blocks.length === 1 || !answerCompleted(parts)) return last;
  return (
    blocks
      .map((block) => block.trim())
      .filter(Boolean)
      .at(-1) ?? ''
  );
}
