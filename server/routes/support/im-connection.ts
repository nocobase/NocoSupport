import { ApiError } from '@nocobase/app-server/router';
import type { ImConnection } from '../../providers/support-im/connection.js';
import { SUPPORT_DOMAIN } from './shared.js';

/** Updating a connection can omit secrets. Reconnecting after deletion requires them all again. */
export async function connectionForSave<T extends object>(
  support: ImConnection,
  input: T,
  required: {
    fields: readonly (keyof T & string)[];
    keeps: 'token' | 'tokens' | 'secret';
    message: string;
    description: string;
  },
) {
  if (!support.canSeal)
    throw new ApiError({
      status: 'FAILED_PRECONDITION',
      reason: support.platform.toUpperCase() + '_SECRETS_NOT_CONFIGURED',
      domain: SUPPORT_DOMAIN,
      message: `The application has no master keys to keep the ${required.keeps} with.`,
    });
  const existing = await support.record();
  if (!existing) {
    const field = required.fields.find((key) => !input[key]);
    if (field)
      throw new ApiError({
        status: 'INVALID_ARGUMENT',
        reason: 'INVALID_INPUT',
        domain: SUPPORT_DOMAIN,
        message: required.message,
        fieldViolations: [{ field, description: required.description }],
      });
  }
  return existing;
}
