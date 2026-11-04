import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { roundTripMarkdown } from '../../client/components/rich-text-markdown.js';
import { DescriptionEditor } from '../../client/pages/support/attachments/description-editor.js';
import { EntryMarkdown } from '../../client/pages/support/attachments/entry-markdown.js';
import { inlineFileExtensions } from '../../client/pages/support/attachments/inline-file-extensions.js';
import {
  filesOutsideText,
  inlineFileIds,
  withFileNames,
} from '../../client/pages/support/attachments/inline-files.js';
import type { AttachedFile } from '../../client/pages/support/attachments/types.js';
import type { PendingFiles } from '../../client/pages/support/attachments/use-pending-files.js';
import enUS from '../../client/locales/en-US.js';
import { renderSupport } from '../helpers/support-client.js';

// Files written into a ticket's description: they keep their place through the editor's Markdown, show from the record's
// own files, and are listed beside the text only when the text does not hold them.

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
