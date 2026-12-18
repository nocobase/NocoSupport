import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import {
  PropertyCard,
  PropertyLink,
} from '../../client/components/property-fields.js';
import { linkHref } from '../../client/lib/link-href.js';

test('only an http(s) address opens as a link', () => {
  expect(linkHref('acme.test')).toBe('https://acme.test');
  expect(linkHref('acme.test:8080/x')).toBe('https://acme.test:8080/x');
  expect(linkHref('acme.test:8080')).toBe('https://acme.test:8080');
  expect(linkHref('www.linkedin.com:443/company/acme?x=1')).toBe(
    'https://www.linkedin.com:443/company/acme?x=1',
  );
  expect(linkHref('http://acme.test')).toBe('http://acme.test');
  expect(linkHref('HTTPS://acme.test')).toBe('HTTPS://acme.test');
  for (const address of [
    'ms-word:ofe|u|https://acme.test/x@linkedin.com/company/acme',
    'vscode:payload@linkedin.com/company/acme',
    // Digits after a scheme are not a port.
    'vscode:123@linkedin.com/company/acme',
    'localhost:3000',
    'ssh://linkedin.com/company/acme',
    'smb://linkedin.com/company/acme',
    'file:///etc/passwd',
    'data:text/html,x',
    'javascript:alert(1)',
  ])
    expect(linkHref(address)).toBeUndefined();
});

function inline(value: string) {
  return render(
    <PropertyCard title='About' variant='inline'>
      <PropertyLink
        id='site'
        label='Website'
        value={value}
        onChange={() => true}
      />
    </PropertyCard>,
  );
}

test('a web address is a chip that opens it', () => {
  inline('www.acme.test/about');
  const link = screen.getByRole('link', { name: /Website/u });
  expect(link).toHaveAttribute('href', 'https://www.acme.test/about');
  expect(link).toHaveTextContent('acme.test');
});

test('an address with another scheme shows as plain text, as written', () => {
  const value = 'ms-word:ofe|u|https://acme.test/x@linkedin.com/company/acme';
  const { container } = inline(value);
  expect(screen.queryByRole('link')).toBeNull();
  expect(container.querySelector('a[href]')).toBeNull();
  expect(screen.getByText(value).closest('[data-copy]')).toHaveAttribute(
    'data-copy',
    value,
  );
});

test('an address with another scheme gives its whole text in a hint, and stays plain', async () => {
  const value = 'vscode:123@linkedin.com/company/acme';
  const { container } = inline(value);
  const chip = screen.getByText(value).closest('[data-copy]')!;
  // Not a native title, which a touch screen never shows.
  expect(chip).not.toHaveAttribute('title');
  await userEvent.setup().hover(screen.getByText(value));
  await waitFor(() =>
    expect(
      document.querySelector('[data-slot="tooltip-content"][data-open]'),
    ).toHaveTextContent(value),
  );
  expect(container.querySelector('a[href]')).toBeNull();
  expect(document.querySelector('a[href^="vscode"]')).toBeNull();
});

test('read only, an address with another scheme gives its hint on a tap', async () => {
  const value = 'vscode:123@linkedin.com/company/acme';
  render(
    <PropertyCard title='About' variant='inline'>
      <PropertyLink
        id='site'
        label='Website'
        value={value}
        disabled
        onChange={() => true}
      />
    </PropertyCard>,
  );
  await userEvent
    .setup()
    .pointer({ keys: '[TouchA]', target: screen.getByText(value) });
  await waitFor(() =>
    expect(
      document.querySelector('[data-slot="tooltip-content"][data-open]'),
    ).toHaveTextContent(value),
  );
  expect(document.querySelector('a[href]')).toBeNull();
});

test('a scheme followed by digits shows as plain text, as written', () => {
  const value = 'vscode:123@linkedin.com/company/acme';
  const { container } = inline(value);
  expect(container.querySelector('a[href]')).toBeNull();
  expect(screen.getByText(value)).toBeInTheDocument();
});

test('the form variant offers no open button for a scheme followed by digits', () => {
  const { container } = render(
    <PropertyLink
      id='site'
      label='LinkedIn'
      value='vscode:123@linkedin.com/company/acme'
      onChange={() => true}
    />,
  );
  expect(screen.getByRole('textbox', { name: 'LinkedIn' })).toHaveValue(
    'vscode:123@linkedin.com/company/acme',
  );
  expect(container.querySelector('a[href]')).toBeNull();
});

test('the form variant offers no open button for another scheme', () => {
  const { container, rerender } = render(
    <PropertyLink
      id='site'
      label='Website'
      value='vscode://file/etc/passwd'
      onChange={() => true}
    />,
  );
  expect(screen.getByRole('textbox', { name: 'Website' })).toHaveValue(
    'vscode://file/etc/passwd',
  );
  expect(container.querySelector('a[href]')).toBeNull();
  rerender(
    <PropertyLink
      id='site'
      label='Website'
      value='https://acme.test'
      onChange={() => true}
    />,
  );
  expect(screen.getByRole('link')).toHaveAttribute('href', 'https://acme.test');
});
