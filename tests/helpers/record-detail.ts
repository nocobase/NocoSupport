import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect } from 'vitest';

export async function checkNameEdit(
  labels: { detail: { card: string }; fields: { name: string } },
  originalName: string,
  patchAnswer: unknown,
) {
  const user = userEvent.setup();
  const card = await screen.findByRole('region', {
    name: labels.detail.card,
  });
  const name = labels.fields.name;
  const edit = async () => {
    await user.dblClick(within(card).getByRole('button', { name }));
    return within(card).findByRole('textbox', { name });
  };
  const draft = await edit();
  await user.clear(draft);
  await user.type(draft, 'Discard{Escape}');
  expect(patchAnswer).not.toHaveBeenCalled();
  const field = await edit();
  expect(field).toHaveValue(originalName);
  await user.clear(field);
  await user.type(field, 'New name{Enter}');
  expect(
    await screen.findByRole('heading', { name: 'New name' }),
  ).toBeInTheDocument();
  expect(patchAnswer).toHaveBeenCalledTimes(1);
  expect(await edit()).toHaveValue('New name');
}
