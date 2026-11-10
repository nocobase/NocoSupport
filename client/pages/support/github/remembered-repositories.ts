import { useEffect } from 'react';

export interface GithubRepository {
  /** What the field takes: `owner/repository`, or a Linear team's key. */
  readonly fullName: string;
  readonly private: boolean;
  /** What people read, where it differs: a Linear team's name. */
  readonly name?: string;
}

/**
 * The last list each source answered, for this page's life: a field that opens again shows it at once, its marks
 * included, while it is read again, rather than waiting a second on GitHub each time.
 */
const remembered = new Map<string, readonly GithubRepository[]>();

/** Remembers a source's answer, and answers what was remembered until there is one. */
export function useRememberedRepositories(
  source: string,
  answered: readonly GithubRepository[] | undefined,
): readonly GithubRepository[] {
  useEffect(() => {
    if (answered) remembered.set(source, answered);
  }, [source, answered]);
  return answered ?? remembered.get(source) ?? [];
}
