/** A ticket's title from its first line. */
export function titleOf(words: string, fallback: string): string {
  const line = words.split('\n').find((candidate) => candidate.trim());
  const title = (line ?? fallback).trim();
  return title.length > 80 ? `${title.slice(0, 80)}…` : title;
}
