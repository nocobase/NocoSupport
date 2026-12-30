import {
  ClientApplicationContext,
  createAppClientConfig,
  type ClientApplication,
} from '@nocobase/app-client';
import { I18nRuntime } from '@nocobase/i18n';
import { I18nProvider } from '@nocobase/i18n/client';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import locales from '../../client/locales/index.js';
import enUS from '../../client/locales/en-US.js';
import ForgotPasswordPage from '../../client/pages/auth/forgot-password.js';
import LoginPage from '../../client/pages/auth/login.js';
import RegisterPage from '../../client/pages/auth/register.js';
import ResetPasswordPage from '../../client/pages/auth/reset-password.js';
import { Loading } from '../../client/components/loading.js';

const resetState = vi.hoisted(() => ({
  success: false,
  available: true,
  pending: false,
  failed: false,
  retry: vi.fn(),
}));

vi.mock('@nocobase/app-plugin-authentication/client', () => ({
  useAuthenticatorSignInButtons: () => [],
  useAuthenticatorSignInMethods: (methods: readonly unknown[]) => methods,
  usePasswordSignInAvailable: () => true,
  useTwoFactorChallenge: () => null,
  useSignUpAvailable: () => true,
  usePasswordResetCapability: () => ({
    data: { passwordResetAvailable: resetState.available },
    isPending: resetState.pending,
    isError: resetState.failed,
    refetch: resetState.retry,
  }),
}));

