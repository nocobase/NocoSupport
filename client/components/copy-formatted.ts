import { copyText } from '@nocobase/app-client';

/**
 * Copies rendered content with its formatting: as HTML for whatever pastes formatted (mail, chat, documents, the reply
 * box) and as `text`, such as its Markdown, for whatever pastes plain. `copyText` writes plain text only, so this goes
 * through the copy event, as a person's own copy does; where the browser refuses that, `text` is copied alone. Call it
 * directly from the person's action, before any await.
 */
export async function copyFormatted(
  rendered: HTMLElement,
  text: string,
): Promise<boolean> {
  const html = portableHtml(rendered);
  const doc = rendered.ownerDocument;
  let written = false;
  const write = (event: ClipboardEvent): void => {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/html', html);
    event.clipboardData.setData('text/plain', text);
    event.preventDefault();
    written = true;
  };
  doc.addEventListener('copy', write, true);
  try {
    // Deprecated, but the one way to put HTML on the clipboard without the Clipboard API, which copyText owns.
    if (doc.execCommand('copy') && written) return true;
  } catch {
    // Refused: the plain copy below.
  } finally {
    doc.removeEventListener('copy', write, true);
  }
  return copyText(text);
}

const KEPT_ATTRIBUTES = new Set(['href', 'start', 'colspan', 'rowspan']);

/**
 * The content's HTML as it reads anywhere: an image, which opens only here, by its name, a file link or other button by
 * its words, an icon-only control such as a code block's Copy left out, and none of the page's classes or handlers.
 */
function portableHtml(rendered: HTMLElement): string {
  const copy = rendered.cloneNode(true) as HTMLElement;
  for (const image of copy.querySelectorAll('img'))
    image.replaceWith(image.alt);
  for (const button of copy.querySelectorAll('button')) {
    const words = button.textContent?.trim();
    if (words) button.replaceWith(words);
    else button.remove();
  }
  for (const element of copy.querySelectorAll('*'))
    for (const { name } of [...element.attributes])
      if (!KEPT_ATTRIBUTES.has(name)) element.removeAttribute(name);
  return copy.innerHTML;
}
