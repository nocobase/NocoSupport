// Addresses a link may hold; one typed without its scheme is taken as a web address.
const SCHEME = /^(?:https?:|mailto:)/iu;
const ANY_SCHEME = /^[a-z][a-z\d+.-]*:/iu;

/** What is typed as the address of a link, as one; nothing when it names anything other than the web or mail. */
export function linkAddress(typed: string): string | null {
  const text = typed.trim();
  if (!text) return null;
  if (SCHEME.test(text)) return text;
  if (ANY_SCHEME.test(text)) return null;
  return text.includes('@') && !text.includes('/')
    ? `mailto:${text}`
    : `https://${text}`;
}
