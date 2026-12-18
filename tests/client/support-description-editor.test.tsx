import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { roundTripMarkdown } from '../../client/components/rich-text-markdown.js';
import { DescriptionEditor } from '../../client/pages/support/attachments/description-editor.js';
import { linkAddress } from '../../client/pages/support/attachments/link-address.js';
import { EntryMarkdown } from '../../client/pages/support/attachments/entry-markdown.js';
import { inlineFileExtensions } from '../../client/pages/support/attachments/inline-file-extensions.js';
import {
  filesOutsideText,
  inlineFileIds,
  withFileNames,
  withoutFile,
  withoutFiles,
} from '../../client/pages/support/attachments/inline-files.js';
import type { AttachedFile } from '../../client/pages/support/attachments/types.js';
import type { PendingFiles } from '../../client/pages/support/attachments/use-pending-files.js';
import enUS from '../../client/locales/en-US.js';
import { draftFile, editorDraft } from '../helpers/legacy-draft.js';
import { renderSupport } from '../helpers/support-client.js';

// Files written into a ticket's description: they keep their place through the editor's Markdown, show from the record's
// own files, and are listed beside the text only when the text does not hold them.

// jsdom lays nothing out and has no measures on a Range; ProseMirror measures the caret to keep it in view when the
// toolbar changes the text. An empty measure lets it go on, as a browser would.
const emptyRect = {
  x: 0,
  y: 0,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  width: 0,
  height: 0,
  toJSON: () => ({}),
};
const ranges = Range.prototype as Partial<
  Pick<Range, 'getClientRects' | 'getBoundingClientRect'>
>;
ranges.getClientRects ??= () =>
  Object.assign([], { item: () => null }) as unknown as DOMRectList;
ranges.getBoundingClientRect ??= () => emptyRect as DOMRect;

const options = { route: '/', grants: {}, api: () => ({ data: null }) };

const image: AttachedFile = {
  id: 'f-1',
  filename: 'screen.png',
  ext: 'png',
  mimeType: 'image/png',
  size: 10,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  contentUrl: '/api/attachments/f-1/content',
  inline: true,
};
const report: AttachedFile = {
  ...image,
  id: 'f-2',
  filename: 'report.pdf',
  ext: 'pdf',
  mimeType: 'application/pdf',
  contentUrl: '/api/attachments/f-2/content',
};

