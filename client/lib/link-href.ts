/**
 * Where an address opens, as a web link: "https://" is added when it has no scheme; empty when it is not an http(s)
 * address ("ms-word:", "file:", "data:", "javascript:"…), which is then shown as plain text, never as a link.
 */
export function linkHref(url: string): string | undefined {
  // A scheme before the address, but not a host's port ("example.com:8080").
  const href = /^[a-z][a-z\d+.-]*:(?!\d)/iu.test(url) ? url : `https://${url}`;
  try {
    const { protocol } = new URL(href);
    return protocol === 'http:' || protocol === 'https:' ? href : undefined;
  } catch {
    return undefined;
  }
}
