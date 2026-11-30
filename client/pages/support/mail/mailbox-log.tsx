import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { useParams } from 'react-router';

import { RouteDrawer } from '#components/route-drawer';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#components/ui/tabs';
import { useListData } from '#hooks/use-list-data';
import { LoadError } from '../load-error.js';
import { RelativeTime } from '../relative-time.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import { MAIL_REASONS, useMailReason } from './use-mail-reason.js';
import type { Mailbox } from './types.js';

/** A failure as Mail records it: its code, and whether trying again may help. Never a provider's own message. */
interface LogError {
  readonly code: string;
  readonly category: string;
  readonly retryable: boolean;
}

/** `GET supportMailboxes/:id/syncRuns`: one time the mailbox was checked for new mail. */
interface SyncRun {
  readonly id: string;
  readonly mode: string;
  readonly status: string;
  readonly processedMessages: number;
  readonly error: LogError | null;
  readonly createdAt: string;
  readonly completedAt: string | null;
  readonly canManage: boolean;
}

/** `GET supportMailboxes/:id/submissions`: one mail it sent, without what it said or to whom. */
interface Submission {
  readonly id: string;
  readonly status: string;
  readonly recipientCount: number;
  readonly error: LogError | null;
  readonly createdAt: string;
  readonly canRetry: boolean;
}

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

const RUN_TONES: Readonly<Record<string, Tone>> = {
  completed: 'success',
  running: 'info',
  pending: 'neutral',
  partial: 'warning',
  failed: 'danger',
  cancelled: 'neutral',
};
const SEND_TONES: Readonly<Record<string, Tone>> = {
  accepted: 'success',
  pending: 'neutral',
  submitting: 'info',
  unknown: 'warning',
  failed: 'danger',
  cancelled: 'neutral',
};

/**
 * Route `/settings/support-mailboxes/:mailboxId/log`: a support mailbox's record of taking mail in and sending it, in
 * a drawer over the list, for finding why a customer's mail made no ticket or a reply did not go out. It was System
 * settings › Mail, the Mail plugin's own page, until 2026-11-30, when the user wanted it with the mailbox: only the
 * mailboxes have mail accounts here. No subject, body or recipient is shown, as Mail never showed them.
 */