describe('the description editor', () => {
  it('reads a typed link address as a web or mail address, and nothing else', () => {
    expect(linkAddress('https://example.test')).toBe('https://example.test');
    expect(linkAddress('example.test/a')).toBe('https://example.test/a');
    expect(linkAddress('help@example.test')).toBe('mailto:help@example.test');
    expect(linkAddress('mailto:help@example.test')).toBe(
      'mailto:help@example.test',
    );
    expect(linkAddress('javascript:alert(1)')).toBeNull();
    expect(linkAddress('  ')).toBeNull();
  });

  it('keeps files where they stand through its Markdown', () => {
    for (const markdown of [
      'Before ![screen.png](attachment://f-1) after',
      'See [report.pdf](attachment://f-2) for more',
    ])
      expect(roundTripMarkdown(markdown, inlineFileExtensions())).toBe(
        markdown,
      );
  });

  it("draws the record's own image, and no outside one", async () => {
    await renderSupport(
      <DescriptionEditor
        id='description'
        label='Description'
        value={
          'Here ![screen.png](attachment://f-1) and ![far](https://example.test/a.png)'
        }
        onChange={() => undefined}
        files={[image]}
      />,
      options,
    );
    const shown = await screen.findByRole('img', { name: 'screen.png' });
    expect(shown).toHaveAttribute('src', image.contentUrl);
    expect(screen.getByRole('img', { name: 'far' })).not.toHaveAttribute(
      'src',
      'https://example.test/a.png',
    );
  });

  it('types an emoji from its toolbar at the caret', async () => {
    const onChange = vi.fn();
    await renderSupport(
      <DescriptionEditor
        id='description'
        label='Description'
        value='Thanks'
        onChange={onChange}
      />,
      options,
    );
    await userEvent.click(
      await screen.findByRole('button', {
        name: enUS.attachments.editor.emoji,
      }),
    );
    // The first is its place among the common ones; it is in the full set too.
    await userEvent.click(
      (await screen.findAllByRole('button', { name: 'folded hands' }))[0]!,
    );
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(expect.stringContaining('🙏')),
    );
  });

  it('fills the window from its toolbar, and Escape brings it back without reaching the composer', async () => {
    const onEscape = vi.fn();
    await renderSupport(
      <DescriptionEditor
        id='description'
        label='Description'
        value='Thanks'
        onChange={() => undefined}
        onEscape={onEscape}
      />,
      options,
    );
    const frame = async () =>
      (await screen.findByRole('textbox', { name: 'Description' })).closest(
        '[data-slot=rich-text-editor]',
      )!;
    const host = (await frame()).parentElement;
    expect(await frame()).not.toHaveAttribute('data-fullscreen');
    await userEvent.click(
      screen.getByRole('button', {
        name: enUS.attachments.editor.fullscreen,
      }),
    );
    // Over the page, out of the layers around it.
    expect(await frame()).toHaveAttribute('data-fullscreen');
    expect(await frame()).toHaveClass('fixed', 'inset-0');
    expect((await frame()).parentElement).toBe(document.body);
    // Escape leaves full screen, back where it stood, and goes no further.
    const textbox = screen.getByRole('textbox', { name: 'Description' });
    act(() => textbox.focus());
    await userEvent.keyboard('{Escape}');
    expect(await frame()).not.toHaveAttribute('data-fullscreen');
    expect((await frame()).parentElement).toBe(host);
    expect(onEscape).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: enUS.attachments.editor.fullscreen }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: 'Description' }),
    ).toHaveTextContent('Thanks');
    // Out of full screen, Escape is the composer's again, once the text has its focus back: the editor returns it a
    // frame after it leaves full screen, and a key pressed before that reaches the page instead.
    await waitFor(() =>
      expect(
        screen.getByRole('textbox', { name: 'Description' }),
      ).toHaveFocus(),
    );
    await userEvent.keyboard('{Escape}');
    expect(onEscape).toHaveBeenCalledOnce();
  });

  it('holds its footer inside its frame, under the text, in full screen too', async () => {
    await renderSupport(
      <DescriptionEditor
        id='description'
        label='Description'
        value='Thanks'
        onChange={() => undefined}
        footer={<button type='button'>Send</button>}
      />,
      options,
    );
    const frame = async () =>
      (await screen.findByRole('textbox', { name: 'Description' })).closest(
        '[data-slot=rich-text-editor]',
      )!;
    expect(await frame()).toContainElement(
      screen.getByRole('button', { name: 'Send' }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: enUS.attachments.editor.fullscreen }),
    );
    expect(await frame()).toHaveAttribute('data-fullscreen');
    expect(await frame()).toContainElement(
      screen.getByRole('button', { name: 'Send' }),
    );
  });

  it('turns the line into a heading from its toolbar, and back into text', async () => {
    const onChange = vi.fn();
    await renderSupport(
      <DescriptionEditor
        id='description'
        label='Description'
        value='Steps'
        onChange={onChange}
      />,
      options,
    );
    const { heading } = enUS.attachments.editor;
    const choose = async (name: string) => {
      await userEvent.click(
        await screen.findByRole('button', { name: heading.menu }),
      );
      await userEvent.click(await screen.findByRole('menuitem', { name }));
    };
    await choose(heading.h2);
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('## Steps'));
    expect(
      screen.getByRole('textbox', { name: 'Description' }).querySelector('h2'),
    ).toHaveTextContent('Steps');
    await choose(heading.paragraph);
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('Steps'));
  });

  it('puts a link in from its toolbar, and takes only web and mail addresses', async () => {
    const onChange = vi.fn();
    await renderSupport(
      <DescriptionEditor
        id='description'
        label='Description'
        value='See'
        onChange={onChange}
      />,
      options,
    );
    const open = async () =>
      userEvent.click(
        await screen.findByRole('button', {
          name: enUS.attachments.editor.link,
        }),
      );
    await open();
    const address = await screen.findByRole('textbox', {
      name: enUS.attachments.editor.linkAddress,
    });
    // Anything but the web or mail is refused, with why.
    await userEvent.type(address, 'javascript:alert(1){Enter}');
    expect(
      await screen.findByText(enUS.attachments.editor.linkInvalid),
    ).toBeInTheDocument();
    await userEvent.clear(address);
    // Without its scheme, a web address.
    await userEvent.type(address, 'example.test/guide{Enter}');
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        expect.stringContaining(
          '[example.test/guide](https://example.test/guide)',
        ),
      ),
    );
  });

  it('finds any emoji by name, picks the first with Enter, and keeps it as recent', async () => {
    localStorage.removeItem('nocosupport:recent-emoji');
    const onChange = vi.fn();
    await renderSupport(
      <DescriptionEditor
        id='description'
        label='Description'
        value='Thanks'
        onChange={onChange}
      />,
      options,
    );
    const open = async () =>
      userEvent.click(
        await screen.findByRole('button', {
          name: enUS.attachments.editor.emoji,
        }),
      );
    await open();
    // Beyond the common ones: from the whole set.
    expect(
      await screen.findByRole('button', { name: 'pineapple' }),
    ).toBeInTheDocument();
    const search = screen.getByRole('textbox', {
      name: enUS.attachments.editor.emojiSearch,
    });
    await userEvent.type(search, 'no such emoji');
    expect(
      await screen.findByText(enUS.attachments.editor.emojiEmpty),
    ).toBeInTheDocument();
    await userEvent.clear(search);
    await userEvent.type(search, 'pineapple{Enter}');
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(expect.stringContaining('🍍')),
    );

    await open();
    expect(
      await screen.findByText(enUS.attachments.editor.emojiGroups.recent),
    ).toBeInTheDocument();
    localStorage.removeItem('nocosupport:recent-emoji');
  });

  it('takes a file out of the text when it is no longer among the uploads', async () => {
    const pendingWith = (ids: readonly string[]): PendingFiles =>
      ({ ids, items: [], addOne: vi.fn() }) as unknown as PendingFiles;
    function Form(): ReactElement {
      const [value, setValue] = useState(
        'Before ![screen.png](attachment://f-1) after',
      );
      const [ids, setIds] = useState<readonly string[]>(['f-1']);
      return (
        <>
          <DescriptionEditor
            id='description'
            label='Description'
            value={value}
            onChange={setValue}
            pending={pendingWith(ids)}
          />
          <button type='button' onClick={() => setIds([])}>
            Refuse the file
          </button>
          <output data-testid='text'>{value}</output>
        </>
      );
    }
    await renderSupport(<Form />, options);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Refuse the file' }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('text')).toHaveTextContent('Before after'),
    );
  });
});

