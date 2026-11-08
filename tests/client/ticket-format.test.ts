import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useTicketFormat } from '../../client/pages/support/tickets/format.js';

const language = vi.hoisted(() => ({ locale: 'zh-CN' }));

vi.mock('@nocobase/i18n/client', () => ({
  useLocale: () => ({ locale: language.locale }),
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('useTicketFormat dates', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 8, 12, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
    language.locale = 'zh-CN';
  });

  it('leaves the year out of a date in the current year', () => {
    const { result } = renderHook(() => useTicketFormat());
    const thisYear = result.current.dateTime(
      new Date(2026, 10, 9, 14, 42).toISOString(),
    );
    expect(thisYear).not.toContain('2026');
    expect(thisYear).toContain('11月9日');
    expect(thisYear).toContain('14:42');
    expect(result.current.date('2026-03-05')).toBe('3月5日');
  });

  it('keeps the year for any other year', () => {
    const { result } = renderHook(() => useTicketFormat());
    expect(
      result.current.dateTime(new Date(2027, 0, 2, 9, 5).toISOString()),
    ).toContain('2027');
    expect(result.current.date('2025-12-31')).toContain('2025');
  });

  it('leaves the year out in English too', () => {
    language.locale = 'en-US';
    const { result } = renderHook(() => useTicketFormat());
    const thisYear = result.current.dateTime(
      new Date(2026, 10, 9, 14, 42).toISOString(),
    );
    expect(thisYear).not.toContain('2026');
    expect(thisYear).toContain('Nov 9');
    expect(
      result.current.fullDateTime(new Date(2026, 10, 9).toISOString()),
    ).toContain('2026');
  });
});
