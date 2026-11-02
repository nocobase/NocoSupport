import { describe, expect, it } from 'vitest';

import { personInitials } from '../../client/lib/initials.js';

describe('person initials', () => {
  it('shows a Han name by its last two characters in a Chinese interface', () => {
    expect(personInitials('周建国', 'zh-CN')).toBe('建国');
    expect(personInitials('欧阳娜娜', 'zh-CN')).toBe('娜娜');
    expect(personInitials('李雷', 'zh-CN')).toBe('李雷');
    expect(personInitials('王', 'zh-CN')).toBe('王');
    // A space between surname and given name changes nothing.
    expect(personInitials('周 建国', 'zh-CN')).toBe('建国');
  });

  it('keeps Latin initials for other names and interfaces', () => {
    expect(personInitials('Li Lei', 'zh-CN')).toBe('LL');
    expect(personInitials('alice', 'en-US')).toBe('AL');
    expect(personInitials('Han Meimei', 'en-US')).toBe('HM');
    // Outside a Chinese interface a Han name is not read the Chinese way.
    expect(personInitials('山田太郎', 'en-US')).toBe('山田');
  });

  it('falls back to a question mark without a name', () => {
    expect(personInitials('  ', 'zh-CN')).toBe('?');
  });
});
