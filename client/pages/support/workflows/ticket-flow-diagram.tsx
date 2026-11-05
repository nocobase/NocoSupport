import { useTranslation } from '@nocobase/i18n/client';
import { useId, useMemo, type ReactElement, type ReactNode } from 'react';

import { StatusBadge } from '#components/status-badge';

import { useTicketFormat } from '../tickets/format.js';
import { SubstatusIcon } from '../tickets/substatus-icon.js';
import type { TicketState } from '../tickets/types.js';
import {
  FLOW_PARAMETER_GROUPS,
  FLOW_TONES,
  ticketFlowColumns,
  ticketFlowRoutes,
  type FlowColumns,
  type FlowRoute,
  type FlowStatus,
} from './ticket-flow.js';

const GROUPS: readonly TicketState[] = ['pending', 'paused', 'done'];

const COLUMN_X: Readonly<Record<TicketState, number>> = {
  pending: 0,
  paused: 248,
  done: 496,
};
const COLUMN_WIDTH = 176;
const NODE_INSET = 12;
const NODE_WIDTH = COLUMN_WIDTH - NODE_INSET * 2;
const NODE_HEIGHT = 40;
const ROW_PITCH = 72;
const FRAME_TOP = 34;
const HEADER = 36;
const FOOTER = 52;
/** Above the frames, the line from the done group back to the pending group. */
const ARCH_Y = 12;
/** Right of the frames, where that line goes up. */
const CHANNEL_X = 684;
/** Below the frames, the line from the two open groups to the done group. */
const BUS_GAP = 26;
const WIDTH = 692;
/** Keeps an arrowhead off the status it points at. */
const TIP = 2;
/** Where the lines back to the pending group come down between the frames. */
const REOPEN_LANE_X = 190;
/** Three lines arrive at one status: the customer's reply in the middle, and these above and below it. */
const ARRIVAL_OFFSET = 14;

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Drawn {
  readonly route: FlowRoute;
  readonly paths: readonly (readonly Point[])[];
  /** Which ones end in an arrowhead; the others join a line that does. */
  readonly open?: ReadonlySet<number>;
  readonly chip: Point & { readonly beside?: boolean };
}

interface Placement {
  readonly frameBottom: number;
  readonly busY: number;
  readonly height: number;
  readonly nodeAt: (status: FlowStatus) => Point;
}

function place(columns: FlowColumns): Placement {
  const rows = Math.max(1, ...GROUPS.map((group) => columns[group].length));
  const frameBottom =
    FRAME_TOP +
    HEADER +
    rows * NODE_HEIGHT +
    (rows - 1) * (ROW_PITCH - NODE_HEIGHT) +
    FOOTER;
  const rowY = (row: number) => FRAME_TOP + HEADER + row * ROW_PITCH;
  return {
    frameBottom,
    busY: frameBottom + BUS_GAP,
    height: frameBottom + BUS_GAP + 14,
    nodeAt: (status) => {
      const column = columns[status.status];
      const index = column.indexOf(status);
      // At the bottom, the done group's default for the line from below to reach it first, and the scheduled status
      // for its line to leave past the others.
      const atBottom =
        status.status === 'done'
          ? index === column.length - 1
          : status.key === 'scheduled';
      const row = atBottom ? rows - 1 : index;
      return { x: COLUMN_X[status.status] + NODE_INSET, y: rowY(row) };
    },
  };
}

