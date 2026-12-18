import { useApiClient } from '@nocobase/app-client';
import {
  createLifecycleHook,
  type UseRecordLifecycle,
} from '@nocobase/lifecycle/react';

import { useListData } from '#hooks/use-list-data';

import type { TicketOptions, TicketOptionsState } from './types.js';

/** The enabled tags and sub-statuses ticket forms and filters offer (`GET /ticketOptions`). */
export function useTicketOptions(enabled = true): TicketOptionsState {
  const request = useListData<{ data: TicketOptions }>('ticketOptions', {
    active: enabled,
  });
  return {
    options: request.data?.data,
    loading: enabled && request.loading,
    error: request.error,
    reload: request.reload,
  };
}

/**
 * The tickets lifecycle's record routes, `/api/lifecycles/tickets/…` (server/routes/support/ticket-lifecycle.ts). The
 * ticket page uses it to notice, every 4 s, that someone else moved the ticket on, and fires transitions through its
 * client with the version the page shows.
 */
export const useTicketLifecycle: UseRecordLifecycle = createLifecycleHook({
  useTransport: useApiClient,
  basePath: 'lifecycles',
});

export const TICKET_LIFECYCLE = 'tickets';
