import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import type { ReactElement, ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from 'recharts';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '#components/ui/chart';
import { Skeleton } from '#components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '#components/ui/toggle-group';
import { useListData } from '#hooks/use-list-data';

import { CompanyLogo } from '../companies/company-logo.js';
import { LoadError } from '../load-error.js';
import type { CompanyLogo as CompanyLogoFile } from '../types.js';
import { useTicketFormat } from '../tickets/format.js';

/** How a set of tickets did, as `GET /supportReport` answers it: times are median minutes, null with none. */
interface Figures {
  readonly tickets: number;
  readonly firstResponse: number | null;
  readonly resolution: number | null;
  readonly slaMet: number;
  readonly slaBreached: number;
}

const DIMENSIONS = [
  'company',
  'service',
  'tag',
  'source',
  'priority',
  'owner',
] as const;
type Dimension = (typeof DIMENSIONS)[number];

interface Report {
  readonly from: string;
  readonly to: string;
  readonly open: number;
  readonly overall: Figures;
  readonly done: number;
  readonly reopened: number;
  readonly series: readonly {
    readonly start: string;
    readonly created: number;
    readonly done: number;
    readonly reopened: number;
    readonly firstResponse: number | null;
    readonly resolution: number | null;
  }[];
  readonly hours: readonly (readonly number[])[];
  readonly breakdowns: Readonly<
    Record<
      Dimension,
      readonly ({
        key: string;
        label: string;
        /** A company's short name and logo. */
        shortName?: string | null;
        logo?: CompanyLogoFile | null;
      } & Figures)[]
    >
  >;
  readonly breached: readonly {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    readonly dueAt: string | null;
  }[];
}

const RANGES = ['7', '30', '90'] as const;
const GRANULARITIES = ['day', 'week'] as const;

/** One of `values` the address names, else the first. */
const pick = <T extends string>(
  values: readonly T[],
  value: string | null,
  fallback: T,
): T => values.find((one) => one === value) ?? fallback;

/** A time in minutes as it reads: minutes under an hour, hours under two days, else days. */
function useDuration(): (minutes: number | null) => string {
  const { t } = useTranslation();
  return (minutes) => {
    if (minutes === null) return '—';
    if (minutes < 1) return t('insights.reportTab.duration.underMinute');
    if (minutes < 60)
      return t('insights.reportTab.duration.minutes', {
        count: Math.round(minutes),
      });
    if (minutes < 48 * 60)
      return t('insights.reportTab.duration.hours', {
        count: Math.round((minutes / 60) * 10) / 10,
      });
    return t('insights.reportTab.duration.days', {
      count: Math.round((minutes / 60 / 24) * 10) / 10,
    });
  };
}

/** Of the tickets with an SLA, the share that kept to it, as a whole percent; null with none. */
const slaRate = (figures: Figures): number | null => {
  const all = figures.slaMet + figures.slaBreached;
  return all ? Math.round((figures.slaMet / all) * 100) : null;
};

/**
 * The Report tab of Insights: how support has done over the last 7, 30 or 90 days, by day or by week, in the
 * reader's time zone. Metric cards, then the volume and the times as charts, then when in the week tickets come in,
 * how each company, tag, channel, priority and owner did, and the unfinished tickets past their SLA. The range and the
 * granularity are kept in the address.
 */
export function InsightsReport(): ReactElement {
  const { t } = useTranslation();
  const [search, setSearch] = useSearchParams();
  const days = pick(RANGES, search.get('days'), '30');
  const granularity = pick(GRANULARITIES, search.get('granularity'), 'day');
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const request = useListData<{ data: Report }>(
    `supportReport?days=${days}&granularity=${granularity}&timeZone=${encodeURIComponent(timeZone)}`,
  );
  const set = (name: string, value: string) =>
    setSearch(
      (now) => {
        const then = new URLSearchParams(now);
        then.set(name, value);
        return then;
      },
      { replace: true },
    );
  const report = request.data?.data;
  return (
    <div className='flex flex-col gap-4'>
      <div className='flex flex-wrap items-center gap-3'>
        <Choice
          label={t('insights.reportTab.range')}
          value={days}
          values={RANGES}
          name={(one) => t(`insights.reportTab.ranges.${one}`)}
          onChange={(one) => set('days', one)}
        />
        <Choice
          label={t('insights.reportTab.granularity')}
          value={granularity}
          values={GRANULARITIES}
          name={(one) => t(`insights.reportTab.granularities.${one}`)}
          onChange={(one) => set('granularity', one)}
        />
      </div>
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : !report ? (
        <ReportSkeleton />
      ) : (
        <ReportBody report={report} granularity={granularity} />
      )}
    </div>
  );
}

