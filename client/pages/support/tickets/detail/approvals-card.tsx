import { createUuid, useApiClient, useToaster } from '@nocobase/app-client';
import {
  documentPagePath,
  useApprovalApi,
} from '@nocobase/app-plugin-approvals/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { PlusIcon } from 'lucide-react';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { APPROVAL_STATES } from '../../approval-states.js';
import { ApprovalStatusBadge } from '../../badges.js';
import { RowError } from '../../inline-fields.js';
import { RelativeTime } from '../../relative-time.js';
import { SIDE_CARD_ACTION, SideCard } from '../../tasks/side-card.js';
import { CutHint } from '../../truncated.js';

/** The approval the ticket page starts: the package under `approvals/support-request/`. */
const SUPPORT_APPROVAL_KEY = 'support-request';

const TICKET_APPROVALS_TITLE_ID = 'ticket-approvals-title';

/**
 * How the approvals plugin links a document to its ticket: by its number, as the plugin finds documents by a reference
 * only when it reads as `<prefix>:<digits>` (`server/support/approval-ref.ts`).
 */
function ticketRefKey(ticketNumber: number): string {
  return `ticket:${String(ticketNumber)}`;
}

/** A row of the plugin's document list, as far as this card reads it. */
interface TicketApprovalDocument {
  readonly id: string;
  readonly title: string;
  readonly name: string;
  readonly status: string;
  readonly startedAt: string | null;
}

function newRequestId(): string {
  return createUuid();
}

/**
 * The ticket page's Approvals card: the approvals plugin's documents on this ticket (its `refKey`) the viewer may see,
 * newest first, each opening its page in the approval center; Start approval, for who may handle the ticket and start
 * the support approval, saves a draft on this ticket and opens it there to be filled in and submitted.
 */
export function TicketApprovalsCard({
  ticketNumber,
  canHandle,
  revision,
  onSettled,
}: {
  readonly ticketNumber: number;
  readonly canHandle: boolean;
  /** Moves when the ticket was read again, so the card follows it (polling, Refresh, a write). */
  readonly revision: number;
  /** Its first read answered, so the side column can show it at its size. */
  readonly onSettled?: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const toaster = useToaster();
  const navigate = useNavigate();
  const client = useApiClient();
  const approvalApi = useApprovalApi();
  const documents = useListData<{ data: TicketApprovalDocument[] }>(
    `approvalFlows/documents?${new URLSearchParams({
      refKey: ticketRefKey(ticketNumber),
      pageSize: '50',
    }).toString()}`,
  );
  const startable = useListData<{ data: { key: string }[] }>(
    'approvalFlows?startable=true',
    { active: canHandle },
  );
  const { reload } = documents;
  useEffect(() => {
    if (revision > 0) reload();
  }, [revision, reload]);
  const rows = documents.data?.data;
  const settled = rows !== undefined || documents.error !== undefined;
  useEffect(() => {
    if (settled) onSettled?.();
  }, [settled, onSettled]);

  // One draft per click, however often its requests are retried.
  const requestId = useRef(newRequestId());
  const [starting, setStarting] = useState(false);
  async function start(): Promise<void> {
    setStarting(true);
    try {
      const form = await approvalApi.startForm(SUPPORT_APPROVAL_KEY, locale);
      const created = await client.request<{ data: { id: string } }>({
        method: 'POST',
        path: `approvalFlows/${encodeURIComponent(SUPPORT_APPROVAL_KEY)}/documents`,
        json: {
          versionId: form.versionId,
          revision: form.revision,
          values: {},
          submit: false,
          refKey: ticketRefKey(ticketNumber),
          requestId: requestId.current,
        },
      });
      requestId.current = newRequestId();
      void navigate(documentPagePath(created.data.id));
    } catch {
      toaster.show({ type: 'error', title: t('approvals.card.startFailed') });
    } finally {
      setStarting(false);
    }
  }

  const canStart =
    canHandle &&
    (startable.data?.data.some((flow) => flow.key === SUPPORT_APPROVAL_KEY) ??
      false);
  // Nothing to show and nothing to do: the viewer sees no approval on this ticket and may start none.
  if (rows && rows.length === 0 && !canStart) return null;

  const actions = canStart ? (
    <Button
      variant='ghost'
      size='xs'
      className={SIDE_CARD_ACTION}
      disabled={starting}
      onClick={() => void start()}
    >
      {starting ? (
        <Spinner data-icon='inline-start' />
      ) : (
        <PlusIcon data-icon='inline-start' />
      )}
      {t('approvals.card.start')}
    </Button>
  ) : undefined;

  let content: ReactElement;
  if (documents.error && !rows) {
    content = (
      <div className='flex flex-wrap items-center gap-2'>
        <RowError message={t('approvals.card.failed')} />
        <Button variant='outline' size='sm' onClick={reload}>
          {t('status.retry')}
        </Button>
      </div>
    );
  } else if (!rows) {
    content = (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-2'
      >
        <Skeleton className='h-4 w-3/4' />
        <Skeleton className='h-4 w-1/2' />
      </div>
    );
  } else if (rows.length === 0) {
    content = (
      <p className='text-sm text-muted-foreground'>
        {t('approvals.card.empty')}
      </p>
    );
  } else {
    // Less the rows' hover padding at its foot, as a ticket's tasks do: the two lists read as one kind of row.
    content = (
      <ul className='-mb-1.5 flex flex-col gap-0.5'>
        {rows.map((row) => {
          const title = row.title || row.name;
          const status = APPROVAL_STATES.find((item) => item === row.status);
          return (
            // ui-component-exception: a side card's few linked records, read as the ticket's tasks card reads them, not a record list for a DataTable.
            <li
              key={row.id}
              className='relative -mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-hover'
            >
              <div className='min-w-0 flex-1'>
                <CutHint
                  text={title}
                  render={
                    <RecordLink
                      data-ticket-approval={row.id}
                      to={documentPagePath(row.id)}
                      // The whole row opens it, and answers the pointer with its background rather than an underline.
                      className='block truncate after:absolute after:inset-0 hover:no-underline'
                    />
                  }
                >
                  {title}
                </CutHint>
              </div>
              {status ? (
                <ApprovalStatusBadge status={status} className='shrink-0' />
              ) : null}
              {row.startedAt ? (
                <RelativeTime
                  at={row.startedAt}
                  full={new Date(row.startedAt).toLocaleString(locale)}
                  className='relative z-10 shrink-0 text-xs text-muted-foreground'
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <SideCard
      title={t('approvals.card.title')}
      // On the ticket's side column, which frames nothing (as a company's does).
      framed={false}
      titleId={TICKET_APPROVALS_TITLE_ID}
      actions={actions}
    >
      {content}
    </SideCard>
  );
}
