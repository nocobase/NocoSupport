import { I18nRuntime } from '@nocobase/i18n';
import { I18nProvider } from '@nocobase/i18n/client';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { SentenceGap } from '../../client/components/sentence-gap.js';
import locales from '../../client/locales/index.js';
import LoginPage from '../../client/pages/auth/login.js';

vi.mock('@nocobase/app-plugin-authentication/client', () => ({
  useAuthenticatorSignInButtons: () => [],
  useAuthenticatorSignInMethods: (methods: readonly unknown[]) => methods,
  useSignUpAvailable: () => true,
  usePasswordSignInAvailable: () => true,
  useTwoFactorChallenge: () => null,
  usePasswordResetCapability: () => ({
    data: { passwordResetAvailable: true },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('@nocobase/app-plugin-authentication/client/actions', () => ({
  usePasswordLogin: () => ({ isPending: false, submit: vi.fn() }),
}));

async function runtime() {
  const value = new I18nRuntime({
    applicationNamespace: 'app',
    defaultLocale: 'en-US',
    locales: ['en-US', 'zh-CN'],
  });
  value.registerApplicationNamespace('app', locales);
  await value.init('en-US');
  return value;
}

it('sets a space between a sentence and what follows it in English, and nothing in Chinese', async () => {
  const value = await runtime();
  render(
    <I18nProvider runtime={value}>
      <p data-testid='line'>
        One.
        <SentenceGap />
        <a href='#more'>More</a>
      </p>
    </I18nProvider>,
  );
  expect(screen.getByTestId('line').textContent).toBe('One. More');
  await act(() => value.changeLanguage('zh-CN'));
  expect(screen.getByTestId('line').textContent).toBe('One.More');
});

it('leaves no gap between a Chinese question and the link that answers it on the sign-in page', async () => {
  const value = await runtime();
  render(
    <I18nProvider runtime={value}>
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    </I18nProvider>,
  );
  const english = screen.getByRole('link', { name: 'Sign up' }).parentElement!;
  expect(english.textContent).toMatch(/\? Sign up$/);
  await act(() => value.changeLanguage('zh-CN'));
  const link = screen.getByRole('link', { name: /注册/ });
  expect(link.parentElement!.textContent).toMatch(/？注册$/);
});
