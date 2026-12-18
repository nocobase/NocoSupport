import { render, screen, waitFor } from '@testing-library/react';
import { type Ref, useEffect, useImperativeHandle, useRef } from 'react';
import { expect, it, vi } from 'vitest';

import type { DescriptionEditorHandle } from '../../client/pages/support/attachments/description-editor.js';
import { DescriptionEditor } from '../../client/pages/support/attachments/lazy-description-editor.js';

// Tiptap mounts its view after React attaches the editor's handle, and a focus asked of it before then throws. jsdom
// mounts it at once, so the editor here behaves as a browser does: its handle works only once its effects have run.
vi.mock('../../client/pages/support/attachments/description-editor.js', () => ({
  DescriptionEditor: ({
    ref,
    label,
  }: {
    ref?: Ref<DescriptionEditorHandle>;
    label: string;
  }) => {
    const mountedRef = useRef(false);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    useImperativeHandle(ref, () => ({
      focus: () => {
        if (!mountedRef.current)
          throw new TypeError(
            "Cannot read properties of null (reading 'commands')",
          );
        inputRef.current?.focus();
      },
    }));
    useEffect(() => {
      mountedRef.current = true;
    }, []);
    return <textarea ref={inputRef} aria-label={label} />;
  },
}));

it('gives the caret to a box that asks for it as it opens, once the editor has mounted', async () => {
  // As the note box does: what holds the editor asks for the caret in its first effect, before the editor has loaded.
  function OpenedToWrite() {
    const ref = useRef<DescriptionEditorHandle>(null);
    useEffect(() => {
      ref.current?.focus();
    }, []);
    return (
      <DescriptionEditor
        ref={ref}
        id='note'
        label='Note'
        value=''
        onChange={() => undefined}
      />
    );
  }
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    render(<OpenedToWrite />);
    const textbox = await screen.findByRole('textbox', { name: 'Note' });
    await waitFor(() => expect(textbox).toHaveFocus());
    expect(errors).not.toHaveBeenCalled();
  } finally {
    errors.mockRestore();
  }
});
