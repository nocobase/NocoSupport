import { describe, expect, it } from 'vitest';

import {
  avatarInitials,
  avatarTextSize,
  avatarTone,
} from '../../client/lib/avatar.js';

describe('avatar', () => {
  it('reads a name as the account menu does', () => {
    expect(avatarInitials('周建国')).toBe('建国');
    expect(avatarInitials('欧阳 娜娜')).toBe('娜娜');
    expect(avatarInitials('王')).toBe('王');
    expect(avatarInitials('Super Admin')).toBe('SA');
    expect(avatarInitials('alice')).toBe('A');
    expect(avatarInitials('  ')).toBe('?');
  });

  it('gives a person the same colour every time, and others their own', () => {
    expect(avatarTone('contact-1')).toBe(avatarTone('contact-1'));
    const tones = new Set(
      Array.from({ length: 12 }, (_, index) => avatarTone(`contact-${index}`)),
    );
    expect(tones.size).toBeGreaterThan(3);
  });

  it('sets two characters smaller than one, so both fit the circle', () => {
    expect(avatarTextSize('建国')).toContain('text-[36cqw]');
    expect(avatarTextSize('王')).toContain('text-[44cqw]');
  });
});
