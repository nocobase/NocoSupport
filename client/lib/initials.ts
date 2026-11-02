// A person's initials for an avatar without a picture.
//
// In Chinese the surname comes first and colleagues go by the given name, so a Chinese interface shows a name written
// in Han characters by its last two (周建国 → 建国, 欧阳娜娜 → 娜娜, 李雷 → 李雷), as Feishu and DingTalk do. Han-only
// names cannot be told apart from Japanese ones by their characters, and Japanese workplaces go by the surname, so the
// rule follows the interface language rather than the script. Any other name keeps the Latin habit: the first letters
// of its first two words, or the first two letters of a single word.

const HAN_NAME = /^\p{Script=Han}+$/u;

export function personInitials(name: string, locale: string): string {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return '?';
  const joined = words.join('');
  if (locale.startsWith('zh') && HAN_NAME.test(joined))
    return Array.from(joined).slice(-2).join('');
  if (words.length === 1)
    return Array.from(words[0] ?? '?')
      .slice(0, 2)
      .join('')
      .toUpperCase();
  return words
    .slice(0, 2)
    .map((word) => Array.from(word)[0]?.toUpperCase() ?? '')
    .join('');
}
