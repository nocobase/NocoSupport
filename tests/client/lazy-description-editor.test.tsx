import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { expect, it } from 'vitest';

import {
  DescriptionEditor,
  type DescriptionEditorHandle,
} from '../../client/pages/support/attachments/lazy-description-editor.js';
import { renderSupport } from '../helpers/support-client.js';

// jsdom lays nothing out; the editor measures the caret to scroll it into view when it takes focus.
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

it('keeps the same editable surface for typed text and paste, then reads a replacement draft', async () => {
  function Controlled() {
    const [value, setValue] = useState('');
    return (
      <>
        <DescriptionEditor
          id='draft'
          label='Draft'
          value={value}
          onChange={setValue}
        />
        <output aria-label='Markdown'>{value}</output>
        <button onClick={() => setValue('**Restored**')}>Restore</button>
      </>
    );
  }
  await renderSupport(<Controlled />, {
    route: '/',
    grants: {},
    api: () => ({ data: null }),
  });
  const textbox = await screen.findByRole('textbox', { name: 'Draft' });
  const user = userEvent.setup();
  textbox.focus();
  await user.keyboard('First ');
  await user.paste('message');
  await waitFor(() =>
    expect(screen.getByLabelText('Markdown')).toHaveTextContent(
      'First message',
    ),
  );
  expect(screen.getByRole('textbox', { name: 'Draft' })).toBe(textbox);
  await user.click(screen.getByText('Restore'));
  await waitFor(() =>
    expect(
      screen.getByRole('textbox', { name: 'Draft' }).querySelector('strong'),
    ).toHaveTextContent('Restored'),
  );
});

it('loads the editor when first shown, and a box opened to write in takes the caret once it is there', async () => {
  const ref = createRef<DescriptionEditorHandle>();
  await renderSupport(
    <DescriptionEditor
      ref={ref}
      id='reply'
      label='Reply'
      value='Thanks'
      onChange={() => undefined}
    />,
    { route: '/', grants: {}, api: () => ({ data: null }) },
  );
  // Asked for the caret before the editor has loaded, as the reply box does when an action opens it.
  ref.current?.focus();
  const textbox = await screen.findByRole('textbox', { name: 'Reply' });
  expect(textbox).toHaveTextContent('Thanks');
  await waitFor(() => expect(textbox).toHaveFocus());
});
