import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { DescriptionEditor } from '../../client/pages/support/attachments/lazy-description-editor.js';
import { renderSupport } from '../helpers/support-client.js';

// The editor's file fails to download once, as when the connection drops or a new release replaced it, then loads.
const loader = vi.hoisted(() => ({
  load: vi.fn<() => Promise<unknown>>(),
}));
vi.mock(
  '../../client/pages/support/attachments/description-editor-loader.js',
  () => ({
    loadDescriptionEditor: loader.load,
    loadedDescriptionEditor: () => undefined,
    preloadDescriptionEditor: () => undefined,
  }),
);

it('says so when the editor fails to load, and loads it on trying again', async () => {
  loader.load
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce({
      DescriptionEditor: ({ label }: { label: string }) => (
        <textarea aria-label={label} />
      ),
    });
  await renderSupport(
    <DescriptionEditor
      id='reply'
      label='Reply'
      value=''
      onChange={() => undefined}
    />,
    { route: '/', grants: {}, api: () => ({ data: null }) },
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The editor did not load.',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(
    await screen.findByRole('textbox', { name: 'Reply' }),
  ).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(loader.load).toHaveBeenCalledTimes(2);
});
