import { act, renderHook, waitFor } from '@testing-library/react';
import { enUS } from 'date-fns/locale/en-US';
import { zhCN } from 'date-fns/locale/zh-CN';
import { expect, it } from 'vitest';

import {
  dateLocaleOf,
  loadDateLocale,
  useDateLocale,
} from '../../client/hooks/use-date-locale.js';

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
