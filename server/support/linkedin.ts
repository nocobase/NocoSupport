// A LinkedIn address, as NocoCRM reads one (server/providers/crm/linkedin.ts there): what it points at, whichever way
// it was written.

/** A scheme written before the address ("https:", "ms-word:"), but not a host's port ("linkedin.com:443"). */
const SCHEME = /^[a-z][a-z\d+.-]*:(?!\d)/iu;

/** The page an address points at: its kind as LinkedIn writes it ("in", "company", "school"…) and its name. */
function linkedinPage(
  value: unknown,
): { type: 'in' | 'company'; kind: string; name: string } | undefined {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw || /\s/u.test(raw)) return undefined;
  // Only a web address: any other scheme ("ms-word:", "file:", "data:") is not a LinkedIn page, wherever it points.
  if (SCHEME.test(raw) && !/^https?:\/\//iu.test(raw)) return undefined;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//iu.test(raw) ? raw : `https://${raw}`);
  } catch {
    return undefined;
  }
  // A user name or password before the host ("<scheme>:<payload>@linkedin.com/…") hides what the address really is.
  if (url.username || url.password) return undefined;
  const host = url.hostname.toLowerCase();
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com'))
    return undefined;
  const [kind, name] = url.pathname.split('/').filter(Boolean);
  if (!kind || !name) return undefined;
  const page = kind.toLowerCase();
  const type =
    page === 'in' || page === 'pub'
      ? 'in'
      : page === 'company' || page === 'school' || page === 'showcase'
        ? 'company'
        : undefined;
  if (!type) return undefined;
  let decoded = name;
  try {
    decoded = decodeURIComponent(name);
  } catch {
    // A malformed escape is kept as written.
  }
  return { type, kind: page, name: decoded };
}

/**
 * What a LinkedIn address points at, as "in/<name>" for a person's profile or "company/<name>" for a company's page
 * (a school's and a showcase page are pages too), whichever way it was written: with or without the scheme or "www.",
 * on a country's subdomain ("cn.linkedin.com"), with a query, a trailing slash or a further path, the name
 * percent-encoded or not. Empty when it is not a LinkedIn profile or page, including an address with another scheme
 * than http(s) or with a user name or password before its host.
 */
export function linkedinPath(value: unknown): string {
  const page = linkedinPage(value);
  return page ? `${page.type}/${page.name}` : '';
}

/**
 * The address a LinkedIn profile or page is kept as, "https://www.linkedin.com/<kind>/<name>", however it was written;
 * empty when it is not one ({@link linkedinPath}). A school's or showcase page keeps its kind, the path LinkedIn opens.
 */
export function linkedinUrl(value: unknown): string {
  const page = linkedinPage(value);
  if (!page) return '';
  const kind = page.kind === 'pub' ? 'in' : page.kind;
  return `https://www.linkedin.com/${kind}/${encodeURIComponent(page.name)}`;
}
