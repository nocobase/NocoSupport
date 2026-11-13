/** A Markdown description's words for a preview: links as their text, its images and files left out. */
export const descriptionWords = (markdown: string): string =>
  markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/gu, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1')
    .replace(/^\s*(?:[#>]+|[-*+]|\d+\.)\s+/gmu, '')
    .replace(/[*_`~]+/gu, '')
    .trim();
