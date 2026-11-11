import { expect, it } from 'vitest';

import { clockHour } from '../../client/pages/inbox/when.js';

it('writes two-digit hours on a 24-hour clock and the plain hour on a 12-hour one', () => {
  expect(clockHour('zh-CN')).toBe('2-digit');
  expect(clockHour('de-DE')).toBe('2-digit');
  expect(clockHour('en-US')).toBe('numeric');
  const midnight = new Date(2025, 9, 2, 0, 12);
  expect(
    new Intl.DateTimeFormat('zh-CN', {
      hour: clockHour('zh-CN'),
      minute: '2-digit',
    }).format(midnight),
  ).toBe('00:12');
});
