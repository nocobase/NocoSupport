/**
 * The logo the application shows until one is set on Appearance or in `client.app.logo`: files in `public/assets/`,
 * the NocoSupport lockup for the full logo and the NocoBase mark for the square one. It has no React dependency, so
 * `server/config/client.ts` declares the same values as the configuration's defaults and Appearance lists them.
 */
export const DEFAULT_LOGO: Readonly<
  Record<'light' | 'dark' | 'mark' | 'markDark', string>
> = Object.freeze({
  light: '/assets/nocosupport-logo.svg',
  dark: '/assets/nocosupport-logo-dark.svg',
  mark: '/assets/logo-mark.png',
  markDark: '/assets/logo-mark-dark.png',
});

/**
 * The browser tab icon until another is set, as NocoCRM's and NocoITAM's: black on a light tab bar, white on a dark one.
 * The server puts it in place of both icons index.html names, so browsers without SVG icons get none.
 */
export const DEFAULT_FAVICON = '/assets/favicon.svg';