function draw(route: FlowRoute, layout: Placement): Drawn {
  const to = layout.nodeAt(route.to);
  const toMiddle = to.y + NODE_HEIGHT / 2;
  const from = route.fromStatuses[0]
    ? layout.nodeAt(route.fromStatuses[0])
    : to;
  const fromMiddle = from.y + NODE_HEIGHT / 2;
  switch (route.transition) {
    case 'customerReplied': {
      return {
        route,
        paths: [
          [
            { x: COLUMN_X.paused, y: toMiddle },
            { x: to.x + NODE_WIDTH + TIP, y: toMiddle },
          ],
        ],
        // Right of the middle, to leave the arrowhead showing beside a long label.
        chip: { x: 224, y: toMiddle },
      };
    }
    case 'wake': {
      const y = toMiddle + ARRIVAL_OFFSET;
      const lane = COLUMN_X.paused - 20;
      return {
        route,
        paths: [
          [
            { x: from.x, y: fromMiddle },
            { x: lane, y: fromMiddle },
            { x: lane, y },
            { x: to.x + NODE_WIDTH + TIP, y },
          ],
        ],
        chip: { x: lane, y: (fromMiddle + y) / 2 },
      };
    }
    case 'autoClose': {
      const middle = (COLUMN_X.paused + COLUMN_WIDTH + COLUMN_X.done) / 2;
      return {
        route,
        paths: [
          [
            { x: from.x + NODE_WIDTH, y: fromMiddle },
            { x: middle, y: fromMiddle },
            { x: middle, y: toMiddle },
            { x: to.x - TIP, y: toMiddle },
          ],
        ],
        chip: { x: middle, y: (fromMiddle + toMiddle) / 2 },
      };
    }
    case 'taskReturned': {
      const center = from.x + NODE_WIDTH / 2;
      const up = from.y > to.y;
      const start = up ? from.y : from.y + NODE_HEIGHT;
      const end = up ? to.y + NODE_HEIGHT + TIP : to.y - TIP;
      // Next to each other, straight; with a status between them, down the frame's edge past it.
      const adjacent = Math.abs(from.y - to.y) <= ROW_PITCH;
      return {
        route,
        paths: [
          adjacent
            ? [
                { x: center, y: start },
                { x: center, y: end },
              ]
            : [
                { x: from.x, y: fromMiddle },
                { x: from.x - 6, y: fromMiddle },
                { x: from.x - 6, y: toMiddle },
                { x: to.x - TIP, y: toMiddle },
              ],
        ],
        chip: adjacent
          ? { x: center + 8, y: (start + end) / 2, beside: true }
          : { x: center, y: (from.y + to.y + NODE_HEIGHT) / 2 },
      };
    }
    case 'reopen': {
      const y = toMiddle - ARRIVAL_OFFSET;
      return {
        route,
        paths: route.fromStatuses.map((status) => {
          const source = layout.nodeAt(status);
          return [
            { x: source.x + NODE_WIDTH, y: source.y + NODE_HEIGHT / 2 },
            { x: CHANNEL_X, y: source.y + NODE_HEIGHT / 2 },
            { x: CHANNEL_X, y: ARCH_Y },
            { x: REOPEN_LANE_X, y: ARCH_Y },
            { x: REOPEN_LANE_X, y },
            { x: to.x + NODE_WIDTH + TIP, y },
          ];
        }),
        chip: { x: COLUMN_X.paused + COLUMN_WIDTH / 2, y: ARCH_Y },
      };
    }
    case 'customerResolved': {
      const arrive = to.x + NODE_WIDTH - 24;
      const starts = route.fromGroups.map(
        (group) => COLUMN_X[group] + COLUMN_WIDTH / 2,
      );
      return {
        route,
        // The first group's line goes all the way; the others join it, so only one arrow arrives.
        paths: starts.map((x, index) =>
          index === 0
            ? [
                { x, y: layout.frameBottom },
                { x, y: layout.busY },
                { x: arrive, y: layout.busY },
                { x: arrive, y: to.y + NODE_HEIGHT + TIP },
              ]
            : [
                { x, y: layout.frameBottom },
                { x, y: layout.busY },
              ],
        ),
        open: new Set(starts.map((_, index) => index).slice(1)),
        chip: { x: (COLUMN_X.done + arrive) / 2 - 24, y: layout.busY },
      };
    }
  }
}

