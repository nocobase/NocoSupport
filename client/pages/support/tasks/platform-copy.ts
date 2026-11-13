import { useTranslation } from '@nocobase/i18n/client';

/** The platforms a task can follow an issue on, in the order they are offered. */
export const TASK_PLATFORMS = ['github', 'linear', 'jira', 'studio'] as const;
export type TaskPlatform = (typeof TASK_PLATFORMS)[number];

export const isTaskPlatform = (value: unknown): value is TaskPlatform =>
  (TASK_PLATFORMS as readonly unknown[]).includes(value);

/** What a platform is called, and its words where a task follows or opens an issue there. */
export interface PlatformCopy {
  readonly name: string;
  /** Add task → From an integration → the platform → … */
  readonly followItem: string;
  readonly openItem: string;
  readonly followTitle: string;
  readonly openTitle: string;
  readonly followHint: string;
  readonly openNoFiles: string;
  readonly linkLabel: string;
  readonly linkPlaceholder: string;
  readonly createLabel: string;
  readonly createPlaceholder: string;
  readonly repoInvalid: string;
  readonly repoNotFound: string;
  readonly statusFrom: string;
  readonly failed: string;
  readonly openOn: string;
  readonly copyLink: string;
  readonly linkCopied: string;
  readonly followsHint: string;
  readonly followPlaceholder: string;
  readonly openPlaceholder: string;
}

// GitHub came first and keeps its own keys; every later platform has its words under `tasks.platforms.<platform>`.
const GITHUB_KEYS: Readonly<Record<keyof PlatformCopy, string>> = {
  name: 'navigation.github',
  followItem: 'tickets.tasks.githubFollow',
  openItem: 'tickets.tasks.githubOpen',
  followTitle: 'tasks.form.followTitle',
  openTitle: 'tasks.form.openTitle',
  followHint: 'tasks.form.followHint',
  openNoFiles: 'tasks.form.openNoFiles',
  linkLabel: 'tasks.external.linkLabel',
  linkPlaceholder: 'tasks.external.linkPlaceholder',
  createLabel: 'tasks.external.createLabel',
  createPlaceholder: 'tasks.external.createPlaceholder',
  repoInvalid: 'github.repoInvalid',
  repoNotFound: 'github.repoNotFound',
  statusFrom: 'tasks.external.statusFromGithub',
  failed: 'tasks.external.failed',
  openOn: 'tasks.external.open',
  copyLink: 'tasks.external.copyLink',
  linkCopied: 'tasks.external.linkCopied',
  followsHint: 'tasks.external.followsHint',
  followPlaceholder: 'tasks.quickCreate.followPlaceholder',
  openPlaceholder: 'tasks.quickCreate.openPlaceholder',
};

const COPY_FIELDS = Object.keys(GITHUB_KEYS) as (keyof PlatformCopy)[];

/**
 * A platform's words, in the reader's language; an unknown platform reads as GitHub's. `defaultContainer`, the
 * connection's default team, makes Linear's example of an issue's ID one of that team's.
 */
export function usePlatformCopy(
  platform: string | undefined,
  defaultContainer?: string | null,
): PlatformCopy {
  const { t } = useTranslation();
  const known = isTaskPlatform(platform) ? platform : 'github';
  return Object.fromEntries(
    COPY_FIELDS.map((field) => [
      field,
      known === 'github'
        ? t(GITHUB_KEYS[field])
        : t(`tasks.platforms.${known}.${field}`, {
            example: `${defaultContainer || 'ENG'}-123`,
          }),
    ]),
  ) as unknown as PlatformCopy;
}

/** The translation key of one of a platform's words, for a list that cannot call `usePlatformCopy` per row. */
export const platformCopyKey = (
  platform: string | undefined,
  field: keyof PlatformCopy,
): string =>
  isTaskPlatform(platform) && platform !== 'github'
    ? `tasks.platforms.${platform}.${field}`
    : GITHUB_KEYS[field];

/** Whether a new issue on the platform takes the task's files: Linear's, Jira's and Studio's APIs do, GitHub's does not. */
export const platformTakesFiles = (platform: string): boolean =>
  platform === 'linear' || platform === 'jira' || platform === 'studio';

/**
 * Whether a container is written as the platform writes one: `owner/repository` on GitHub, a team's key on Linear, a
 * project's key on Jira, a project's id on NocoBase Studio (picked by its name).
 */
export function isContainer(platform: string, value: string): boolean {
  const trimmed = value.trim();
  if (platform === 'studio') return /^[A-Za-z0-9_-]{1,64}$/u.test(trimmed);
  return platform === 'linear' || platform === 'jira'
    ? /^[A-Za-z][A-Za-z0-9_]{0,9}$/u.test(trimmed)
    : /^[\w.-]+\/[\w.-]+$/u.test(trimmed);
}
