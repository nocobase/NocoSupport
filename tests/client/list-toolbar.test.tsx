import {
  TestI18nProvider,
  createTestI18nRuntime,
} from '@nocobase/i18n/testing';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, type ReactNode, useState } from 'react';
import { describe, expect, it } from 'vitest';

import { ListToolbar } from '#components/list-toolbar';
import { useListToolbar } from '#hooks/use-list-toolbar';

import enUS from '../../client/locales/en-US.js';
import zhCN from '../../client/locales/zh-CN.js';

const runtime = await createTestI18nRuntime({
  application: { namespace: '@nocobase/app-template-default', resources: enUS },
});
const zhRuntime = await createTestI18nRuntime({
  application: { namespace: '@nocobase/app-template-default', resources: zhCN },
});

function I18n({ children }: { readonly children: ReactNode }): ReactElement {
  return <TestI18nProvider runtime={runtime}>{children}</TestI18nProvider>;
}

const applied = (count: number) =>
  enUS.listToolbar.filtersApplied.replace('{{count}}', String(count));

/** A page: the toggle in its header before the create button, the panel under it. */
function Toolbar({
  activeCount = 0,
  chips,
  embedded = false,
}: {
  readonly activeCount?: number;
  readonly chips?: ReactNode;
  readonly embedded?: boolean;
}): ReactElement {
  const toolbar = useListToolbar({ activeCount });
  return (
    <>
      {embedded ? null : (
        <header>
          {toolbar.toggle}
          <button type='button'>New</button>
        </header>
      )}
      <ListToolbar
        state={toolbar}
        search={<input aria-label='Search' />}
        persistent={<button type='button'>Reset sort</button>}
        chips={chips}
        embedded={
          embedded
            ? {
                actions: <span>Loading</span>,
                trailing: <button type='button'>Refresh</button>,
              }
            : undefined
        }
        filters={
          <>
            <button type='button'>Status</button>
            <button type='button'>Owner</button>
            <button type='button'>Clear filters</button>
          </>
        }
      />
    </>
  );
}

describe('ListToolbar', () => {
  it('starts closed even with applied filters, and counts them on the toggle', () => {
    render(<Toolbar activeCount={2} />, { wrapper: I18n });

    const toggle = screen.getByRole('button', { name: applied(2) });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      toggle.querySelector('[data-slot="list-toolbar-count"]'),
    ).toHaveTextContent('2');
    expect(screen.queryByRole('button', { name: 'Status' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
    // The search is in the panel; what is not a filter stays out, and the toggle sits before the create button.
    expect(screen.queryByRole('textbox', { name: 'Search' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Reset sort' }),
    ).toBeInTheDocument();
    expect(toggle.nextElementSibling).toBe(
      screen.getByRole('button', { name: 'New' }),
    );
  });

  it('draws the toggle in its own row for a list inside a tab, Refresh last', () => {
    render(<Toolbar activeCount={1} embedded />, { wrapper: I18n });

    const toggle = screen.getByRole('button', { name: applied(1) });
    expect(screen.getByText('Loading')).toBeInTheDocument();
    expect(toggle.nextElementSibling).toBe(
      screen.getByRole('button', { name: 'Refresh' }),
    );
  });

  it('shows no count without applied filters', () => {
    render(<Toolbar />, { wrapper: I18n });

    const toggle = screen.getByRole('button', {
      name: enUS.listToolbar.filters,
    });
    expect(toggle.querySelector('[data-slot="list-toolbar-count"]')).toBeNull();
  });

  it('opens and closes the filters, moving focus into them and back to the toggle', async () => {
    render(<Toolbar activeCount={1} />, { wrapper: I18n });
    const toggle = screen.getByRole('button', { name: applied(1) });

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('group', { name: enUS.listToolbar.filters });
    expect(toggle).toHaveAttribute('aria-controls', panel.id);
    // The search comes first in the panel, and takes the focus.
    expect(screen.getByRole('textbox', { name: 'Search' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Status' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Clear filters' }),
    ).toBeInTheDocument();

    // Escape belongs to the selects inside: it leaves the panel open.
    await userEvent.keyboard('{Escape}');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('group')).toBeNull();
    expect(toggle).toHaveFocus();
  });

  it('keeps the chips visible while the filters are closed', async () => {
    render(
      <Toolbar
        activeCount={1}
        chips={<button type='button'>Company: Acme ×</button>}
      />,
      { wrapper: I18n },
    );

    expect(
      screen.getByRole('button', { name: 'Company: Acme ×' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: applied(1) }));
    expect(
      screen.getByRole('button', { name: 'Company: Acme ×' }),
    ).toBeInTheDocument();
  });

  it('lets the page open it without moving focus', async () => {
    function Controlled(): ReactElement {
      const [open, setOpen] = useState(false);
      const toolbar = useListToolbar({
        activeCount: 0,
        open,
        onOpenChange: setOpen,
      });
      return (
        <>
          <button type='button' onClick={() => setOpen(true)}>
            Show all
          </button>
          {toolbar.toggle}
          <ListToolbar
            state={toolbar}
            search={<input aria-label='Search' />}
            filters={<button type='button'>Status</button>}
          />
        </>
      );
    }
    render(<Controlled />, { wrapper: I18n });

    const showAll = screen.getByRole('button', { name: 'Show all' });
    await userEvent.click(showAll);
    expect(screen.getByRole('button', { name: 'Status' })).toBeInTheDocument();
    expect(showAll).toHaveFocus();
    const toggle = screen.getByRole('button', {
      name: enUS.listToolbar.filters,
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(toggle);
    expect(screen.queryByRole('button', { name: 'Status' })).toBeNull();
  });

  it('names the toggle in Chinese', () => {
    render(<Toolbar activeCount={3} />, {
      wrapper: ({ children }) => (
        <TestI18nProvider runtime={zhRuntime}>{children}</TestI18nProvider>
      ),
    });

    expect(
      screen.getByRole('button', {
        name: zhCN.listToolbar.filtersApplied.replace('{{count}}', '3'),
      }),
    ).toBeInTheDocument();
  });
});