export default function MailboxLog(): ReactElement {
  const { mailboxId = '' } = useParams();
  const { t } = useTranslation();
  const mailboxes = useListData<{ data: Mailbox[] }>('supportMailboxes');
  const mailbox = mailboxes.data?.data.find((row) => row.id === mailboxId);
  return (
    <RouteDrawer
      title={t('mail.log.title')}
      description={mailbox?.address}
      className='sm:max-w-3xl'
    >
      <Tabs defaultValue='syncRuns'>
        <TabsList>
          <TabsTrigger value='syncRuns'>{t('mail.log.syncRuns')}</TabsTrigger>
          <TabsTrigger value='submissions'>
            {t('mail.log.submissions')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value='syncRuns' className='pt-3'>
          <SyncRuns mailboxId={mailboxId} />
        </TabsContent>
        <TabsContent value='submissions' className='pt-3'>
          <Submissions mailboxId={mailboxId} />
        </TabsContent>
      </Tabs>
    </RouteDrawer>
  );
}

/** What went wrong, in words where the application has them, else Mail's code as it is. */
function ErrorText({
  error,
}: {
  readonly error: LogError | null;
}): ReactElement | null {
  const reason = useMailReason();
  if (!error) return null;
  return (
    <span className='text-xs text-muted-foreground'>
      {MAIL_REASONS.has(error.code) ? reason(error.code) : error.code}
    </span>
  );
}

function SyncRuns({ mailboxId }: { readonly mailboxId: string }) {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const api = useApiClient();
  const toaster = useToaster();
  const [busy, setBusy] = useState<string>();
  const path = `supportMailboxes/${encodeURIComponent(mailboxId)}/syncRuns`;
  const request = useListData<{ data: SyncRun[] }>(path);
  const act = async (run: SyncRun, action: 'retry' | 'cancel') => {
    setBusy(run.id);
    try {
      await api.request({
        path: `${path}/${encodeURIComponent(run.id)}/${action}`,
        method: 'POST',
      });
    } catch {
      toaster.show({ type: 'error', title: t('mail.log.actionFailed') });
    } finally {
      setBusy(undefined);
      request.reload();
    }
  };
  if (request.error)
    return <LoadError error={request.error} onRetry={request.reload} />;
  if (request.loading) return <TableSkeleton />;
  const rows = request.data?.data ?? [];
  if (!rows.length)
    return (
      <p className='text-sm text-muted-foreground'>{t('mail.log.noRuns')}</p>
    );
  return (
    <>
      {/* A check every few seconds that found nothing is said by the latest alone. */}
      <p className='mb-2 text-xs text-muted-foreground'>
        {t('mail.log.runsHint')}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('mail.log.started')}</TableHead>
            <TableHead>{t('mail.log.status')}</TableHead>
            <TableHead>{t('mail.log.taken')}</TableHead>
            <TableHead>
              <span className='sr-only'>{t('support.actions.label')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((run) => (
            <TableRow key={run.id}>
              <TableCell className='text-muted-foreground'>
                <RelativeTime
                  at={run.createdAt}
                  full={format.fullDateTime(run.createdAt)}
                />
              </TableCell>
              <TableCell>
                <span className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                  <StatusBadge tone={RUN_TONES[run.status] ?? 'neutral'}>
                    {t(`mail.log.runStatus.${run.status}`, {
                      defaultValue: run.status,
                    })}
                  </StatusBadge>
                  <ErrorText error={run.error} />
                </span>
              </TableCell>
              <TableCell className='tabular-nums'>
                {run.mode === 'initial'
                  ? t('mail.log.initial', { count: run.processedMessages })
                  : run.processedMessages}
              </TableCell>
              <TableCell className='text-right'>
                {run.canManage &&
                (run.status === 'failed' || run.status === 'partial') ? (
                  <Button
                    variant='outline'
                    size='xs'
                    disabled={busy === run.id}
                    onClick={() => void act(run, 'retry')}
                  >
                    {t('mail.log.retry')}
                  </Button>
                ) : run.canManage &&
                  (run.status === 'pending' || run.status === 'running') ? (
                  <Button
                    variant='ghost'
                    size='xs'
                    disabled={busy === run.id}
                    onClick={() => void act(run, 'cancel')}
                  >
                    {t('mail.log.cancel')}
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}

function Submissions({ mailboxId }: { readonly mailboxId: string }) {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const api = useApiClient();
  const toaster = useToaster();
  const [busy, setBusy] = useState<string>();
  const path = `supportMailboxes/${encodeURIComponent(mailboxId)}/submissions`;
  const request = useListData<{ data: Submission[] }>(path);
  const retry = async (row: Submission) => {
    setBusy(row.id);
    try {
      await api.request({
        path: `${path}/${encodeURIComponent(row.id)}/retry`,
        method: 'POST',
      });
    } catch {
      toaster.show({ type: 'error', title: t('mail.log.actionFailed') });
    } finally {
      setBusy(undefined);
      request.reload();
    }
  };
  if (request.error)
    return <LoadError error={request.error} onRetry={request.reload} />;
  if (request.loading) return <TableSkeleton />;
  const rows = request.data?.data ?? [];
  if (!rows.length)
    return (
      <p className='text-sm text-muted-foreground'>{t('mail.log.noSends')}</p>
    );
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('mail.log.sent')}</TableHead>
          <TableHead>{t('mail.log.status')}</TableHead>
          <TableHead>{t('mail.log.recipients')}</TableHead>
          <TableHead>
            <span className='sr-only'>{t('support.actions.label')}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className='text-muted-foreground'>
              <RelativeTime
                at={row.createdAt}
                full={format.fullDateTime(row.createdAt)}
              />
            </TableCell>
            <TableCell>
              <span className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                <StatusBadge tone={SEND_TONES[row.status] ?? 'neutral'}>
                  {t(`mail.log.sendStatus.${row.status}`, {
                    defaultValue: row.status,
                  })}
                </StatusBadge>
                <ErrorText error={row.error} />
              </span>
            </TableCell>
            <TableCell className='tabular-nums'>{row.recipientCount}</TableCell>
            <TableCell className='text-right'>
              {row.canRetry ? (
                <Button
                  variant='outline'
                  size='xs'
                  disabled={busy === row.id}
                  onClick={() => void retry(row)}
                >
                  {t('mail.log.retry')}
                </Button>
              ) : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
