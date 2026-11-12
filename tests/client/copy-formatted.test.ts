import { afterEach, describe, expect, it, vi } from 'vitest';

import { copyFormatted } from '../../client/components/copy-formatted.js';

const rendered = (): HTMLElement => {
  const root = document.createElement('div');
  root.className = 'leading-relaxed';
  root.innerHTML = [
    '<p class="break-words">Hello <strong>Jane</strong>,</p>',
    '<ol class="list-decimal"><li>Open <a class="underline" href="https://example.com">Settings</a></li><li>Save</li></ol>',
    '<div class="group/code"><pre><code>pnpm dev</code></pre><button aria-label="Copy"><svg></svg></button></div>',
    '<p><button type="button"><img src="blob:x" alt="screenshot.png"></button></p>',
  ].join('');
  document.body.append(root);
  return root;
};

/** A browser's copy command: a copy event whose data the listeners fill, kept as the clipboard would keep it. */
function stubCopyCommand(succeeds = true): Map<string, string> {
  const clipboard = new Map<string, string>();
  Object.defineProperty(document, 'execCommand', {
    configurable: true,
    value: vi.fn(() => {
      const event = new Event('copy', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', {
        value: {
          setData: (type: string, value: string) => clipboard.set(type, value),
        },
      });
      document.dispatchEvent(event);
      return succeeds;
    }),
  });
  return clipboard;
}

describe('copyFormatted', () => {
  afterEach(() => {
    Reflect.deleteProperty(document, 'execCommand');
    Reflect.deleteProperty(navigator, 'clipboard');
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it('copies the formatting as HTML and the Markdown as plain text', async () => {
    const clipboard = stubCopyCommand();
    const markdown =
      'Hello **Jane**,\n\n1. Open [Settings](https://example.com)\n2. Save';

    await expect(copyFormatted(rendered(), markdown)).resolves.toBe(true);

    expect(clipboard.get('text/plain')).toBe(markdown);
    expect(clipboard.get('text/html')).toBe(
      [
        '<p>Hello <strong>Jane</strong>,</p>',
        '<ol><li>Open <a href="https://example.com">Settings</a></li><li>Save</li></ol>',
        // A code block's own Copy button is left out, and an image that opens only here is named.
        '<div><pre><code>pnpm dev</code></pre></div>',
        '<p>screenshot.png</p>',
      ].join(''),
    );
  });

  it('copies the plain text alone where the browser refuses the copy command', async () => {
    stubCopyCommand(false);
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    await expect(copyFormatted(rendered(), 'Hello **Jane**')).resolves.toBe(
      true,
    );
    expect(writeText).toHaveBeenCalledWith('Hello **Jane**');
  });
});
