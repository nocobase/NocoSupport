import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Markdown } from '../../client/components/message-markdown.js';

it('shows a plain message synchronously and preserves formatted links on update', async () => {
  const { rerender } = render(<Markdown>你好，world 2!</Markdown>);
  expect(screen.getByText('你好，world 2!').tagName).toBe('P');
  rerender(
    <Markdown>
      {'[@Alex](mention://user/a) [docs](https://example.test)'}
    </Markdown>,
  );
  expect(await screen.findByRole('link', { name: 'docs' })).toHaveAttribute(
    'href',
    'https://example.test',
  );
  expect(screen.getByText('@Alex').closest('a')).toBeNull();
});
