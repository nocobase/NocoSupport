import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import ts from 'typescript';
import userEvent from '@testing-library/user-event';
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
      const file = ts.createSourceFile(
        path,
        readFileSync(path, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      );
      const visit = (node: ts.Node): void => {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          const tag = node.tagName.getText(file);
          const titled = node.attributes.properties.some(
            (attribute) =>
              ts.isJsxAttribute(attribute) &&
              attribute.name.getText(file) === 'title',
          );
          if (titled && /^[a-z]/u.test(tag) && !own.has(tag)) {
            const { line } = file.getLineAndCharacterOfPosition(
              node.getStart(file),
            );
            offending.push(`${relative(root, path)}:${line + 1} <${tag}>`);
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(file);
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