describe('a description with files in it', () => {
  it('names the files its text holds, and lists only the others beside it', () => {
    const text =
      'Look ![screen.png](attachment://f-1), [far](https://example.test/f-2)';
    expect([...inlineFileIds(text)]).toEqual(['f-1']);
    expect(filesOutsideText([image, report], text)).toEqual([report]);
    expect(withFileNames(text)).toBe(
      'Look screen.png, [far](https://example.test/f-2)',
    );
  });

  it('takes a file out of the text the editor wrote, brackets in its name and all', () => {
    const files = [
      draftFile('f-a', 'review [prod].png', 'image/png'),
      draftFile('f-b', 'trace [v2].log', 'text/plain'),
      draftFile('f-c', 'a]b.png', 'image/png'),
    ];
    const text = editorDraft(files);
    expect(withoutFiles(text, files)).toBe('See here and then ');
    // Only the named file goes; by id alone a label that balances its brackets is found too.
    expect(withoutFile(text, 'f-b')).toBe(
      'See ![review [prod].png](attachment://f-a) here and then ![a]b.png](attachment://f-c)',
    );
    expect(withoutFile(text, 'f-a')).toBe(
      'See here and [trace \\[v2\\].log](attachment://f-b) then ![a]b.png](attachment://f-c)',
    );
    expect(withoutFile(text, files[2] as AttachedFile)).toBe(
      'See ![review [prod].png](attachment://f-a) here and [trace \\[v2\\].log](attachment://f-b) then ',
    );
    // A label that is no reference (its bracket escaped) and another file's stay as they are.
    const plain =
      'Keep \\[x\\](attachment://f-a) and [other](attachment://f-z)';
    expect(withoutFiles(plain, ['f-a'])).toBe(plain);
  });

  it('shows its own files where they stand, and nothing from elsewhere', async () => {
    await renderSupport(
      <EntryMarkdown files={[image, report]}>
        {
          'Look ![screen.png](attachment://f-1), read [report.pdf](attachment://f-2), ![far](https://example.test/a.png) ![gone.png](attachment://f-9)'
        }
      </EntryMarkdown>,
      options,
    );
    expect(
      await screen.findByRole('img', { name: 'screen.png' }),
    ).toHaveAttribute('src', image.contentUrl);
    expect(
      screen.getByRole('button', { name: 'report.pdf' }),
    ).toBeInTheDocument();
    // An outside image, and a file not on this record, are their words.
    expect(screen.queryByRole('img', { name: 'far' })).not.toBeInTheDocument();
    expect(screen.getByText('far')).toBeInTheDocument();
    expect(
      screen.queryByRole('img', { name: 'gone.png' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/gone\.png/u)).toBeInTheDocument();
  });
});
