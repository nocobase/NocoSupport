import { expect, it } from 'vitest';

import { pageText } from '../../server/support/knowledge-sources/page.js';

const BASE = 'https://docs.example.com/guide/start';

const markdownOf = (link: string): string =>
  pageText(`<main><p>Read ${link} now.</p></main>`, BASE).markdown;

it.each([
  [
    '<a href="https://example.com/a">the guide</a>',
    '[the guide](https://example.com/a)',
  ],
  [
    '<a href="http://example.com/a">the guide</a>',
    '[the guide](http://example.com/a)',
  ],
  [
    '<a href="../install">the guide</a>',
    '[the guide](https://docs.example.com/install)',
  ],
  [
    '<a href="  /faq  ">the guide</a>',
    '[the guide](https://docs.example.com/faq)',
  ],
])('keeps a web link %s as a Markdown link', (link, expected) => {
  expect(markdownOf(link)).toBe(`Read ${expected} now.`);
});

it.each([
  '<a href="javascript:alert(1)">the guide</a>',
  '<a href="JavaScript:alert(1)">the guide</a>',
  '<a href="  javascript:alert(1)">the guide</a>',
  '<a href="java&#x09;script:alert(1)">the guide</a>',
  '<a href="data:text/html,<script>alert(1)</script>">the guide</a>',
  '<a href="vbscript:msgbox(1)">the guide</a>',
  '<a href="mailto:help@example.com">the guide</a>',
  '<a href="#section">the guide</a>',
  '<a href="">the guide</a>',
])('keeps only the text of a link that is not a web link: %s', (link) => {
  expect(markdownOf(link)).toBe('Read the guide now.');
});
