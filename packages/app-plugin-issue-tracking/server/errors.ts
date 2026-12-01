/**
 * A tracker's refusal, by its own code (`GITHUB_UNAUTHORIZED`, `LINEAR_RATE_LIMITED`…). Each platform plugin throws its
 * codes through this or a subclass; anything but `IssueGoneError` is the connection's trouble.
 */
export class IssueTrackerError extends Error {
  public override readonly name: string = 'IssueTrackerError';

  public constructor(
    public readonly code: string,
    public readonly status: number,
    message: string = `The platform answered ${code} (${status}).`,
    /** A bounded, redacted diagnostic from the platform, for server logs. */
    public readonly detail?: string | undefined,
  ) {
    super(message);
  }
}

/**
 * The issue is gone, or out of the credentials' reach: the link's trouble, not the connection's. `code` is the
 * platform's own, such as `GITHUB_NOT_FOUND`.
 */
export class IssueGoneError extends IssueTrackerError {
  public override readonly name: string = 'IssueGoneError';

  public constructor(code: string, status = 404, detail?: string) {
    super(code, status, `The issue is gone or out of reach (${code}).`, detail);
  }
}

/** Why the service refused a call; a business maps each code to its own error. */
export type IssueTrackingErrorCode =
  /** No registered tracker has this platform id. */
  | 'PLATFORM_NOT_REGISTERED'
  /** No enabled connection of the platform with this id. */
  | 'CONNECTION_NOT_FOUND'
  /** The platform reads no issue in the text. */
  | 'INVALID_REF'
  /** The platform would not take this as a container. */
  | 'INVALID_CONTAINER'
  /** Files were given for a platform whose new issues take none. */
  | 'FILES_NOT_SUPPORTED'
  /** The issue already has a subject of this type; `details` names it. */
  | 'ISSUE_ALREADY_LINKED'
  | 'LINK_NOT_FOUND';

export class IssueTrackingError extends Error {
  public override readonly name: string = 'IssueTrackingError';

  public constructor(
    public readonly code: IssueTrackingErrorCode,
    message: string,
    public readonly details?: Readonly<Record<string, string>> | undefined,
  ) {
    super(message);
  }
}

export function isIssueTrackingError(
  error: unknown,
  code?: IssueTrackingErrorCode,
): error is IssueTrackingError {
  return (
    error instanceof IssueTrackingError &&
    (code === undefined || error.code === code)
  );
}
