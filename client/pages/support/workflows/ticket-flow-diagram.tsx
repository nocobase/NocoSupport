import { useTranslation } from '@nocobase/i18n/client';
import { useId, useMemo, type ReactElement, type ReactNode } from 'react';

import { StatusBadge } from '#components/status-badge';

import { useTicketFormat } from '../tickets/format.js';
import { SubstatusIcon } from '../tickets/substatus-icon.js';
import {
  TICKET_STATUSES,
  type TicketStatusKey,
} from '../tickets/ticket-statuses.js';
import {
  FLOW_PARAMETER_GROUPS,
  FLOW_TONES,
  ticketFlowRoutes,
  type FlowRoute,
} from './ticket-flow.js';

const WIDTH = 692;
const HEIGHT = 236;
const NODE_WIDTH = 152;
const NODE_HEIGHT = 40;
/** Keeps an arrowhead off the status it points at. */
const TIP = 2;

const NODE_AT: Readonly<Record<TicketStatusKey, Point>> = {
  pending: { x: 12, y: 95 },
  waitingCustomer: { x: 260, y: 40 },
  scheduled: { x: 260, y: 150 },
  closed: { x: 508, y: 40 },
  resolved: { x: 508, y: 150 },
};

const middle = (key: TicketStatusKey): number =>
  NODE_AT[key].y + NODE_HEIGHT / 2;
const left = (key: TicketStatusKey): number => NODE_AT[key].x;
const right = (key: TicketStatusKey): number => NODE_AT[key].x + NODE_WIDTH;
const top = (key: TicketStatusKey): number => NODE_AT[key].y;
const bottom = (key: TicketStatusKey): number => NODE_AT[key].y + NODE_HEIGHT;

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Drawn {
  readonly paths: readonly (readonly Point[])[];
  readonly chip: Point;
}

/** A fixed plan: three lines come back to Pending, on its right side, and the rest run around the statuses. */
function draw(route: FlowRoute): Drawn {
  const into = right('pending') + TIP;
  switch (route.transition) {
    case 'customerReplied': {
      const fromWaiting = middle('pending') - 12;
      const fromScheduled = middle('pending');
      return {
        paths: [
          [
            { x: left('waitingCustomer'), y: middle('waitingCustomer') },
            { x: 222, y: middle('waitingCustomer') },
            { x: 222, y: fromWaiting },
            { x: into, y: fromWaiting },
          ],
          [
            { x: left('scheduled'), y: middle('scheduled') - 6 },
            { x: 238, y: middle('scheduled') - 6 },
            { x: 238, y: fromScheduled },
            { x: into, y: fromScheduled },
          ],
        ],
        chip: { x: 214, y: middle('waitingCustomer') },
      };
    }
    case 'wake': {
      const arrive = middle('pending') + 12;
      const leave = middle('scheduled') + 6;
      return {
        paths: [
          [
            { x: left('scheduled'), y: leave },
            { x: 206, y: leave },
            { x: 206, y: arrive },
            { x: into, y: arrive },
          ],
        ],
        chip: { x: 206, y: leave },
      };
    }
    case 'reopen': {
      const channel = 684;
      const arch = 12;
      const arrive = right('pending') - 24;
      return {
        paths: route.from.map((key) => [
          { x: right(key), y: middle(key) },
          { x: channel, y: middle(key) },
          { x: channel, y: arch },
          { x: arrive, y: arch },
          { x: arrive, y: top('pending') - TIP },
        ]),
        chip: { x: left('waitingCustomer') + NODE_WIDTH / 2, y: arch },
      };
    }
    case 'autoClose':
      return {
        paths: [
          [
            { x: right('waitingCustomer'), y: middle('waitingCustomer') },
            { x: left('closed') - TIP, y: middle('closed') },
          ],
        ],
        chip: { x: 460, y: middle('closed') },
      };
    case 'customerResolved': {
      const lane = 440;
      const bus = bottom('resolved') + 28;
      const arrive = right('resolved') - 24;
      return {
        paths: [
          [
            { x: right('scheduled'), y: middle('resolved') },
            { x: left('resolved') - TIP, y: middle('resolved') },
          ],
          [
            { x: right('waitingCustomer'), y: middle('waitingCustomer') + 12 },
            { x: lane, y: middle('waitingCustomer') + 12 },
            { x: lane, y: middle('resolved') },
          ],
          [
            { x: left('pending') + NODE_WIDTH / 2, y: bottom('pending') },
            { x: left('pending') + NODE_WIDTH / 2, y: bus },
            { x: arrive, y: bus },
            { x: arrive, y: bottom('resolved') + TIP },
          ],
        ],
        chip: { x: lane, y: (bottom('waitingCustomer') + top('resolved')) / 2 },
      };
    }
  }
}

