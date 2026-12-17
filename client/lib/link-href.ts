/**
 * Where an address opens, as a web link: "https://" is added when it has no scheme; empty when it is not an http(s)
 * address ("ms-word:", "file:", "data:", "javascript:"…), which is then shown as plain text, never as a link.
 */
export function linkHref(url: string): string | undefined {
  const href = hasScheme(url) ? url : `https://${url}`;
  try {
    const { protocol } = new URL(href);
    return protocol === 'http:' || protocol === 'https:' ? href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Whether an address starts with a scheme ("https:", "vscode:"). A domain's port ("example.com:8080/x") is not one,
 * but only a dotted host followed by its digits and the end of the authority: "vscode:123@host" keeps its scheme.
 */
export function hasScheme(url: string): boolean {
  return (
    /^[a-z][a-z\d+.-]*:/iu.test(url) &&
    !/^[a-z\d-]+(?:\.[a-z\d-]+)+:\d+(?:[/?#]|$)/iu.test(url)
  );
}
