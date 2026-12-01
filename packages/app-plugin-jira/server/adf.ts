// Jira Cloud writes an issue's description in the Atlassian Document Format (ADF), a JSON tree. A link keeps Markdown,
// so a description is read as Markdown, and a new issue's Markdown is written as ADF: plain paragraphs and lines, its
// Markdown marks left as they are written, which is as much as a record's own words need.

type Node = Record<string, unknown>;

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';
const children = (node: Node): Node[] =>
  Array.isArray(node.content) ? (node.content as Node[]) : [];

/** The marks of a text node as Markdown around it. */
function marked(node: Node): string {
  let value = text(node.text);
  const marks = Array.isArray(node.marks) ? (node.marks as Node[]) : [];
  for (const mark of marks) {
    const attrs = (mark.attrs ?? {}) as Node;
    if (mark.type === 'strong') value = `**${value}**`;
    else if (mark.type === 'em') value = `*${value}*`;
    else if (mark.type === 'strike') value = `~~${value}~~`;
    else if (mark.type === 'code') value = `\`${value}\``;
    else if (mark.type === 'link' && text(attrs.href))
      value = `[${value}](${text(attrs.href)})`;
  }
  return value;
}

function inline(nodes: readonly Node[]): string {
  return nodes
    .map((node) => {
      const attrs = (node.attrs ?? {}) as Node;
      switch (node.type) {
        case 'text':
          return marked(node);
        case 'hardBreak':
          return '\n';
        case 'mention':
        case 'emoji':
          return text(attrs.text) || text(attrs.shortName);
        case 'inlineCard':
          return text(attrs.url);
        default:
          return inline(children(node));
      }
    })
    .join('');
}

function block(node: Node, depth = 0): string {
  const attrs = (node.attrs ?? {}) as Node;
  switch (node.type) {
    case 'paragraph':
      return inline(children(node));
    case 'heading':
      return `${'#'.repeat(Math.min(Number(attrs.level) || 1, 6))} ${inline(children(node))}`;
    case 'bulletList':
    case 'orderedList':
      return children(node)
        .map((item, index) => {
          const prefix = node.type === 'orderedList' ? `${index + 1}.` : '-';
          const [first, ...rest] = children(item).map((child) =>
            block(child, depth + 1),
          );
          return [
            `${'  '.repeat(depth)}${prefix} ${first ?? ''}`,
            ...rest.map((line) => `${'  '.repeat(depth + 1)}${line}`),
          ].join('\n');
        })
        .join('\n');
    case 'codeBlock':
      return `\`\`\`${text(attrs.language)}\n${inline(children(node))}\n\`\`\``;
    case 'blockquote':
      return children(node)
        .map((child) => `> ${block(child, depth)}`)
        .join('\n');
    case 'rule':
      return '---';
    // A file Jira holds: what it is called is all a link can show.
    case 'mediaSingle':
    case 'mediaGroup':
      return children(node)
        .map((media) => {
          const mediaAttrs = (media.attrs ?? {}) as Node;
          return text(mediaAttrs.alt) || text(mediaAttrs.filename);
        })
        .filter(Boolean)
        .join('\n');
    default:
      return inline(children(node));
  }
}

/** A description as Markdown; null for none. */
export function adfToMarkdown(doc: unknown): string | null {
  if (typeof doc === 'string') return doc.trim() ? doc : null;
  if (!doc || typeof doc !== 'object') return null;
  const written = children(doc as Node)
    .map((node) => block(node))
    .filter((part) => part.trim())
    .join('\n\n');
  return written.trim() ? written : null;
}

/** A line's text, its Markdown links (`[name](https://…)`, an image's too) as text with a link mark. */
function inlineOf(line: string): Node[] {
  const nodes: Node[] = [];
  const pattern = /!?\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/gu;
  let at = 0;
  for (const match of line.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > at) nodes.push({ type: 'text', text: line.slice(at, start) });
    const href = match[2] ?? '';
    nodes.push({
      type: 'text',
      text: match[1] || href,
      marks: [{ type: 'link', attrs: { href } }],
    });
    at = start + match[0].length;
  }
  if (at < line.length) nodes.push({ type: 'text', text: line.slice(at) });
  return nodes;
}

/**
 * Markdown as an ADF document: a paragraph per blank-line-separated part, a line break per line, its links as links.
 */
export function markdownToAdf(markdown: string | null): Node | null {
  if (!markdown?.trim()) return null;
  const paragraphs = markdown
    .replace(/\r\n?/gu, '\n')
    .split(/\n{2,}/u)
    .filter((part) => part.trim());
  return {
    type: 'doc',
    version: 1,
    content: paragraphs.map((part) => ({
      type: 'paragraph',
      content: part
        .split('\n')
        .flatMap((line, index) => [
          ...(index > 0 ? [{ type: 'hardBreak' }] : []),
          ...inlineOf(line),
        ]),
    })),
  };
}
