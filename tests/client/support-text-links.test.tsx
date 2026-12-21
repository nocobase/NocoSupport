import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { ConnectionsNote } from '../../client/pages/support/im-channel/connections-note.js';
import { RelativeTime } from '../../client/pages/support/relative-time.js';
import { Citations } from '../../client/pages/support/tickets/detail/citations.js';
import { renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

it.each(['en-US', 'zh-CN', 'ja-JP'] as const)(
  'spaces the connection link for %s',
  async (locale) => {
    await renderSupport(<ConnectionsNote />, {
      locale,
      grants: { 'resource:connections': ['read'] },
      route: '/settings/slack',
      api: () => undefined,
    });
    const link = await screen.findByRole('link');
    expect(link).toHaveAttribute('href', '/settings/connections');
    const note = link.parentElement!.textContent!;
    expect(note.slice(0, -link.textContent!.length).endsWith(' ')).toBe(
      locale === 'en-US',
    );
  },
);

it('keeps citations and linked timestamps keyboard accessible and leaves plain timestamps unlinked', async () => {
  const at = '2026-12-01T00:00:00Z';
  const url = 'https://example.org/issues/42';
  await renderSupport(
    <>
      <Citations
        citations={[
          { docId: 'cache', title: 'Clear cache', scope: 'help' },
          { docId: 'docs', title: 'Guide', scope: 'external', url },
        ]}
      />
      <RelativeTime
        at={at}
        full={at}
        href={url}
        className='text-xs text-muted-foreground'
      />
      <RelativeTime at={at} full={at} />
    </>,
    { route: '/', grants: {}, api: () => undefined },
  );
  const links = screen.getAllByRole('link');
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    '/help/cache',
    url,
    url,
  ]);
  for (const link of links) {
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveClass(
      'text-primary',
      'hover:text-primary/80',
      'focus-visible:outline-ring',
    );
    expect(link.className).not.toContain('underline');
    expect(link.tabIndex).toBe(0);
  }
});
