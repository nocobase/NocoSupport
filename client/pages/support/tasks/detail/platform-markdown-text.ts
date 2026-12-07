/** An HTML attribute's value, as `<img src="…">` writes it. */
const attributeOf = (tag: string, name: string): string | undefined =>
  new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'iu')
    .exec(tag)
    ?.slice(1)
    .find((value) => value !== undefined);

/**
 * An issue's `<img …>` tags as Markdown images: GitHub writes a pasted screenshot as HTML, which Markdown here never
 * renders, so it would show nothing at all.
 */
export function withMarkdownImages(text: string): string {
  return text.replace(/<img\b[^>]*>/giu, (tag) => {
    const src = attributeOf(tag, 'src');
    if (!src) return '';
    const alt = (attributeOf(tag, 'alt') ?? '').replace(/[[\]]/gu, '');
    return `![${alt}](${src.replace(/[()\s]/gu, encodeURIComponent)})`;
  });
}
