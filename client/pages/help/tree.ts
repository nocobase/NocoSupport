/** One row of `GET /publicHelp`: in the knowledge base's order, with the folders it is in from the top. */
export interface HelpArticle {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly folder: string | null;
  readonly folderPath: readonly string[];
  /** An uploaded file is read by the text taken out of it, as an article is. */
  readonly kind?: 'article' | 'file';
  readonly filename?: string | null;
  /** Found by a search: a line of its text around the searched words. */
  readonly excerpt?: string;
}

export type HelpNode =
  | { readonly kind: 'article'; readonly article: HelpArticle }
  | {
      readonly kind: 'folder';
      readonly name: string;
      readonly children: HelpNode[];
    };

/**
 * The help center's tree, as the knowledge base shows it: the server lists the articles in its order, so a folder
 * stands where its first article does, and the folders in it inside it. A folder with no article shows nowhere.
 */
export function helpTree(articles: readonly HelpArticle[]): HelpNode[] {
  const root: HelpNode[] = [];
  for (const article of articles) {
    let level = root;
    for (const name of article.folderPath ?? []) {
      // The folder is the last one at its level so far: articles of one folder come together.
      const last = level.at(-1);
      if (last?.kind === 'folder' && last.name === name) level = last.children;
      else {
        const folder: HelpNode = { kind: 'folder', name, children: [] };
        level.push(folder);
        level = folder.children;
      }
    }
    level.push({ kind: 'article', article });
  }
  return root;
}

/** How many articles a node holds, its folders' included. */
export function articleCount(node: HelpNode): number {
  return node.kind === 'article'
    ? 1
    : node.children.reduce((count, child) => count + articleCount(child), 0);
}
