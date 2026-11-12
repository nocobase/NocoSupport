import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LongText } from '../../client/components/long-text';
import { Markdown } from '../../client/components/markdown';

// A signature's lines, as mail writes them: each ends in a written line break (two spaces).
describe('Markdown line breaks', () => {
  it('breaks a line once, not leaving a blank line where paragraphs keep their own line breaks', () => {
    render(
      <LongText lines={20}>
        <Markdown>
          {'Thanks,  \nJane Miller  \nOperations Manager, Northwind Trading'}
        </Markdown>
      </LongText>,
    );
    const signature = screen.getByText(/^Thanks,/u);
    expect(signature.querySelectorAll('br')).toHaveLength(2);
    // No newline after a break, which `white-space: pre-line` would show as a second one.
    expect(signature.innerHTML).toBe(
      'Thanks,<br>Jane Miller<br>Operations Manager, Northwind Trading',
    );
  });
});
