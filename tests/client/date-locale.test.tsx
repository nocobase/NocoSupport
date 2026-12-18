import { act, renderHook, waitFor } from '@testing-library/react';
import { enUS } from 'date-fns/locale/en-US';
import { zhCN } from 'date-fns/locale/zh-CN';
import { expect, it, vi } from 'vitest';

import {
  dateLocaleOf,
  loadDateLocale,
  useDateLocale,
} from '../../client/hooks/use-date-locale.js';

// Japanese calendar words fail to download the first time, as when the connection drops.
const attempts = vi.hoisted(() => ({ ja: 0 }));
vi.mock('date-fns/locale/ja', async (importOriginal) => {
  attempts.ja++;
  if (attempts.ja === 1) throw new TypeError('Failed to fetch');
  return importOriginal();
});

it('loads a language’s calendar words when first shown, English meanwhile, and follows a change of language', async () => {
  const { result, rerender } = renderHook(
    ({ locale }: { locale: string }) => useDateLocale(locale),
    { initialProps: { locale: 'en-US' } },
  );
  expect(result.current).toBe(enUS);
  rerender({ locale: 'zh-CN' });
  await waitFor(() => expect(result.current).toBe(zhCN));
  // Loaded once, it is there at once for every later reader.
  expect(dateLocaleOf('zh-CN')).toBe(zhCN);
  await act(async () => rerender({ locale: 'en-US' }));
  expect(result.current).toBe(enUS);
});

it('reads a language without its own calendar words in English', async () => {
  expect(await loadDateLocale('xx-XX')).toBe(enUS);
  expect(dateLocaleOf('xx-XX')).toBe(enUS);
});

it('keeps English when a language’s calendar words fail to download, and tries again', async () => {
  vi.useFakeTimers();
  try {
    const { result } = renderHook(() => useDateLocale('ja-JP'));
    // The first download fails.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toBe(enUS);
    // Tried again a moment later, it loads.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(attempts.ja).toBe(2);
    vi.useRealTimers();
    await waitFor(() => expect(result.current.code).toBe('ja'));
  } finally {
    vi.useRealTimers();
  }
});