/** A choice of one of a few values, as pressed buttons. */
function Choice<T extends string>({
  label,
  value,
  values,
  name,
  onChange,
}: {
  readonly label: string;
  readonly value: T;
  readonly values: readonly T[];
  readonly name: (value: T) => string;
  readonly onChange: (value: T) => void;
}): ReactElement {
  return (
    <ToggleGroup
      aria-label={label}
      variant='outline'
      size='sm'
      spacing={0}
      value={[value]}
      onValueChange={(next: string[]) => {
        const chosen = values.find((one) => one === next[0]);
        if (chosen) onChange(chosen);
      }}
    >
      {values.map((one) => (
        <ToggleGroupItem key={one} value={one}>
          {name(one)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function ReportSkeleton(): ReactElement {
  return (
    <div role='status' className='flex flex-col gap-4'>
      <div className='grid grid-cols-2 gap-4 md:grid-cols-4'>
        {[0, 1, 2, 3].map((one) => (
          <Skeleton key={one} className='h-24' />
        ))}
      </div>
      <div className='grid gap-4 md:grid-cols-2'>
        <Skeleton className='h-72' />
        <Skeleton className='h-72' />
      </div>
    </div>
  );
}

function ReportBody({
  report,
  granularity,
}: {
  readonly report: Report;
  readonly granularity: (typeof GRANULARITIES)[number];
}): ReactElement {
  const { t } = useTranslation();
  const duration = useDuration();
  const format = useTicketFormat();
  const rate = slaRate(report.overall);
  // A bucket is named by its first day, as the reader writes a date.
  const series = report.series.map((bucket) => ({
    ...bucket,
    label: format.date(`${bucket.start}T00:00:00`),
    firstResponseHours:
      bucket.firstResponse === null
        ? null
        : Math.round((bucket.firstResponse / 60) * 10) / 10,
    resolutionHours:
      bucket.resolution === null
        ? null
        : Math.round((bucket.resolution / 60) * 10) / 10,
  }));
  const volume = {
    created: {
      label: t('insights.reportTab.created'),
      color: 'var(--chart-1)',
    },
    done: {
      label: t('insights.reportTab.doneSeries'),
      color: 'var(--chart-2)',
    },
    reopened: {
      label: t('insights.reportTab.reopenedSeries'),
      color: 'var(--chart-3)',
    },
  } satisfies ChartConfig;
  const times = {
    firstResponseHours: {
      label: t('insights.reportTab.firstResponse'),
      color: 'var(--chart-1)',
    },
    resolutionHours: {
      label: t('insights.reportTab.resolution'),
      color: 'var(--chart-2)',
    },
  } satisfies ChartConfig;
  const came = report.overall.tickets;
  return (
    <div className='flex flex-col gap-4'>
      <div className='grid grid-cols-2 gap-4 md:grid-cols-4'>
        <Metric
          title={t('insights.reportTab.open')}
          value={String(report.open)}
          note={t('insights.reportTab.openNote')}
        />
        <Metric
          title={t('insights.reportTab.firstResponse')}
          value={duration(report.overall.firstResponse)}
          note={t('insights.reportTab.ofTickets', { count: came })}
        />
        <Metric
          title={t('insights.reportTab.resolution')}
          value={duration(report.overall.resolution)}
          note={t('insights.reportTab.doneNote', {
            count: report.done,
            reopened: report.reopened,
          })}
        />
        <Metric
          title={t('insights.reportTab.sla')}
          value={rate === null ? '—' : `${rate}%`}
          note={t('insights.reportTab.slaNote', {
            breached: report.overall.slaBreached,
          })}
        />
      </div>
      <div className='grid gap-4 lg:grid-cols-2'>
        <ChartCard
          title={t('insights.reportTab.volume')}
          description={t(`insights.reportTab.volumeNote.${granularity}`)}
        >
          <ChartContainer config={volume} className='aspect-auto h-64 w-full'>
            <BarChart data={series}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey='label'
                tickLine={false}
                axisLine={false}
                minTickGap={16}
              />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                width={32}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey='created' fill='var(--color-created)' radius={3} />
              <Bar dataKey='done' fill='var(--color-done)' radius={3} />
              <Bar dataKey='reopened' fill='var(--color-reopened)' radius={3} />
            </BarChart>
          </ChartContainer>
        </ChartCard>
        <ChartCard
          title={t('insights.reportTab.times')}
          description={t('insights.reportTab.timesNote')}
        >
          {series.some(
            (one) =>
              one.firstResponseHours !== null || one.resolutionHours !== null,
          ) ? (
            <ChartContainer config={times} className='aspect-auto h-64 w-full'>
              <LineChart data={series}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey='label'
                  tickLine={false}
                  axisLine={false}
                  minTickGap={16}
                />
                <YAxis tickLine={false} axisLine={false} width={32} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Line
                  dataKey='firstResponseHours'
                  stroke='var(--color-firstResponseHours)'
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
                <Line
                  dataKey='resolutionHours'
                  stroke='var(--color-resolutionHours)'
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              </LineChart>
            </ChartContainer>
          ) : (
            <NoData />
          )}
        </ChartCard>
      </div>
      <ChartCard
        title={t('insights.reportTab.hours')}
        description={t('insights.reportTab.hoursNote')}
      >
        <Heatmap hours={report.hours} />
      </ChartCard>
      <Breakdowns breakdowns={report.breakdowns} />
      <ChartCard
        title={t('insights.reportTab.breached')}
        description={t('insights.reportTab.breachedNote')}
      >
        {report.breached.length ? (
          <ul className='flex flex-col divide-y'>
            {report.breached.map((ticket) => (
              <li
                key={ticket.id}
                className='flex items-baseline gap-3 py-2 text-sm'
              >
                <Link
                  to={`/tickets/everything/${ticket.id}`}
                  className='min-w-0 flex-1 truncate hover:text-primary'
                >
                  <span className='text-muted-foreground tabular-nums'>
                    #{ticket.number}
                  </span>{' '}
                  {ticket.title}
                </Link>
                {/* No due time: the SLA's next deadline may lie ahead of the one it already missed. */}
              </li>
            ))}
          </ul>
        ) : (
          <p className='text-sm text-muted-foreground'>
            {t('insights.reportTab.noneBreached')}
          </p>
        )}
      </ChartCard>
    </div>
  );
}

function Metric({
  title,
  value,
  note,
}: {
  readonly title: string;
  readonly value: string;
  readonly note: string;
}): ReactElement {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardTitle className='text-2xl tabular-nums sm:text-3xl'>
          {value}
        </CardTitle>
        <p className='text-xs text-muted-foreground'>{note}</p>
      </CardHeader>
    </Card>
  );
}

function ChartCard({
  title,
  description,
  children,
}: {
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function NoData(): ReactElement {
  const { t } = useTranslation();
  return (
    <p className='flex h-64 items-center justify-center text-sm text-muted-foreground'>
      {t('insights.reportTab.noData')}
    </p>
  );
}

/**
 * When in the week tickets come in: a row a weekday, a cell an hour, darker the more came then. Drawn in the first
 * chart color at a strength by count, so it follows the theme.
 */
function Heatmap({
  hours,
}: {
  readonly hours: readonly (readonly number[])[];
}): ReactElement {
  const { t } = useTranslation();
  const most = Math.max(0, ...hours.flat());
  if (!most) return <NoData />;
  return (
    <div className='overflow-x-auto'>
      <table className='w-full border-separate border-spacing-0.5 text-xs'>
        <thead>
          <tr>
            <th />
            {Array.from({ length: 24 }, (_, hour) => (
              <th
                key={hour}
                scope='col'
                className='font-normal text-muted-foreground tabular-nums'
              >
                {hour % 3 === 0 ? hour : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {hours.map((counts, weekday) => (
            <tr key={weekday}>
              <th
                scope='row'
                className='pr-2 text-left font-normal whitespace-nowrap text-muted-foreground'
              >
                {t(`insights.reportTab.weekdays.${weekday}`)}
              </th>
              {counts.map((count, hour) => (
                <td
                  key={hour}
                  title={t('insights.reportTab.hourCell', {
                    weekday: t(`insights.reportTab.weekdays.${weekday}`),
                    hour,
                    count,
                  })}
                  className='h-5 min-w-4 rounded-sm bg-muted'
                  style={
                    count
                      ? {
                          backgroundColor: `color-mix(in oklch, var(--chart-1) ${Math.round(
                            20 + (count / most) * 80,
                          )}%, transparent)`,
                        }
                      : undefined
                  }
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** How each company, tag, channel, priority or owner did, the one chosen by pressed buttons, kept in the address. */
function Breakdowns({
  breakdowns,
}: {
  readonly breakdowns: Report['breakdowns'];
}): ReactElement {
  const { t } = useTranslation();
  const duration = useDuration();
  const [search, setSearch] = useSearchParams();
  const dimension = pick(DIMENSIONS, search.get('by'), 'company');
  const rows = breakdowns[dimension];
  // A value with no name of its own: none set, or a channel and a priority, which the page names in its language.
  const nameOf = (row: (typeof rows)[number]): string =>
    !row.key
      ? t(`insights.reportTab.none.${dimension}`)
      : dimension === 'source'
        ? t(`tickets.source.${row.key}`, { defaultValue: row.key })
        : dimension === 'priority'
          ? t(`services.priority.${row.key}`, { defaultValue: row.key })
          : row.label || t('insights.reportTab.gone');
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('insights.reportTab.breakdown')}</CardTitle>
        <CardDescription>
          {t('insights.reportTab.breakdownNote')}
        </CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col gap-3'>
        <Choice
          label={t('insights.reportTab.breakdownBy')}
          value={dimension}
          values={DIMENSIONS}
          name={(one) => t(`insights.reportTab.dimensions.${one}`)}
          onChange={(one) =>
            setSearch(
              (now) => {
                const then = new URLSearchParams(now);
                then.set('by', one);
                return then;
              },
              { replace: true },
            )
          }
        />
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  {t(`insights.reportTab.dimensions.${dimension}`)}
                </TableHead>
                <TableHead className='text-right'>
                  {t('insights.reportTab.tickets')}
                </TableHead>
                <TableHead className='text-right'>
                  {t('insights.reportTab.firstResponse')}
                </TableHead>
                <TableHead className='text-right'>
                  {t('insights.reportTab.resolution')}
                </TableHead>
                <TableHead className='text-right'>
                  {t('insights.reportTab.sla')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const rate = slaRate(row);
                return (
                  <TableRow key={row.key}>
                    <TableCell
                      className={cn(!row.key && 'text-muted-foreground')}
                    >
                      {dimension === 'company' && row.key && row.label ? (
                        // A company by its mark and its short name; the full name on hover.
                        <span
                          className='flex min-w-0 items-center gap-2'
                          title={row.label}
                        >
                          <CompanyLogo
                            company={{ id: row.key, logo: row.logo ?? null }}
                            size='sm'
                          />
                          <span className='truncate'>
                            {row.shortName || row.label}
                          </span>
                        </span>
                      ) : (
                        nameOf(row)
                      )}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {row.tickets}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {duration(row.firstResponse)}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {duration(row.resolution)}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {rate === null ? '—' : `${rate}%`}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <p className='text-sm text-muted-foreground'>
            {t('insights.reportTab.noData')}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
