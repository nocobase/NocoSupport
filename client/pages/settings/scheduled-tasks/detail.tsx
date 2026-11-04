import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { HistoryIcon, TimerIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useParams } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { PropertyCard, PropertyRow } from '#components/property-fields';
import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { useListData } from '#hooks/use-list-data';

import { EmptyValue } from '../../support/empty-value.js';
import { statusOf } from '../../support/errors.js';
import { LoadError } from '../../support/load-error.js';
import { DetailSkeleton } from '../../support/skeletons.js';
import { RefreshButton } from '../../support/tickets/refresh-button.js';
import { useTicketFormat } from '../../support/tickets/format.js';
import { usePropertyLabels } from '../../support/use-property-labels.js';
import {
  OCCURRENCE_TONE,
  type Occurrence,
  SCHEDULE_TONE,
  SCHEDULES_PATH,
  type Schedule,
  scheduleState,
  useScheduleToggle,
  useScheduleWords,
} from './model.js';
import { ScheduleSwitch } from './schedule-switch.js';

const RUNS_PAGE = 20;

interface RunsPage {
  readonly data: readonly Occurrence[];
  readonly meta: { readonly nextPageToken?: string };
}

interface Older {
  /** The newest page these older runs follow; a refresh starts again from the newest page. */
  readonly base: RunsPage | undefined;
  readonly items: readonly Occurrence[];
  readonly next?: string;
  readonly loading: boolean;
  readonly failed: boolean;
}

/**
 * Route `/settings/scheduled-tasks/:scheduleId` (inbox design §9.3): one scheduled task, its particulars and its runs,
 * newest first, 20 at a time. Refresh reads the task and the first page of runs again.
 */
