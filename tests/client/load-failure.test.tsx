import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
const st = vi.hoisted(() => ({ fail: true }));
vi.mock('../../client/components/property-multi-select.tsx', () => ({
  get PropertyMultiSelectField() {
    if (st.fail) throw new Error('chunk');
    return () => <input aria-label='Tags' />;
  },
}));
vi.mock('../../client/pages/inbox/renderers/bodies.tsx', () => {
  throw new Error('chunk');
});
vi.mock('@nocobase/i18n/client', async (o) => ({
  ...(await o<object>()),
  useTranslation: () => ({ t: (k: string) => k }),
}));
import {
  PropertyCard,
  PropertyMultiSelect,
} from '../../client/components/property-fields.js';
import { TicketBody } from '../../client/pages/inbox/renderers/lazy-bodies.js';

test('control that fails to load says so and retries', async () => {
  const user = userEvent.setup();
  render(
    <PropertyCard variant='inline' title='c'>
      <PropertyMultiSelect
        id='x'
        aria-label='Tags'
        value={['a']}
        onChange={() => {}}
        options={[{ value: 'a', label: 'Alpha' }]}
      />
    </PropertyCard>,
  );
  await user.dblClick(screen.getByRole('button', { name: 'Tags' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load.');
  st.fail = false;
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByLabelText('Tags')).toBeVisible();
});

test('inbox body that fails to load says so and offers retry', async () => {
  render(<TicketBody {...({} as never)} />);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'support.error.requestFailed',
  );
  expect(screen.getByRole('button', { name: 'status.retry' })).toBeVisible();
});
