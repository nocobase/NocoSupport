import { ApiClientError } from '@nocobase/app-client';

// Readers for the standard error body, `{ error: { reason, metadata, fieldViolations } }`. Pages branch on
// `reason` and on the fields a violation names, never on the English `message`.

interface ErrorBody {
  readonly error?: {
    readonly metadata?: {
      readonly record?: unknown;
      readonly fileIds?: unknown;
      readonly ticketIds?: unknown;
      /** The task that already follows an issue (`EXTERNAL_ALREADY_LINKED`). */
      readonly taskId?: unknown;
      readonly number?: unknown;
      /** The repository a platform had none of (`GITHUB_AGENT_REPO_NOT_FOUND`). */
      readonly repo?: unknown;
      /** What the platform said of a refusal (`GITHUB_REPO_FORBIDDEN`, `GITHUB_AGENT_REPO_FORBIDDEN`). */
      readonly detail?: unknown;
    };
    readonly fieldViolations?: readonly {
      readonly field?: string;
      readonly reason?: string;
      readonly description?: string;
    }[];
  };
}

function body(error: unknown): ErrorBody | undefined {
  if (!(error instanceof ApiClientError)) return undefined;
  const payload = error.payload;
  if (!payload || typeof payload !== 'object') return undefined;
  const parsed: ErrorBody = payload;
  return parsed;
}

export function statusOf(error: unknown): number | undefined {
  return error instanceof ApiClientError ? error.status : undefined;
}

export function reasonOf(error: unknown): string | undefined {
  return error instanceof ApiClientError ? error.reason : undefined;
}

/**
 * Whether a public demo (Demo Mode) refused the request's writes. The plugin tells the visitor with its own toast, read
 * from the response, so a page only puts back what it showed before asking, and says nothing of its own.
 */
export function demoRefused(error: unknown): boolean {
  return reasonOf(error) === 'DEMO_READ_ONLY';
}

/** The repository a refusal names, or ''. */
export function refusedRepo(error: unknown): string {
  const repo = body(error)?.error?.metadata?.repo;
  return typeof repo === 'string' ? repo : '';
}

/** What the platform itself said of a refusal (`metadata.detail`), such as GitHub's rule on a token; empty when nothing. */
export function refusalDetail(error: unknown): string {
  const detail = body(error)?.error?.metadata?.detail;
  return typeof detail === 'string' ? detail : '';
}

/** The fields an INVALID_INPUT (or a business field error) names, in the order the server listed them. */
export function violatedFields(error: unknown): string[] {
  return (body(error)?.error?.fieldViolations ?? [])
    .map((violation) => violation.field ?? '')
    .filter((field) => field !== '')
    .map((field) => field.replace(/^(?:json|body)\./u, ''));
}

/**
 * What an approval definition's own check said when it refused (`HOOK_REJECTED`), such as a ticket merged since the
 * draft was saved. The one server sentence a page shows as it is: the definition words it, in the viewer's language.
 */
export function hookRefusal(error: unknown): string | undefined {
  if (reasonOf(error) !== 'HOOK_REJECTED') return undefined;
  const said = (body(error)?.error?.fieldViolations ?? [])
    .map((violation) => violation.description ?? '')
    .filter((sentence) => sentence !== '');
  return said.length ? said.join(' ') : undefined;
}

/** A 409 RECORD_CHANGED answer carries the latest record, so the page can show it at once. */
export function changedRecord<T>(error: unknown): T | undefined {
  if (statusOf(error) !== 409 || reasonOf(error) !== 'RECORD_CHANGED')
    return undefined;
  const record = body(error)?.error?.metadata?.record;
  return record && typeof record === 'object' ? (record as T) : undefined;
}

/** Network failures and 5xx leave the outcome unknown: a list behind should be read again. */
export function isUncertain(error: unknown): boolean {
  const status = statusOf(error);
  return status === undefined || status >= 500;
}

/** The files a `FILE_NOT_ATTACHABLE` answer names (`metadata.fileIds`); empty when it names none. */
/** The tickets a create refused to link: gone, or not the caller's to handle. */
export function unreachableTickets(error: unknown): string[] {
  const ids = body(error)?.error?.metadata?.ticketIds;
  return Array.isArray(ids)
    ? ids.filter((id): id is string => typeof id === 'string')
    : [];
}

/** Refusals about the issue a new task would follow, each worded under `tasks.external.errors`. */
export const EXTERNAL_REASONS: ReadonlySet<string> = new Set([
  'GITHUB_NOT_CONNECTED',
  'GITHUB_NOT_FOUND',
  'GITHUB_REFUSED',
  'GITHUB_UNREACHABLE',
  'LINEAR_NOT_CONNECTED',
  'LINEAR_NOT_FOUND',
  'LINEAR_REFUSED',
  'LINEAR_UNREACHABLE',
  'JIRA_NOT_CONNECTED',
  'JIRA_NOT_FOUND',
  'JIRA_REFUSED',
  'JIRA_UNREACHABLE',
  'STUDIO_NOT_CONNECTED',
  'STUDIO_NOT_FOUND',
  'STUDIO_REFUSED',
  'STUDIO_UNREACHABLE',
  'STUDIO_OWNER_REQUIRED',
  'EXTERNAL_ALREADY_LINKED',
]);

/** The task that already follows the issue a refusal (`EXTERNAL_ALREADY_LINKED`) names, when it says. */
export function followingTask(
  error: unknown,
): { readonly id: string; readonly number: number } | undefined {
  const metadata = body(error)?.error?.metadata;
  const id = metadata?.taskId;
  const number = Number(metadata?.number);
  return typeof id === 'string' && Number.isInteger(number)
    ? { id, number }
    : undefined;
}

export function unattachableFiles(error: unknown): string[] {
  const ids = body(error)?.error?.metadata?.fileIds;
  return Array.isArray(ids)
    ? ids.filter((id): id is string => typeof id === 'string')
    : [];
}
