import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { parseSync } from 'oxc-parser';
import { afterEach, describe, expect, it } from 'vitest';

import { Hint } from '../../client/components/hint.js';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '../../client/components/tooltip.js';

afterEach(cleanup);

const root = join(import.meta.dirname, '../..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/u.test(name) ? [path] : [];
  });
}

/** The open tooltip's text, or null. */
function shown(): string | null {
  return (
    document.querySelector('[data-slot="tooltip-content"][data-open]')
      ?.textContent ?? null
  );
}

describe('the application tooltip', () => {
  it('is the one every page imports, so each opens on a tap', () => {
    const own = [
      'client/components/tooltip.tsx',
      // shadcn's own composition of its primitives.
      'client/components/ui/',
    ];
    const offending = sources(join(root, 'client'))
      .map((path) => relative(root, path))
      .filter((path) => !own.some((allowed) => path.startsWith(allowed)))
      .filter((path) =>
        /from '#components\/ui\/tooltip'/u.test(
          readFileSync(join(root, path), 'utf8'),
        ),
      );
    expect(offending).toEqual([]);
  });

  it('is how a plain element says more, never a native title, which a touch screen never shows', () => {
    // Elements whose title is their name or does something of its own, not a hint on hover.
    const own = new Set([
      'button',
      'a',
      'input',
      'textarea',
      'iframe',
      'select',
      'svg',
      'img',
    ]);
    const offending: string[] = [];
    for (const path of sources(join(root, 'client'))) {
      if (!path.endsWith('.tsx') || path.includes('/components/ui/')) continue;
      // TypeScript 7 has no compiler API to read the source with; oxc's parser, which the framework's tooling uses
      // too, gives the same JSX elements.
      const source = readFileSync(path, 'utf8');
      const { program } = parseSync(path, source, { lang: 'tsx' });
      const nameOf = (name: { type: string; [key: string]: unknown }) =>
        source.slice(name.start as number, name.end as number);
      const visit = (node: unknown): void => {
        if (Array.isArray(node)) {
          for (const child of node) visit(child);
          return;
        }
        if (!node || typeof node !== 'object') return;
        const element = node as Record<string, any>;
        if (element.type === 'JSXOpeningElement') {
          const tag = nameOf(element.name);
          const titled = (element.attributes as Record<string, any>[]).some(
            (attribute) =>
              attribute.type === 'JSXAttribute' &&
              attribute.name.type === 'JSXIdentifier' &&
              attribute.name.name === 'title',
          );
          if (titled && /^[a-z]/u.test(tag) && !own.has(tag)) {
            const line = source.slice(0, element.start).split('\n').length;
            offending.push(`${relative(root, path)}:${line} <${tag}>`);
          }
        }
        for (const [key, value] of Object.entries(element))
          if (key !== 'parent') visit(value);
      };
      visit(program);
    }
    expect(offending).toEqual([]);
  });

  it('shows a hint on a tap, and nothing more without its text', async () => {
    render(
      <>
        <Hint text='Acme Holdings Limited' render={<span />}>
          Acme
        </Hint>
        <Hint text={null} render={<span data-testid='plain' />}>
          Plain
        </Hint>
      </>,
    );
    const user = userEvent.setup();
    await user.pointer({ keys: '[TouchA]', target: screen.getByText('Acme') });
    await waitFor(() => expect(shown()).toBe('Acme Holdings Limited'));
    expect(screen.getByTestId('plain')).toHaveTextContent('Plain');
  });

  it('opens on a press of a trigger that does nothing else, and stays open', async () => {
    render(
      <Tooltip>
        <TooltipTrigger render={<span role='img' aria-label='Email' />}>
          ✉
        </TooltipTrigger>
        <TooltipContent>Channel: Email</TooltipContent>
      </Tooltip>,
    );
    const user = userEvent.setup();
    await user.pointer({ keys: '[TouchA]', target: screen.getByRole('img') });
    await waitFor(() => expect(shown()).toBe('Channel: Email'));
    // A press elsewhere closes it.
    await user.pointer({ keys: '[TouchA]', target: document.body });
    await waitFor(() => expect(shown()).toBeNull());
  });

  it('opens on a lifted finger even when no click follows, as iOS may send none', async () => {
    render(
      <Tooltip>
        <TooltipTrigger render={<span role='img' aria-label='Email' />}>
          ✉
        </TooltipTrigger>
        <TooltipContent>Channel: Email</TooltipContent>
      </Tooltip>,
    );
    const swallow = (event: Event): void => event.stopPropagation();
    window.addEventListener('click', swallow, true);
    try {
      const user = userEvent.setup();
      await user.pointer({ keys: '[TouchA]', target: screen.getByRole('img') });
      await waitFor(() => expect(shown()).toBe('Channel: Email'));
    } finally {
      window.removeEventListener('click', swallow, true);
    }
  });

  it('leaves a press on a button or in a link to them', async () => {
    let pressed = 0;
    render(
      <>
        <Tooltip>
          <TooltipTrigger onClick={() => (pressed += 1)}>
            Refresh
          </TooltipTrigger>
          <TooltipContent>Refresh the list</TooltipContent>
        </Tooltip>
        <a href='#ticket'>
          <Tooltip>
            <TooltipTrigger render={<span role='img' aria-label='Mail' />}>
              ✉
            </TooltipTrigger>
            <TooltipContent>Channel: Email</TooltipContent>
          </Tooltip>
        </a>
      </>,
    );
    const user = userEvent.setup();
    await user.pointer({
      keys: '[TouchA]',
      target: screen.getByRole('button', { name: 'Refresh' }),
    });
    expect(pressed).toBe(1);
    await user.pointer({ keys: '[TouchA]', target: screen.getByRole('img') });
    expect(shown()).not.toBe('Channel: Email');
  });

  it('lets a caller cancel what a tap opens, as a value that fits does', async () => {
    render(
      <Tooltip onOpenChange={(open, details) => open && details.cancel()}>
        <TooltipTrigger render={<span />}>Fits</TooltipTrigger>
        <TooltipContent>Fits</TooltipContent>
      </Tooltip>,
    );
    const user = userEvent.setup();
    await user.pointer({ keys: '[TouchA]', target: screen.getByText('Fits') });
    expect(shown()).toBeNull();
  });
});
