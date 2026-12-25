// A web page as a knowledge article: its title, and its main text as Markdown, without what every page of the site
// repeats (navigation, sidebars, headers and footers). Also the pages a sitemap lists.

import { JSDOM } from 'jsdom';

const MOST_CHARACTERS = 100_000;
const MOST_SITEMAPS = 20;

/** Where a site's main text usually is, most particular first; the body when none is there. */
const MAIN = [
  'main article',
  'article',
  '.vp-doc',
  '.markdown-body',
  '.theme-doc-markdown',
  'main',
  '[role="main"]',
  '#content',
  '.content',
];
/** What is around the text rather than part of it. */
const CHROME =
  'script, style, noscript, template, iframe, form, nav, header, footer, aside, button, svg, [role="navigation"], [aria-hidden="true"], [data-pagefind-ignore], .sidebar, .toc, .table-of-contents, .edit-link, .prev-next, .pager, .header-anchor, .anchor, .hash-link, .code-toolbar, .code-header, .code-title, .copy-button';

/** A heading's own link to itself, such as the `#` many documentation sites put before or after it. */
const isSelfLink = (element: Element): boolean =>
  element.tagName.toLowerCase() === 'a' &&
  (element.getAttribute('href') ?? '').startsWith('#') &&
  /^[#¶§\s]*$/u.test(element.textContent ?? '');

export interface PageText {
  readonly title: string;
  readonly markdown: string;
  /**
   * The site's menus as this page shows them: for each of its `<nav>` elements, the addresses it links to on its own
   * site, in order, each once, without a fragment or a query. `menuOrder` merges them across pages.
   */
  readonly menus: readonly (readonly string[])[];
}

/** For each `<nav>` of a document, the same-site pages it links to, in order. */
function menusOf(document: Document, url: string): string[][] {
  const origin = new URL(url).origin;
  return [...document.querySelectorAll('nav')]
    .map((nav) => {
      const seen = new Set<string>();
      for (const link of nav.querySelectorAll('a[href]')) {
        let target: URL;
        try {
          target = new URL(link.getAttribute('href') ?? '', url);
        } catch {
          continue;
        }
        if (target.origin !== origin) continue;
        target.hash = '';
        target.search = '';
        seen.add(target.href);
      }
      return [...seen];
    })
    .filter((menu) => menu.length > 0);
}

/**
 * Merges the menus pages show into one order of the site, menu by menu: an address not met before goes right after
 * the one before it in its menu, or, ahead of the first one already met, right before that one; a menu with nothing
 * met yet goes at the end. A site whose top menu lists its sections, and whose section menus start at the section and
 * list its pages, comes out section by section, each in its own order.
 */
export function menuOrder(menus: readonly (readonly string[])[]): string[] {
  const order: string[] = [];
  const known = new Set<string>();
  const put = (url: string, at: number) => {
    order.splice(at, 0, url);
    known.add(url);
  };
  for (const menu of menus) {
    const first = menu.findIndex((url) => known.has(url));
    if (first > 0) {
      const before = menu.slice(0, first).filter((url) => !known.has(url));
      const at = order.indexOf(menu[first] ?? '');
      before.forEach((url, offset) => put(url, at + offset));
    }
    let after: string | null = null;
    for (const url of menu.slice(Math.max(first, 0))) {
      if (!known.has(url))
        put(url, after === null ? order.length : order.indexOf(after) + 1);
      after = url;
    }
  }
  return order;
}

const squash = (text: string): string => text.replace(/\s+/gu, ' ');

function inline(node: Node, base: string): string {
  if (node.nodeType === 3) return squash(node.textContent ?? '');
  if (node.nodeType !== 1) return '';
  const element = node as Element;
  const tag = element.tagName.toLowerCase();
  const inner = () =>
    [...element.childNodes].map((child) => inline(child, base)).join('');
  switch (tag) {
    case 'br':
      return '\n';
    case 'img':
      return '';
    case 'code':
      return `\`${(element.textContent ?? '').trim()}\``;
    case 'strong':
    case 'b': {
      const text = inner().trim();
      return text ? `**${text}**` : '';
    }
    case 'em':
    case 'i': {
      const text = inner().trim();
      return text ? `*${text}*` : '';
    }
    case 'a': {
      const text = inner().trim();
      const href = element.getAttribute('href');
      if (!text) return '';
      const trimmed = href?.trim();
      if (!trimmed || trimmed.startsWith('#')) return text;
      // Only web links are kept: any other scheme (`javascript:` in any case or spacing, `data:`, `vbscript:`) is
      // the text alone.
      try {
        const url = new URL(trimmed, base);
        return url.protocol === 'http:' || url.protocol === 'https:'
          ? `[${text}](${url.href})`
          : text;
      } catch {
        return text;
      }
    }
    default:
      return inner();
  }
}

function blocks(element: Element, base: string): string[] {
  const out: string[] = [];
  let line = '';
  const flush = () => {
    const text = line.trim();
    if (text) out.push(text);
    line = '';
  };
  for (const node of [...element.childNodes]) {
    if (node.nodeType !== 1) {
      line += inline(node, base);
      continue;
    }
    const child = node as Element;
    const tag = child.tagName.toLowerCase();
    if (/^h[1-6]$/u.test(tag)) {
      flush();
      const text = inline(child, base).trim();
      if (text) out.push(`${'#'.repeat(Number(tag[1]))} ${text}`);
    } else if (tag === 'p') {
      flush();
      const text = inline(child, base).trim();
      if (text) out.push(text);
    } else if (tag === 'pre') {
      flush();
      const code = child.querySelector('code');
      const language =
        /language-([\w-]+)/u.exec(code?.className ?? child.className)?.[1] ??
        (code?.getAttribute('data-language') ||
          child.getAttribute('data-language') ||
          '');
      const text = (child.textContent ?? '').replace(/\n+$/u, '');
      // Longer than any run of backticks the code holds, so that a code block showing Markdown ends where it ends.
      const longest = Math.max(
        0,
        ...(text.match(/`+/gu) ?? []).map((run) => run.length),
      );
      const fence = '`'.repeat(Math.max(3, longest + 1));
      out.push(`${fence}${language}\n${text}\n${fence}`);
    } else if (tag === 'ul' || tag === 'ol') {
      flush();
      let index = 0;
      const items: string[] = [];
      for (const item of [...child.children]) {
        if (item.tagName.toLowerCase() !== 'li') continue;
        index += 1;
        const marker = tag === 'ol' ? `${index}.` : '-';
        // What an item holds past its first line, nested lists included, is indented under its marker.
        const text = blocks(item, base).join('\n');
        items.push(`${marker} ${text}`.replace(/\n/gu, '\n  '));
      }
      if (items.length) out.push(items.join('\n'));
    } else if (tag === 'blockquote') {
      flush();
      const text = blocks(child, base).join('\n\n');
      if (text) out.push(text.replace(/^/gmu, '> '));
    } else if (tag === 'table') {
      flush();
      const rows = [...child.querySelectorAll('tr')].map((row) =>
        [...row.querySelectorAll('th, td')].map((cell) =>
          inline(cell, base).trim().replace(/\|/gu, '\\|'),
        ),
      );
      const width = Math.max(0, ...rows.map((row) => row.length));
      if (rows.length && width) {
        const [head = [], ...body] = rows;
        const pad = (row: string[]) =>
          `| ${[...row, ...Array<string>(width - row.length).fill('')].join(' | ')} |`;
        out.push(
          [pad(head), `|${' --- |'.repeat(width)}`, ...body.map(pad)].join(
            '\n',
          ),
        );
      }
    } else if (tag === 'hr') {
      flush();
      out.push('---');
    } else if (
      [
        'div',
        'section',
        'article',
        'main',
        'li',
        'details',
        'summary',
        'dl',
        'dd',
        'dt',
        'figure',
        'figcaption',
      ].includes(tag)
    ) {
      flush();
      out.push(...blocks(child, base));
    } else line += inline(child, base);
  }
  flush();
  return out;
}

/** A page's title and main text; the text is empty when there is nothing to read without running its scripts. */
export function pageText(html: string, url: string): PageText {
  const { document } = new JSDOM(html, { url }).window;
  // Before anything is taken away, the menus go with the page as they are.
  const menus = menusOf(document, url);
  const main =
    MAIN.map((selector) => document.querySelector(selector)).find(
      (found) => (found?.textContent ?? '').trim().length > 0,
    ) ?? document.body;
  for (const element of [...(main?.querySelectorAll('a') ?? [])])
    if (isSelfLink(element)) element.remove();
  // Before the chrome goes: some sites put the page's heading in a header of its own.
  const heading = main?.querySelector('h1')?.textContent?.trim();
  for (const element of [...(main?.querySelectorAll(CHROME) ?? [])])
    element.remove();
  // The page's own heading; else what it names itself for sharing; else its tab title without the site's name.
  const title = squash(
    heading ||
      document
        .querySelector('meta[property="og:title"]')
        ?.getAttribute('content')
        ?.trim() ||
      document.querySelector('h1')?.textContent?.trim() ||
      document.title.trim().split(/\s+[|\-–—]\s+/u)[0] ||
      new URL(url).pathname,
  )
    .trim()
    .slice(0, 500);
  if (!main) return { title, markdown: '', menus };
  const markdown = blocks(main, url)
    .join('\n\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim()
    .slice(0, MOST_CHARACTERS);
  return { title, markdown, menus };
}

/**
 * The pages a sitemap lists, and the sitemaps a sitemap index lists, read in turn. Only addresses `own` accepts count:
 * a sitemap does not send this server to another site.
 */
export async function sitemapPages(
  read: (url: string) => Promise<string>,
  url: string,
  own: (url: string) => boolean,
): Promise<string[]> {
  const pages: string[] = [];
  const queue = [url];
  const seen = new Set<string>();
  while (queue.length && seen.size < MOST_SITEMAPS) {
    const next = queue.shift()!;
    if (seen.has(next)) continue;
    seen.add(next);
    const { document } = new JSDOM(await read(next), {
      contentType: 'text/xml',
    }).window;
    const locations = (selector: string) =>
      [...document.querySelectorAll(selector)]
        .map((element) => element.textContent?.trim() ?? '')
        .filter((address) => address && own(address));
    queue.push(...locations('sitemap > loc'));
    pages.push(...locations('url > loc'));
  }
  return [...new Set(pages)];
}
