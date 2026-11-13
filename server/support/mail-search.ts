/**
 * What a support mail is found by in the support mail list's search: its subject and its sender's name and address,
 * lower case, one line. Kept in `supportMailMessages.searchText` as the mail is kept.
 */
export function mailSearchText(message: {
  readonly subject?: string | null;
  readonly from?: {
    readonly name?: string | null;
    readonly address?: string | null;
  } | null;
}): string {
  return [message.subject, message.from?.name, message.from?.address]
    .filter(
      (part): part is string => typeof part === 'string' && part.trim() !== '',
    )
    .map((part) => part.trim())
    .join(' ')
    .toLowerCase();
}
