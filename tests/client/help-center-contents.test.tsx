import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import HelpCenterPage from '../../client/pages/help/index.js';
import { renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.helpCenter;

const article = {
  id: 'a1',
  title: 'Backup and restore',
  summary: '',
  folder: null,
  folderPath: [],
  kind: 'article',
  filename: null,
  updatedAt: '2026-12-01T00:00:00.000Z',
};

function apiWith(articles: readonly unknown[]) {
  return (call: ApiCall) =>
    call.path === 'publicHelp' ? { data: articles } : { data: {} };
}

it('says in the contents that there are no articles yet, and invites no one to browse them', async () => {
  await renderSupport(<HelpCenterPage />, {
    route: '/help',
    grants: {},
    api: apiWith([]),
  });
  // Beside the page from lg up and as a card under the search below it: both say so.
  const navs = await screen.findAllByRole('navigation', {
    name: copy.navLabel,
  });
  for (const nav of navs)
    expect(within(nav).getByText(copy.noArticles)).toBeInTheDocument();
  expect(screen.queryByText(copy.subheading)).not.toBeInTheDocument();
  expect(screen.queryByText(copy.subheadingWide)).not.toBeInTheDocument();
});

it('lists the articles in the contents, each opening its page, with the invitation to browse them', async () => {
  await renderSupport(<HelpCenterPage />, {
    route: '/help',
    grants: {},
    api: apiWith([article]),
  });
  const links = await screen.findAllByRole('link', { name: article.title });
  for (const link of links) expect(link).toHaveAttribute('href', '/help/a1');
  expect(screen.getByText(copy.subheadingWide)).toBeInTheDocument();
  expect(screen.queryByText(copy.noArticles)).not.toBeInTheDocument();
});