function pathOf(points: readonly Point[]): string {
  return points
    .map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`)
    .join(' ');
}

/** The line that only joins another carries no arrowhead of its own. */
const JOINS: Readonly<Partial<Record<FlowRoute['transition'], number>>> = {
  customerResolved: 1,
};

const STROKE = {
  info: 'var(--primary)',
  warning: 'var(--status-warning)',
} as const;

/**
 * The ticket workflow by status: the five statuses, and a line for every change no person makes. `LifecycleDiagram`
 * draws lifecycle states, which here are fewer than the statuses people read, and the changes they need to see are
 * between statuses (`.agents/rules/components.md`, "The ticket flow diagram").
 */
export function TicketFlowDiagram({
  parameters,
  ariaLabel,
  links,
  onConfigure,
}: {
  readonly parameters: Readonly<Record<string, unknown>>;
  readonly ariaLabel: string;
  /** Under the diagram: where its parameters and rules are edited. */
  readonly links: ReactNode;
  /** Opens a parameter group's card beside the diagram; without it a line's chip is only words. */
  readonly onConfigure?: (group: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const markerId = useId();
  const routes = useMemo(() => ticketFlowRoutes(parameters), [parameters]);
  const nameOf = (key: TicketStatusKey): string =>
    format.substatusName({ key, name: null });
  const words = (route: FlowRoute): string => {
    const key = `workflows.tickets.flow.${route.transition}`;
    if (route.transition === 'autoClose')
      return t(key, { count: Number(parameters.closeAfterDays) });
    if (route.transition === 'reopen')
      return t(key, { count: Number(parameters.reopenWithinDays) });
    return t(key);
  };
  return (
    <div className='flex flex-col gap-3'>
      <div className='overflow-x-auto'>
        <div
          role='group'
          aria-label={ariaLabel}
          className='relative mx-auto'
          style={{ width: WIDTH, height: HEIGHT }}
        >
          <svg
            aria-hidden='true'
            className='pointer-events-none absolute inset-0'
            width={WIDTH}
            height={HEIGHT}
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
            {routes.flatMap((route) => {
              const tone = FLOW_TONES[route.transition];
              return draw(route).paths.map((points, index) => (
                <path
                  key={`${route.transition}-${pathOf(points)}`}
                  d={pathOf(points)}
                  fill='none'
                  stroke={STROKE[tone]}
                  strokeWidth='1.25'
                  markerEnd={
                    JOINS[route.transition] === index
                      ? undefined
                      : `url(#${markerId}-${tone})`
                  }
                />
              ));
            })}
          </svg>
          {TICKET_STATUSES.map(({ key, state }) => {
            const { x, y } = NODE_AT[key];
            const name = nameOf(key);
            return (
              <div
                key={key}
                title={name}
                className='absolute flex items-center gap-2 rounded-md border bg-card px-2.5 text-sm shadow-xs'
                style={{
                  left: x,
                  top: y,
                  width: NODE_WIDTH,
                  height: NODE_HEIGHT,
                }}
              >
                <SubstatusIcon status={state} substatusKey={key} />
                <span className='line-clamp-2 leading-tight'>{name}</span>
              </div>
            );
          })}
          {routes.map((route) => (
            <FlowChip
              key={route.transition}
              route={route}
              chip={draw(route).chip}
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
              from: route.from
                .map(nameOf)
                .join(t('workflows.tickets.flow.listSeparator')),
              to: nameOf(route.to),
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
      <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>{links}</div>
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
  readonly chip: Point;
  readonly label: string;
  readonly onConfigure?: (group: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const group = FLOW_PARAMETER_GROUPS[route.transition];
  const style = {
    left: chip.x,
    top: chip.y,
    transform: 'translate(-50%, -50%)',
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
