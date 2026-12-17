import { ApiError, apiErrorHandler } from '@nocobase/app-server/router';
import type { Context } from 'hono';

import type { ApiLimitKind } from '../../support/api-limits.js';
import { SUPPORT_DOMAIN } from './shared.js';

export function rateLimited(
  c: Context,
  kind: ApiLimitKind,
  retryAfter: number,
) {
  const response = apiErrorHandler(
    new ApiError({
      status: 'RESOURCE_EXHAUSTED',
      reason: 'RATE_LIMITED',
      domain: SUPPORT_DOMAIN,
      message: 'Too many requests. Retry after the time in Retry-After.',
      metadata: { retryAfterSeconds: retryAfter, limit: kind },
    }),
    c,
  );
  response.headers.set('Retry-After', String(retryAfter));
  return response;
}

export const pendingUploadsFull = () =>
  new ApiError({
    status: 'RESOURCE_EXHAUSTED',
    reason: 'PENDING_UPLOADS_FULL',
    domain: SUPPORT_DOMAIN,
    message:
      'The unattached upload quota is full or this file would exceed it. Attach waiting files or let them expire.',
  });
