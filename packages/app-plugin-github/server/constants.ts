/** The connection platform's id, which is also the issue tracker's. */
export const GITHUB_PLATFORM = 'github';
/** The plugin's translation namespace. */
export const GITHUB_NS = '@nocobase/app-plugin-github';

/** What a GitHub connection can be switched on for; every one is on for a new connection. */
export const GITHUB_CAPABILITIES = ['issues', 'pullRequests', 'code'] as const;
export type GithubCapability = (typeof GITHUB_CAPABILITIES)[number];
