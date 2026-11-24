/** A repository the agents may read, as saved: whether the token read its contents then. Unsaved ones say nothing yet. */
export interface AgentRepo {
  readonly fullName: string;
  readonly contents?: boolean;
}

/** As the server keeps them. */
export const MOST_AGENT_REPOS = 10;

export const isRepo = (value: string): boolean =>
  /^[\w.-]+\/[\w.-]+$/u.test(value.trim());

/**
 * The list as saving sends it: a repository typed in the field but not added goes with the others, since saving with
 * it typed there reads as saving it.
 */
export function withTyped(
  value: readonly AgentRepo[],
  adding: string,
): readonly AgentRepo[] {
  const name = adding.trim();
  if (!isRepo(name) || value.length >= MOST_AGENT_REPOS) return value;
  if (value.some((repo) => repo.fullName.toLowerCase() === name.toLowerCase()))
    return value;
  return [...value, { fullName: name }];
}