export default function ScheduledTaskPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const api = useApiClient();
  const { scheduleId = '' } = useParams();
  const words = useScheduleWords();
  const labels = usePropertyLabels();
  const path = `${SCHEDULES_PATH}/${encodeURIComponent(scheduleId)}`;
  const request = useListData<{ data: Schedule }>(path);
  const runs = useListData<RunsPage>(
    `${path}/occurrences?pageSize=${RUNS_PAGE}`,
  );
  const [gone, setGone] = useState(false);
  const firstPage = runs.data;
  const [olderState, setOlderState] = useState<Older>({
    base: undefined,
    items: [],
    loading: false,
    failed: false,
  });
  const older = useMemo<Older>(
    () =>
      olderState.base === firstPage
        ? olderState
        : {
            base: firstPage,
            items: [],
            next: firstPage?.meta.nextPageToken,
            loading: false,
            failed: false,
          },
    [firstPage, olderState],
  );
  const olderRequestRef = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => olderRequestRef.current?.abort(), []);

  const loadOlder = useCallback(() => {
    const token = older.next;
    if (!token) return;
    olderRequestRef.current?.abort();
    const controller = new AbortController();
    olderRequestRef.current = controller;
    const base = older;
    setOlderState({ ...base, loading: true, failed: false });
    api
      .request<RunsPage>({
        path: `${path}/occurrences`,
        query: { pageSize: RUNS_PAGE, pageToken: token },
        signal: controller.signal,
      })
      .then(
        (page) =>
          setOlderState({
            base: base.base,
            items: [...base.items, ...page.data],
            next: page.meta.nextPageToken,
            loading: false,
            failed: false,
          }),
        () => {
          if (!controller.signal.aborted)
            setOlderState({ ...base, loading: false, failed: true });
        },
      );
  }, [api, older, path]);

  const schedule = request.data?.data;
  const toggle = useScheduleToggle(
    (next) => request.replaceData({ data: next }),
    () => setGone(true),
    request.reload,
  );
  const refresh = (): void => {
    request.reload();
    runs.reload();
  };

  const backToList = (
    <Button
      variant='outline'
      size='sm'
      nativeButton={false}
      render={
        <Link
          to={{ pathname: '..', search: location.search }}
          relative='path'
        />
      }
    >
      {t('scheduledTasks.backToList')}
    </Button>
  );

  if (gone || (request.error && statusOf(request.error) === 404))
    return (
      <PageContainer>
        <Empty className='min-h-48 border border-dashed'>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <TimerIcon />
            </EmptyMedia>
            <EmptyTitle>{t('scheduledTasks.notFound')}</EmptyTitle>
          </EmptyHeader>
          <EmptyContent>{backToList}</EmptyContent>
        </Empty>
      </PageContainer>
    );
  if (request.error && !schedule)
    return (
      <PageContainer>
        <LoadError error={request.error} onRetry={request.reload} />
      </PageContainer>
    );
  if (!schedule)
    return (
      <PageContainer>
        <div
          role='status'
          aria-label={t('status.loading')}
          className='flex flex-col gap-6'
        >
          <Skeleton className='h-8 w-64' />
          <div className='rounded-lg border p-4'>
            <DetailSkeleton rows={8} />
          </div>
          <div className='flex flex-col gap-2'>
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className='h-9 w-full' />
            ))}
          </div>
        </div>
      </PageContainer>
    );

  const state = scheduleState(schedule);
  const description = words.description(schedule);
  const allRuns = [...(firstPage?.data ?? []), ...older.items];

  return (
    <PageContainer>
      {/* A failed refresh keeps what it could not refresh, so it has to say so. */}
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : null}
      <PageHeader
        title={
          <span className='flex flex-wrap items-center gap-2'>
            {words.title(schedule)}
            <StatusBadge tone={SCHEDULE_TONE[state]} size='sm'>
              {words.state(schedule)}
            </StatusBadge>
          </span>
        }
        description={description ?? undefined}
        actions={
          <>
            {schedule.lifecycleState === 'active' ? (
              <ScheduleSwitch schedule={schedule} onToggle={toggle} />
            ) : null}
            <RefreshButton
              loading={request.loading || runs.loading}
              onRefresh={refresh}
            />
          </>
        }
      />
      <PropertyCard
        title={t('scheduledTasks.info')}
        variant='inline'
        labels={labels}
      >
        <PropertyRow label={t('scheduledTasks.fields.key')}>
          <span className='font-mono text-xs break-all'>{schedule.key}</span>
        </PropertyRow>
        <PropertyRow label={t('scheduledTasks.columns.schedule')}>
          <span className='flex flex-col gap-0.5'>
            <span className='font-mono text-xs'>{schedule.cron}</span>
            {words.plan(schedule) ? (
              <span className='text-xs text-muted-foreground'>
                {words.plan(schedule)}
              </span>
            ) : null}
          </span>
        </PropertyRow>
        <PropertyRow label={t('scheduledTasks.fields.timezone')}>
          {schedule.timezone}
        </PropertyRow>
        <PropertyRow label={t('scheduledTasks.columns.nextRunAt')}>
          {schedule.nextRunAt && state === 'active' ? (
            words.dateTime(schedule.nextRunAt)
          ) : (
            <EmptyValue />
          )}
        </PropertyRow>
        <PropertyRow label={t('scheduledTasks.columns.lastRunAt')}>
          {schedule.lastRunAt
            ? words.dateTime(schedule.lastRunAt)
            : t('scheduledTasks.never')}
        </PropertyRow>
        <PropertyRow label={t('scheduledTasks.fields.target')}>
          {schedule.targetSummary.href ? (
            <RecordLink to={schedule.targetSummary.href}>
              {words.target(schedule)}
            </RecordLink>
          ) : (
            words.target(schedule)
          )}
        </PropertyRow>
        <PropertyRow label={t('scheduledTasks.columns.runs')}>
          <span className='tabular-nums'>{words.count(schedule.runCount)}</span>
        </PropertyRow>
        <PropertyRow label={t('scheduledTasks.columns.succeeded')}>
          <span className='tabular-nums'>
            {words.count(schedule.completedCount)}
          </span>
        </PropertyRow>
      </PropertyCard>
      <section
        aria-labelledby='scheduled-task-runs'
        className='flex flex-col gap-3'
      >
        <h2 id='scheduled-task-runs' className='text-base font-semibold'>
          {t('scheduledTasks.history')}
        </h2>
        {/* A failed refresh keeps the rows it could not refresh, so it has to say so. */}
        {runs.error && firstPage ? (
          <LoadError error={runs.error} onRetry={runs.reload} />
        ) : null}
        {runs.error && !firstPage ? (
          <LoadError error={runs.error} onRetry={runs.reload} />
        ) : !firstPage ? (
          <div
            role='status'
            aria-label={t('status.loading')}
            className='flex flex-col gap-2'
          >
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className='h-9 w-full' />
            ))}
          </div>
        ) : allRuns.length === 0 ? (
          <Empty className='min-h-40 border border-dashed'>
            <EmptyHeader>
              <EmptyMedia variant='icon'>
                <HistoryIcon />
              </EmptyMedia>
              <EmptyTitle>{t('scheduledTasks.historyEmpty')}</EmptyTitle>
              <EmptyDescription>
                {t('scheduledTasks.historyEmptyDescription')}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <RunsTable runs={allRuns} />
            {older.failed ? (
              <p
                role='alert'
                className='flex flex-wrap items-center gap-2 text-sm text-destructive'
              >
                {t('scheduledTasks.loadMoreFailed')}
                <Button variant='outline' size='sm' onClick={loadOlder}>
                  {t('status.retry')}
                </Button>
              </p>
            ) : null}
            {older.next ? (
              <div className='flex justify-center'>
                <Button
                  variant='outline'
                  size='sm'
                  disabled={older.loading}
                  focusableWhenDisabled
                  onClick={loadOlder}
                >
                  {older.loading ? <Spinner data-icon='inline-start' /> : null}
                  {t('scheduledTasks.loadMore')}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </PageContainer>
  );
}

function RunsTable({
  runs,
}: {
  readonly runs: readonly Occurrence[];
}): ReactElement {
  const { t } = useTranslation();
  const words = useScheduleWords();
  const format = useTicketFormat();
  return (
    <div className='overflow-x-auto rounded-lg border'>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('scheduledTasks.historyColumns.status')}</TableHead>
            <TableHead>{t('scheduledTasks.historyColumns.started')}</TableHead>
            <TableHead>{t('scheduledTasks.historyColumns.finished')}</TableHead>
            <TableHead className='text-right'>
              {t('scheduledTasks.historyColumns.duration')}
            </TableHead>
            <TableHead className='text-right'>
              {t('scheduledTasks.historyColumns.attempts')}
            </TableHead>
            <TableHead>{t('scheduledTasks.historyColumns.result')}</TableHead>
            <TableHead>{t('scheduledTasks.historyColumns.reason')}</TableHead>
          </TableRow>
        </TableHeader>
        {/* Rows on white, as every list's (the data table's). */}
        <TableBody className='bg-card'>
          {runs.map((run) => {
            const result = words.result(run.resultSummary);
            const reason = words.reason(run.reason);
            const seconds = run.finishedAt
              ? Math.max(
                  0,
                  (new Date(run.finishedAt).getTime() -
                    new Date(run.startedAt).getTime()) /
                    1000,
                )
              : null;
            return (
              <TableRow key={run.id}>
                <TableCell>
                  <StatusBadge tone={OCCURRENCE_TONE[run.status]} size='sm'>
                    {t(`scheduledTasks.occurrence.${run.status}`)}
                  </StatusBadge>
                </TableCell>
                <TableCell className='whitespace-nowrap'>
                  <time
                    dateTime={run.startedAt}
                    title={words.fullDateTime(run.startedAt)}
                  >
                    {words.dateTime(run.startedAt)}
                  </time>
                </TableCell>
                <TableCell className='whitespace-nowrap'>
                  {run.finishedAt ? words.dateTime(run.finishedAt) : '—'}
                </TableCell>
                <TableCell className='text-right whitespace-nowrap tabular-nums'>
                  {seconds === null
                    ? '—'
                    : seconds < 60
                      ? t('scheduledTasks.seconds', {
                          count: Math.round(seconds),
                        })
                      : format.duration(seconds / 60)}
                </TableCell>
                <TableCell className='text-right tabular-nums'>
                  {run.executionCount > 1
                    ? words.count(run.executionCount)
                    : ''}
                </TableCell>
                <TableCell className='max-w-96'>
                  {result ? (
                    <span className='line-clamp-2' title={result}>
                      {result}
                    </span>
                  ) : (
                    '—'
                  )}
                </TableCell>
                <TableCell className='text-muted-foreground'>
                  {reason ? (
                    <span>
                      {reason.text}
                      {reason.code ? (
                        <span className='ml-1 font-mono text-xs'>
                          {reason.code}
                        </span>
                      ) : null}
                    </span>
                  ) : (
                    '—'
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