vi.mock('@nocobase/app-plugin-authentication/client/actions', () => ({
  usePasswordLogin: () => ({ isPending: false, submit: vi.fn() }),
  usePasswordRegistration: () => ({ isPending: false, submit: vi.fn() }),
  usePasswordReset: () => ({
    isPending: false,
    isSuccess: resetState.success,
    submit: vi.fn(),
  }),
  usePasswordResetRequest: () => ({
    isPending: false,
    isSuccess: true,
    submit: vi.fn(),
  }),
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
function renderPage(value: I18nRuntime, page: ReactElement) {
  return render(
    <I18nProvider runtime={value}>
      <MemoryRouter>{page}</MemoryRouter>
    </I18nProvider>,
  );
}
describe('authentication translations', () => {
  it('shows translated success and stops offering a second reset', async () => {
    resetState.success = true;
    try {
      const value = await runtime();
      renderPage(value, <ResetPasswordPage />);
      expect(screen.getByRole('status')).toHaveTextContent(
        'Your password has been reset.',
      );
      expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
      await act(() => value.changeLanguage('zh-CN'));
      expect(screen.getByRole('status')).toHaveTextContent(
        '密码已重置，请用新密码登录。',
      );
    } finally {
      resetState.success = false;
    }
  });
  it('hides the form when capability is disabled and allows retry after a failed lookup', async () => {
    resetState.available = false;
    try {
      const value = await runtime();
      const view = renderPage(value, <ResetPasswordPage />);
      expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
      resetState.failed = true;
      view.rerender(
        <I18nProvider runtime={value}>
          <MemoryRouter>
            <ResetPasswordPage />
          </MemoryRouter>
        </I18nProvider>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(resetState.retry).toHaveBeenCalledOnce();
    } finally {
      resetState.available = true;
      resetState.failed = false;
      resetState.retry.mockReset();
    }
  });

  it('updates the login page, its activity panel and visibility control on language change', async () => {
    const value = await runtime();
    renderPage(value, <LoginPage />);
    await act(() => value.changeLanguage('zh-CN'));
    expect(screen.getByRole('heading', { name: '欢迎回来' })).toBeVisible();
    expect(screen.getByLabelText('用户名或邮箱')).toBeVisible();
    expect(screen.getByRole('button', { name: '显示密码' })).toBeVisible();
    expect(screen.getByRole('link', { name: '注册' })).toBeVisible();
    // The right side tells a ticket's way, not the template's NocoBase brand.
    expect(
      screen.getByRole('heading', { name: '每张工单，人和 Agent 一起接住' }),
    ).toBeVisible();
    expect(screen.queryByText('AI 原生应用平台')).toBeNull();
    await act(() => value.changeLanguage('en-US'));
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  });
  it('tells a ticket from a question to resolved on the sign-in page, one step at a time, then again', async () => {
    vi.useFakeTimers();
    try {
      const value = await runtime();
      renderPage(value, <LoginPage />);
      // One step at a time: each is timed from the render of the one before.
      const advance = async (steps: number, ms = 2200) => {
        for (let index = 0; index < steps; index += 1)
          await act(() => vi.advanceTimersByTimeAsync(ms));
      };
      expect(
        screen.getByText(enUS.loginActivity.steps.asked),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(enUS.loginActivity.steps.triaged),
      ).not.toBeInTheDocument();
      // Two steps on, the agent has triaged it: its priority shows.
      await advance(2);
      expect(
        screen.getByText(enUS.loginActivity.steps.triaged),
      ).toBeInTheDocument();
      expect(
        screen.getByText(enUS.loginActivity.ticket.priority),
      ).toBeInTheDocument();
      // At the end it is resolved within its SLA, held, then the story starts again.
      await advance(5);
      expect(
        screen.getByText(enUS.loginActivity.steps.resolved),
      ).toBeInTheDocument();
      expect(
        screen.getByText(enUS.loginActivity.ticket.slaMet),
      ).toBeInTheDocument();
      await advance(1, 5000);
      expect(
        screen.queryByText(enUS.loginActivity.steps.resolved),
      ).not.toBeInTheDocument();
      expect(
        screen.getByText(enUS.loginActivity.steps.asked),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
  it('shows the configured logo and title, or the NocoSupport logo with none set', async () => {
    const value = await runtime();
    const { unmount } = renderPage(value, <LoginPage />);
    expect(
      screen.getAllByRole('img', { name: 'NocoSupport' })[0],
    ).toHaveAttribute('src', expect.stringMatching(/nocosupport-logo\.svg$/u));
    unmount();

    const app = {
      config: createAppClientConfig({
        rawConfig: { app: { title: 'Acme', logo: '/assets/acme.svg' } },
      }),
    } as unknown as ClientApplication;
    renderPage(
      value,
      <ClientApplicationContext.Provider value={app}>
        <LoginPage />
      </ClientApplicationContext.Provider>,
    );
    expect(screen.getByText('Acme')).toBeVisible();
    expect(
      document.querySelector('img[src$="/assets/acme.svg"]'),
    ).not.toBeNull();
    expect(screen.queryByRole('img', { name: 'NocoSupport' })).toBeNull();
  });
  it('retranslates an existing password mismatch', async () => {
    const value = await runtime();
    const { container } = renderPage(value, <RegisterPage />);
    for (const [label, text] of [
      ['Name', 'Test'],
      ['Username', 'tester'],
      ['Email', 'tester@example.test'],
    ]) {
      fireEvent.change(screen.getByLabelText(label!), {
        target: { value: text },
      });
    }
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'one' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'two' },
    });
    fireEvent.submit(container.querySelector('form')!);
    expect(screen.getByText("Passwords don't match.")).toBeVisible();
    await act(() => value.changeLanguage('zh-CN'));
    expect(screen.getByText('两次输入的密码不一致。')).toBeVisible();
  });
  it('translates reset states and generic loading', async () => {
    const value = await runtime();
    renderPage(
      value,
      <>
        <ResetPasswordPage />
        <ForgotPasswordPage />
        <Loading />
      </>,
    );
    await act(() => value.changeLanguage('zh-CN'));
    expect(screen.getByText('此密码重置链接无效或已过期。')).toBeVisible();
    expect(screen.getByText('如果账户存在，重置链接已发送。')).toBeVisible();
    expect(await screen.findByRole('status', { name: '加载中' })).toBeVisible();
  });
});
