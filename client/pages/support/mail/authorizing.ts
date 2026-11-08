// A mailbox being connected through its provider's sign-in page: the browser leaves for it and comes back to the new
// mailbox page (`mail.oauthReturnUrl`), which then picks up the account under the same service account. Kept in this
// tab's session storage only, for the round trip.

const KEY = 'nocosupport:mail-authorizing';
// A sign-in left open longer than this is not picked up again.
const LIFETIME_MS = 30 * 60_000;

export interface Authorizing {
  readonly serviceUserId: string;
  readonly address: string;
  readonly provider: string;
}

export function rememberAuthorizing(authorizing: Authorizing): void {
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ ...authorizing, at: Date.now() }),
    );
  } catch {
    // Without storage the account still connects; the page then asks to start again.
  }
}

export function readAuthorizing(): Authorizing | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as
      (Authorizing & { at?: number }) | null;
    if (
      !stored ||
      typeof stored.serviceUserId !== 'string' ||
      typeof stored.address !== 'string' ||
      typeof stored.provider !== 'string' ||
      Date.now() - Number(stored.at) > LIFETIME_MS
    )
      return null;
    return {
      serviceUserId: stored.serviceUserId,
      address: stored.address,
      provider: stored.provider,
    };
  } catch {
    return null;
  }
}

export function forgetAuthorizing(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to forget without storage.
  }
}
