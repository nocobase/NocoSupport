/**
 * Whether this page is shown inside another page's frame, such as the embed code the web form's settings hand out. A
 * frame from another origin may not be read, which says it is one.
 */
export function inFrame(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * The pages another site may embed, as the server leaves them frameable (`server/support/security-headers.ts`): the
 * public web form. Paths are below the application's base path, as the router sees them.
 */
const EMBEDDABLE_PAGES: readonly string[] = ['/support-request'];

/**
 * Whether the router is showing an embeddable page inside a frame. There it stays itself whoever is signed in: a
 * customer's session must not take another site's frame to the portal, whose pages the server refuses to frame.
 */
export function isEmbeddedPublicPage(pathname: string): boolean {
  const path = pathname.replace(/\/+$/u, '') || '/';
  return EMBEDDABLE_PAGES.includes(path) && inFrame();
}