function pathOf(points: readonly Point[]): string {
  return points
    .map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`)
    .join(' ');
}

const STROKE = {
  info: 'var(--primary)',
  warning: 'var(--status-warning)',
} as const;

/**
 * The ticket workflow by status: the groups as frames, their statuses inside, and a line for every change no person
 * makes. `LifecycleDiagram` draws lifecycle states, which here are the groups; the changes people need to see are
 * between statuses (`.agents/rules/components.md`, "The ticket flow diagram").
 */
export function TicketFlowDiagram({
  statuses,
  parameters,
  ariaLabel,
  groupFooter,
  onConfigure,
  groupLabel,
}: {
  readonly statuses: readonly FlowStatus[];
  readonly parameters: Readonly<Record<string, unknown>>;
  readonly ariaLabel: string;
  readonly groupLabel: (group: TicketState) => string;
  /** The links at the foot of a group's frame. */
  readonly groupFooter: (group: TicketState) => ReactNode;
  /** Opens a parameter group's card beside the diagram; without it a line's chip is only words. */
  readonly onConfigure?: (group: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const markerId = useId();
  const columns = useMemo(() => ticketFlowColumns(statuses), [statuses]);
  const routes = useMemo(
    () => ticketFlowRoutes(statuses, parameters),
    [statuses, parameters],
  );
  const layout = place(columns);
  const drawn = routes.map((route) => draw(route, layout));
  const words = (route: FlowRoute): string => {
    const key = `workflows.tickets.flow.${route.transition}`;
    if (route.transition === 'autoClose')
      return t(key, { count: Number(parameters.closeAfterDays) });
    if (route.transition === 'reopen')
      return t(key, { count: Number(parameters.reopenWithinDays) });
    return t(key);
  };
  const sources = (route: FlowRoute): string =>
    [
      ...route.fromGroups.map(groupLabel),
      ...route.fromStatuses.map((status) => format.substatusName(status)),
    ].join(t('workflows.tickets.flow.listSeparator'));
  return (
    <div className='flex flex-col gap-3'>
      <div className='overflow-x-auto'>
        <div
          role='group'
          aria-label={ariaLabel}
          className='relative mx-auto'
          style={{ width: WIDTH, height: layout.height }}
        >
          {GROUPS.map((group) => (
            <div
              key={group}
              className='absolute flex flex-col rounded-lg border bg-muted/30'
              style={{
                left: COLUMN_X[group],
                top: FRAME_TOP,
                width: COLUMN_WIDTH,
                height: layout.frameBottom - FRAME_TOP,
              }}
            >
              <h3
                className='flex items-center px-3 text-sm font-medium'
                style={{ height: HEADER }}
              >
                {groupLabel(group)}
              </h3>
              <div
                className='mt-auto flex flex-wrap content-center items-center gap-x-3 gap-y-0.5 px-3'
                style={{ height: FOOTER }}
              >
                {groupFooter(group)}
              </div>
            </div>
          ))}
          <svg
            aria-hidden='true'
            className='pointer-events-none absolute inset-0'
            width={WIDTH}
            height={layout.height}
          >
            <defs>
              {(['info', 'warning'] as const).map((tone) => (
                <marker
                  key={tone}
                  id={`${markerId}-${tone}`}
                  viewBox='0 0 10 10'
                  refX='8'
                  refY='5'
                  markerWidth='7'
                  markerHeight='7'
                  orient='auto-start-reverse'
                >
                  <path
                    d='M2 1L8 5L2 9'
                    fill='none'
                    stroke={STROKE[tone]}
                    strokeWidth='1.5'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                </marker>
              ))}
            </defs>
            {drawn.flatMap(({ route, paths, open }) => {
              const tone = FLOW_TONES[route.transition];
              return paths.map((points, index) => (
                <path
                  key={`${route.transition}-${pathOf(points)}`}
                  d={pathOf(points)}
                  fill='none'
                  stroke={STROKE[tone]}
                  strokeWidth='1.25'
                  markerEnd={
                    open?.has(index) ? undefined : `url(#${markerId}-${tone})`
                  }
                />
              ));
            })}
          </svg>
          {GROUPS.flatMap((group) => columns[group]).map((status) => {
            const { x, y } = layout.nodeAt(status);
            const name = format.substatusName(status);
            return (
              <div
                key={`${status.status}:${status.key}`}
                title={name}
                className='absolute flex items-center gap-2 rounded-md border bg-card px-2.5 text-sm shadow-xs'
                style={{
                  left: x,
                  top: y,
                  width: NODE_WIDTH,
                  height: NODE_HEIGHT,
                }}
              >
                <SubstatusIcon
                  status={status.status}
                  substatusKey={status.key}
                />
                <span className='line-clamp-2 leading-tight'>{name}</span>
              </div>
            );
          })}
          {drawn.map(({ route, chip }) => (
            <FlowChip
              key={route.transition}
              route={route}
              chip={chip}
              label={words(route)}
              onConfigure={onConfigure}
            />
          ))}
        </div>
      </div>
      {/* The lines are drawn for the eye; this says what each one joins. */}
      <ul
        className='sr-only'
        aria-label={t('workflows.tickets.flow.routesLabel')}
      >
        {routes.map((route) => (
          <li key={route.transition}>
            {t('workflows.tickets.flow.route', {
              from: sources(route),
              to: format.substatusName(route.to),
              label: words(route),
            })}
          </li>
        ))}
      </ul>
      <div className='flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground'>
        <StatusBadge tone='info'>
          {t('workflows.tickets.flow.legend.customer')}
        </StatusBadge>
        <StatusBadge tone='warning'>
          {t('workflows.tickets.flow.legend.automatic')}
        </StatusBadge>
        <span>{t('workflows.tickets.flow.legend.manual')}</span>
      </div>
    </div>
  );
}

function FlowChip({
  route,
  chip,
  label,
  onConfigure,
}: {
  readonly route: FlowRoute;
  readonly chip: Drawn['chip'];
  readonly label: string;
  readonly onConfigure?: (group: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const group = FLOW_PARAMETER_GROUPS[route.transition];
  const style = {
    left: chip.x,
    top: chip.y,
    transform: chip.beside ? 'translateY(-50%)' : 'translate(-50%, -50%)',
  };
  // On the card's own colour, as a chip's tint would otherwise show the line through it.
  const className = 'absolute whitespace-nowrap rounded-md bg-card';
  const badge = (
    <StatusBadge tone={FLOW_TONES[route.transition]}>{label}</StatusBadge>
  );
  if (!group || !onConfigure)
    return (
      <span aria-hidden='true' className={className} style={style}>
        {badge}
      </span>
    );
  return (
    <button
      type='button'
      className={`${className} cursor-pointer outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring`}
      style={style}
      aria-label={t('workflows.params.configureLabel', { label })}
      title={t('workflows.params.configureLabel', { label })}
      onClick={() => onConfigure(group)}
    >
      {badge}
    </button>
  );
}
