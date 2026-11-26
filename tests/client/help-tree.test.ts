import { expect, it } from 'vitest';

import {
  articleCount,
  helpTree,
  type HelpArticle,
} from '../../client/pages/help/tree.js';

const article = (id: string, folderPath: string[]): HelpArticle => ({
  id,
  title: id,
  summary: '',
  folder: folderPath.at(-1) ?? null,
  folderPath,
});

it('builds the knowledge base’s tree from its order, a folder inside another in it, and counts what each holds', () => {
  const tree = helpTree([
    article('top', []),
    article('deep', ['Guides', 'Sign-in']),
    article('own', ['Guides']),
    article('last', []),
  ]);
  expect(
    tree.map((node) => (node.kind === 'article' ? node.article.id : node.name)),
  ).toEqual(['top', 'Guides', 'last']);
  const guides = tree[1];
  if (guides?.kind !== 'folder') throw new Error('Guides is a folder');
  expect(
    guides.children.map((node) =>
      node.kind === 'article' ? node.article.id : node.name,
    ),
  ).toEqual(['Sign-in', 'own']);
  expect(articleCount(guides)).toBe(2);
});
