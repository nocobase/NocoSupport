import { useTranslation } from '@nocobase/i18n/client';
import { Settings2Icon } from 'lucide-react';
import { useId, useMemo, type ReactElement, type ReactNode } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';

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
import { Hint } from '#components/hint';

const WIDTH = 692;
const HEIGHT = 276;
const NODE_WIDTH = 152;
const NODE_HEIGHT = 40;
/** Keeps an arrowhead off the status it points at. */
const TIP = 2;

const NODE_AT: Readonly<Record<TicketStatusKey, Point>> = {
  open: { x: 12, y: 108 },
  waitingCustomer: { x: 228, y: 44 },
  scheduled: { x: 228, y: 172 },
  closed: { x: 524, y: 44 },
  resolved: { x: 524, y: 172 },
};

const GROUP_HEIGHT = 232;
/** Whether a ticket has ended: what every status of a group does is one line from the group, not one from each status. */
const GROUPS = [
  { key: 'unfinished', x: 0, width: 392 },
  { key: 'ended', x: 508, width: 184 },
] as const;
/** The middle of the space between the groups, where the lines crossing it carry their chips. */
const BETWEEN_GROUPS = (GROUPS[0].width + GROUPS[1].x) / 2;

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
  /** One for each line: a line is never left to borrow another's words. */
  readonly chips: readonly Point[];
}

/** A fixed plan: each line keeps to itself, and a chip sits on the line it names. */
function draw(route: FlowRoute): Drawn {
  switch (route.transition) {
    case 'customerReplied': {
      const fromScheduled = top('scheduled') + 6;
      return {
        paths: [
          [
            { x: left('waitingCustomer'), y: middle('waitingCustomer') },
            { x: 120, y: middle('waitingCustomer') },
            { x: 120, y: top('open') - TIP },
          ],
          [
            { x: left('scheduled'), y: fromScheduled },
            { x: 128, y: fromScheduled },
            { x: 128, y: bottom('open') + TIP },
          ],
        ],
        chips: [
          { x: 170, y: middle('waitingCustomer') },
          { x: 172, y: fromScheduled },
        ],
      };
    }
    case 'wake': {
      const leave = bottom('scheduled') - 6;
      return {
        paths: [
          [
            { x: left('scheduled'), y: leave },
            { x: 80, y: leave },
            { x: 80, y: bottom('open') + TIP },
          ],
        ],
        chips: [{ x: 154, y: leave }],
      };
    }
    case 'reopen': {
      const below = GROUP_HEIGHT + 30;
      const leave = GROUPS[1].x + GROUPS[1].width / 2;
      return {
        paths: [
          [
            { x: leave, y: GROUP_HEIGHT },
            { x: leave, y: below },
            { x: 40, y: below },
            { x: 40, y: bottom('open') + TIP },
          ],
        ],
        chips: [{ x: 320, y: below }],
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
        chips: [{ x: BETWEEN_GROUPS, y: middle('closed') }],
      };
    case 'customerResolved':
      return {
        paths: [
          [
            // From the middle of the group's border: at Postponed's height it would read as Postponed's line.
            { x: GROUPS[0].width, y: GROUP_HEIGHT / 2 },
            { x: BETWEEN_GROUPS, y: GROUP_HEIGHT / 2 },
            { x: BETWEEN_GROUPS, y: middle('resolved') },
            { x: left('resolved') - TIP, y: middle('resolved') },
          ],
        ],
        chips: [
          {
            x: BETWEEN_GROUPS,
            y: (GROUP_HEIGHT / 2 + middle('resolved')) / 2,
          },
        ],
      };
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
  /** Opens a parameter group's dialog; without it a line's chip is only words. */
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
            {GROUPS.map(({ key, x, width }) => (
              <rect
                key={key}
                x={x + 0.5}
                y={0.5}
                width={width - 1}
                height={GROUP_HEIGHT - 1}
                rx={8}
                fill='none'
                stroke='var(--border)'
                strokeDasharray='4 4'
              />
            ))}
            {routes.flatMap((route) => {
              const tone = FLOW_TONES[route.transition];
              return draw(route).paths.map((points) => (
                <path
                  key={`${route.transition}-${pathOf(points)}`}
                  d={pathOf(points)}
                  fill='none'
                  stroke={STROKE[tone]}
                  strokeWidth='1.25'
                  markerEnd={`url(#${markerId}-${tone})`}
                />
              ));
            })}
          </svg>
          {GROUPS.map(({ key, x }) => (
            <span
              key={key}
              className='absolute text-xs text-muted-foreground'
              style={{ left: x + 12, top: 12 }}
            >
              {t(`workflows.tickets.flow.groups.${key}`)}
            </span>
          ))}
          {TICKET_STATUSES.map(({ key, state }) => {
            const { x, y } = NODE_AT[key];
            const name = nameOf(key);
            return (
              <Hint
                key={key}
                text={name}
                render={
                  <div
                    className='absolute flex items-center gap-2 rounded-md border bg-card px-2.5 text-sm shadow-xs'
                    style={{
                      left: x,
                      top: y,
                      width: NODE_WIDTH,
                      height: NODE_HEIGHT,
                    }}
                  />
                }
              >
                <SubstatusIcon status={state} substatusKey={key} />
                <span className='line-clamp-2 leading-tight'>{name}</span>
              </Hint>
            );
          })}
          {routes.flatMap((route) =>
            draw(route).chips.map((chip) => (
              <FlowChip
                key={`${route.transition}-${chip.x}-${chip.y}`}
                route={route}
                chip={chip}
                label={words(route)}
                onConfigure={onConfigure}
              />
            )),
          )}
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
  if (!group || !onConfigure)
    return (
      <span aria-hidden='true' className={className} style={style}>
        <StatusBadge tone={FLOW_TONES[route.transition]}>{label}</StatusBadge>
      </span>
    );
  return (
    <Button
      variant='ghost'
      // Brightness rather than opacity: the line runs behind the chip and must not show through. The Button's box,
      // ground, weight and press are taken off, so the chip is all there is to it.
      className={`${className} h-auto cursor-pointer border-0 p-0 font-normal hover:bg-card hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring active:not-aria-[haspopup]:translate-y-0 dark:hover:bg-card dark:hover:brightness-125`}
      style={style}
      aria-label={t('workflows.params.configureLabel', { label })}
      title={t('workflows.params.configureLabel', { label })}
      onClick={() => onConfigure(group)}
    >
      <StatusBadge tone={FLOW_TONES[route.transition]}>
        <Settings2Icon aria-hidden='true' />
        {label}
      </StatusBadge>
    </Button>
  );
}
