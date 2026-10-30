/**
 * A whole number typed into a number field, full-width digits included ("３" → 3, preset workflows design §10), or
 * null when it is not one.
 */
export function wholeNumber(text: string): number | null {
  const ascii = text
    .trim()
    .replace(/[０-９]/gu, (digit) =>
      String.fromCharCode(digit.charCodeAt(0) - 0xfee0),
    );
  if (!/^\d+$/u.test(ascii)) return null;
  return Number(ascii);
}
