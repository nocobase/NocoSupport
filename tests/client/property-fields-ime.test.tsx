import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { PropertyText } from '../../client/components/property-fields.js';

test('Enter that chooses an input method candidate does not save the text', () => {
  const onChange = vi.fn(() => true);
  render(
    <PropertyText
      id='job'
      value={null}
      aria-label='Job title'
      onChange={onChange}
    />,
  );
  const input = screen.getByRole('textbox', { name: 'Job title' });
  fireEvent.change(input, { target: { value: 'jingli' } });
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
  fireEvent.keyDown(input, { key: 'Escape', keyCode: 229 });
  expect(onChange).not.toHaveBeenCalled();
  expect(input).toHaveValue('jingli');

  fireEvent.change(input, { target: { value: '经理' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onChange).toHaveBeenCalledWith('经理');
});
