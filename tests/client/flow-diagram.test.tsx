import { renderWithApp } from '@nocobase/app-testing/client';
import type { ReactElement } from 'react';
import enUS from '../../client/locales/en-US.js';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import {
  FlowDiagram,
  FlowDiagramStep,
  FlowDiagramTransitionNotes,
} from '../../client/components/flow-diagram.js';

function renderDiagram(ui: ReactElement) {
  const namespace = '@nocobase/flow-diagram-test';
  return renderWithApp(ui, {
    namespace,
    namespaces: { [namespace]: { 'en-US': async () => ({ default: enUS }) } },
  });
}

it('shows current, visited and unreached steps and gives an exit precedence over current', async () => {
  await renderDiagram(
    <>
      <FlowDiagramStep kind='work' label='Draft' progress='visited' />
      <FlowDiagramStep
        kind='approval'
        label='Review'
        progress='current'
        description='Finance team'
      />
      <FlowDiagramStep kind='success' label='Approved' progress='unreached' />
      <FlowDiagramStep
        kind='work'
        label='Verification'
        progress='current'
        outcome={{ label: 'Rejected' }}
      />
    </>,
  );
  const step = (text: string) =>
    screen.getByText(text).closest<HTMLElement>('[data-execution-state]')!;
  expect(within(step('Draft')).getByText('Visited')).toBeTruthy();
  expect(within(step('Review')).getByText('Current')).toBeTruthy();
  expect(within(step('Review')).getByText('Finance team')).toBeTruthy();
  expect(step('Approved').dataset.executionState).toBe('unreached');
  expect(step('Verification').dataset.exitOutcome).toBe('negative');
  expect(within(step('Verification')).getByText('Rejected')).toBeTruthy();
  expect(within(step('Verification')).queryByText('Current')).toBeNull();
});

it('keeps a folded route actionable when the note has to flip sides', async () => {
  const inspect = vi.fn();
  const bounds = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('react-flow'))
        return new DOMRect(0, 0, 500, 300);
      if (this.dataset.node) return new DOMRect(360, 50, 120, 80);
      return new DOMRect(0, 0, 150, 60);
    });
  try {
    await renderDiagram(
      <div className='react-flow'>
        <div data-node='review'>
          <FlowDiagramTransitionNotes
            notes={[
              { id: 'return', label: 'Return to draft', onClick: inspect },
            ]}
          />
        </div>
      </div>,
    );
    const group = screen.getByRole('group', { name: 'Other routes' });
    expect(group.dataset.placement).toBe('left');
    await userEvent.click(
      within(group).getByRole('button', { name: 'Return to draft' }),
    );
    expect(inspect).toHaveBeenCalledOnce();
  } finally {
    bounds.mockRestore();
  }
});

it('distinguishes an empty graph from a layout failure', async () => {
  const onLayoutError = vi.fn();
  await renderDiagram(
    <FlowDiagram
      nodes={[]}
      edges={[]}
      ariaLabel='Process'
      onLayoutError={onLayoutError}
    />,
  );
  expect(screen.getByRole('status').textContent).toBe('No states to display.');
  expect(onLayoutError).not.toHaveBeenCalled();
});

it('reports a broken transition without rendering a partial diagram', async () => {
  const onLayoutError = vi.fn();
  await renderDiagram(
    <FlowDiagram
      nodes={[{ id: 'draft', label: 'Draft' }]}
      edges={[{ id: 'submit', source: 'draft', target: 'missing' }]}
      ariaLabel='Process'
      onLayoutError={onLayoutError}
    />,
  );
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Unable to lay out this diagram.',
  );
  // Reported by an effect, which may run just after the alert is on the page.
  await waitFor(() =>
    expect(onLayoutError).toHaveBeenCalledWith(
      new Error('Unknown endpoint: submit'),
    ),
  );
});

it('prioritizes current over visited and keeps the classic node description accessible', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  try {
    const select = vi.fn();
    const draft = {
      id: 'draft',
      label: 'Draft',
      kind: 'initial' as const,
      visited: true,
    };
    const review = {
      id: 'review',
      label: 'Review',
      highlighted: true,
      visited: true,
    };
    await renderDiagram(
      <FlowDiagram
        nodes={[draft, review]}
        edges={[]}
        ariaLabel='Process'
        nodeDescription={(node) =>
          node === review ? 'Finance team' : undefined
        }
        onNodeClick={select}
      />,
    );
    const node = await screen.findByLabelText('Review: Finance team');
    expect(within(node).getByText('Current')).toBeTruthy();
    expect(
      within(screen.getByLabelText('Draft')).getByText('Visited'),
    ).toBeTruthy();
    node.focus();
    await userEvent.keyboard('{Enter}');
    expect(select).toHaveBeenCalledExactlyOnceWith(review);
  } finally {
    vi.unstubAllGlobals();
  }
});
