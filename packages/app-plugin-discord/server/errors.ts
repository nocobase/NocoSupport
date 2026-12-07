export type DiscordErrorCode =
  'CONNECTION_NOT_FOUND' | 'NOTIFICATIONS_OFF' | 'BOT_TOKEN_MISSING';

/** A refusal of the plugin's own, which its routes answer with the code as the reason. */
export class DiscordError extends Error {
  constructor(
    readonly code: DiscordErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DiscordError';
  }
}

export function isDiscordError(error: unknown): error is DiscordError {
  return error instanceof DiscordError;
}
