import { fireEvent, screen } from '@testing-library/react';
import { expect, vi } from 'vitest';

const grips = { name: /^Drag to reorder /u };

export function visibleOrder() {
  return screen
    .getAllByRole('img', grips)
    .map((grip) => grip.getAttribute('aria-label'));
}

/** Start at the second grip and aim at the top edge of the first row or card. */
export async function dragSecondBeforeFirst(cancel = false) {
  const [first, second] = await screen.findAllByRole('img', grips);
  fireEvent.pointerDown(second);
  const source = second.closest('[draggable=true]')!;
  const target = first.closest('[draggable=false]')!;
  const dataTransfer = { setData: vi.fn() };
  fireEvent.dragStart(source, { dataTransfer });
  fireEvent.dragOver(target, { dataTransfer, clientY: 0 });
  expect(source).toHaveClass('opacity-50');
  if (!cancel) fireEvent.drop(target, { dataTransfer });
  fireEvent.dragEnd(source);
  expect(source).not.toHaveClass('opacity-50');
  return dataTransfer.setData;
}
