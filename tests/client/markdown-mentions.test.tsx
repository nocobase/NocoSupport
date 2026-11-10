import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Markdown } from '../../client/components/markdown';

// A mention the rich text editor wrote (`[@Name](mention://user/<id>)`) reads as the name, not as a link.
describe('Markdown mentions', () => {
  it('shows a mention as the highlighted name, opening nothing, and keeps other links', () => {
    render(
      <Markdown>
        {
          '[@Wang Fang](mention://user/u-wang) please check [the docs](https://example.test/docs).'
        }
      </Markdown>,
    );
    const mention = screen.getByText('@Wang Fang');
    expect(mention.tagName).toBe('SPAN');
    expect(mention).toHaveClass('text-primary');
    expect(mention.closest('a')).toBeNull();
    expect(screen.getByRole('link', { name: 'the docs' })).toHaveAttribute(
      'href',
      'https://example.test/docs',
    );
  });
});
