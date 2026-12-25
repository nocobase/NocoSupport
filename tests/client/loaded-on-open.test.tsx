import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({ fail: true, shows: [] as string[] }));
vi.mock('@nocobase/app-client', async (o) => ({
  ...(await o<object>()),
  useToaster: () => ({
    show: (x: { title: string }) => state.shows.push(x.title),
  }),
}));
vi.mock('@nocobase/i18n/client', async (o) => ({
  ...(await o<object>()),
  useTranslation: () => ({ t: (k: string) => k }),
}));
import {
  PropertyCard,
  PropertyMultiSelect,
} from '../../client/components/property-fields.js';
import {
  loadedOnOpen,
  useLoadedOnOpen,
} from '../../client/pages/support/use-loaded-on-open.js';

function Field({ inline }: { inline: boolean }) {
  const [value, setValue] = useState<readonly string[]>(['a']);
  const f = (
    <PropertyMultiSelect
      id='x'
      aria-label='Tags'
      value={value}
      onChange={setValue}
      options={[
        { value: 'a', label: 'Alpha' },
        { value: 'b', label: 'Beta' },
      ]}
    />
  );
  return inline ? (
    <PropertyCard variant='inline' title='c'>
      {f}
    </PropertyCard>
  ) : (
    f
  );
}

test('inline: value stays, then the control opens focused, picks, and returns to the value', async () => {
  const user = userEvent.setup();
  render(<Field inline />);
  const rest = screen.getByRole('button', { name: 'Tags' });
  expect(rest).toHaveTextContent('Alpha');
  rest.focus();
  await user.keyboard('{Enter}');
  const box = await screen.findByRole('combobox', { name: 'Tags' });
  await waitFor(() => expect(box).toHaveFocus());
  await user.click(await screen.findByRole('option', { name: 'Beta' }));
  await user.keyboard('{Escape}');
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Tags' })).toHaveTextContent(
      'AlphaBeta',
    ),
  );
});

test('a form opened by a click: stays, toasts on failure, opens on the next click', async () => {
  const user = userEvent.setup();
  let calls = 0;
  const src = loadedOnOpen(async () => {
    calls++;
    if (state.fail) throw new Error('chunk');
    return () => <input aria-label='name' autoFocus />;
  });
  function Row() {
    const [open, setOpen] = useState(false);
    const { Form, preload, open: openForm } = useLoadedOnOpen(src);
    return open && Form ? (
      <Form />
    ) : (
      <button
        type='button'
        onPointerEnter={preload}
        onClick={() => openForm(() => setOpen(true))}
      >
        New
      </button>
    );
  }
  render(<Row />);
  await user.click(screen.getByRole('button', { name: 'New' }));
  await waitFor(() =>
    expect(state.shows).toEqual(['support.error.requestFailed']),
  );
  expect(screen.getByRole('button', { name: 'New' })).toBeVisible();
  state.fail = false;
  await user.click(screen.getByRole('button', { name: 'New' }));
  await waitFor(() => expect(screen.getByLabelText('name')).toHaveFocus());
  expect(calls).toBe(3); // the hover's and the click's failed, then one that loaded
});
