import { useTranslation } from '@nocobase/i18n/client';
import {
  Bot,
  Check,
  ChevronRight,
  Clock,
  Languages,
  MessagesSquare,
  PenLine,
  ScanSearch,
  Send,
  Tags,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';

import { cn } from 'cn';

import { TicketChannelIcon } from '../support/tickets/channel.js';

// The sign-in page's right side (2026-11-30): one ticket's way through NocoSupport, told on its record card, as
// NocoCRM's sign-in page tells a deal and NocoITAM's a device. A customer asks in a Discord channel; the agent answers
// that it has it, in the customer's language, sets its priority and tags, looks into it and drafts a reply; a
// colleague sends the reply; the customer confirms; the colleague resolves it within its SLA. Then the story starts
// again. Above the card, the three phases mark where the story is. Sample content: every name is in the locale files.

const PHASES = ['received', 'handling', 'resolved'] as const;
type Phase = (typeof PHASES)[number];

// The ticket's statuses, as its bar shows them.
const STATUSES = ['new', 'open', 'waitingCustomer', 'resolved'] as const;

type Who = 'ai' | 'person' | 'customer';

// Who takes part: the customer, the agent, and the colleague who owns the ticket.
const PARTICIPANTS = ['customer', 'agent', 'colleague'] as const;
type Participant = (typeof PARTICIPANTS)[number];

// What NocoSupport does it with, as the panel's capability tags name it.
const CAPABILITIES = [
  { key: 'channels', icon: MessagesSquare },
  { key: 'translation', icon: Languages },
  { key: 'triage', icon: Tags },
  { key: 'investigation', icon: ScanSearch },
  { key: 'draft', icon: PenLine },
  { key: 'sla', icon: Clock },
] as const;
type Capability = (typeof CAPABILITIES)[number]['key'];

interface Step {
  readonly id: string;
  readonly who: Who;
  readonly icon: LucideIcon;
  readonly phase: Phase;
  /** The ticket's status once this step has happened. */
  readonly status: number;
  readonly by: Participant;
  readonly with: Capability;
}

const STEPS: readonly Step[] = [
  {
    id: 'asked',
    who: 'customer',
    icon: MessagesSquare,
    phase: 'received',
    status: 0,
    by: 'customer',
    with: 'channels',
  },
  {
    id: 'acknowledged',
    who: 'ai',
    icon: Languages,
    phase: 'received',
    status: 0,
    by: 'agent',
    with: 'translation',
  },
  {
    id: 'triaged',
    who: 'ai',
    icon: Tags,
    phase: 'handling',
    status: 1,
    by: 'agent',
    with: 'triage',
  },
  {
    id: 'investigated',
    who: 'ai',
    icon: ScanSearch,
    phase: 'handling',
    status: 1,
    by: 'agent',
    with: 'investigation',
  },
  {
    id: 'drafted',
    who: 'ai',
    icon: PenLine,
    phase: 'handling',
    status: 1,
    by: 'agent',
    with: 'draft',
  },
  {
    id: 'replied',
    who: 'person',
    icon: Send,
    phase: 'handling',
    status: 2,
    by: 'colleague',
    with: 'draft',
  },
  {
    id: 'confirmed',
    who: 'customer',
    icon: MessagesSquare,
    phase: 'handling',
    status: 2,
    by: 'customer',
    with: 'channels',
  },
  {
    id: 'resolved',
    who: 'person',
    icon: Check,
    phase: 'resolved',
    status: 3,
    by: 'colleague',
    with: 'sla',
  },
];

// How many of the latest steps the card shows, so it keeps its height.
const SHOWN = 4;
const STEP_MS = 2200;
// The resolved card stays a while before the story starts again.
const HOLD_MS = 5000;

// The agent in the AI colour, as everywhere in the application; the customer in the primary colour.
const WHO_STYLE: Readonly<Record<Who, string>> = {
  ai: 'bg-(--ai)/10 text-(--ai)',
  person: 'bg-muted text-muted-foreground',
  customer: 'bg-primary/10 text-primary',
};

const reducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// The step the story has reached: one more every STEP_MS, held on the last, then back to the first. Under reduced
// motion, the whole story at once.
function useStory(): number {
  const last = STEPS.length - 1;
  const [step, setStep] = useState(() => (reducedMotion() ? last : 0));
  useEffect(() => {
    if (reducedMotion()) return;
    const timer = setTimeout(
      () => setStep((current) => (current >= last ? 0 : current + 1)),
      step >= last ? HOLD_MS : STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [step, last]);
  return step;
}

// Received, handling, resolved: the phases done ticked, the current one filled.
function Journey({ phase }: { readonly phase: Phase }): ReactElement {
  const { t } = useTranslation();
  const at = PHASES.indexOf(phase);
  const done = phase === 'resolved';
  return (
    <ol className='flex items-center gap-2'>
      {PHASES.map((key, index) => (
        <li className='flex items-center gap-2' key={key}>
          {index > 0 ? (
            <ChevronRight className='size-4 text-muted-foreground/60' />
          ) : null}
          <span
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors duration-500',
              index === at
                ? done
                  ? 'bg-(--status-success) text-background'
                  : 'bg-primary text-primary-foreground'
                : index < at
                  ? 'bg-card text-foreground shadow-xs'
                  : 'bg-card text-muted-foreground shadow-xs',
            )}
          >
            {index < at || (index === at && done) ? (
              <Check className='size-3.5' />
            ) : null}
            {t(`loginActivity.phases.${key}`)}
          </span>
        </li>
      ))}
    </ol>
  );
}

// The ticket's way so far, as segments that fill in: its statuses.
function StatusBar({ status }: { readonly status: number }): ReactElement {
  const { t } = useTranslation();
  const done = status === STATUSES.length - 1;
  return (
    <ol
      className='grid gap-1.5'
      style={{ gridTemplateColumns: `repeat(${String(STATUSES.length)}, 1fr)` }}
    >
      {STATUSES.map((key, index) => (
        <li className='grid gap-1.5' key={key}>
          <span
            className={cn(
              'h-1.5 rounded-full transition-colors duration-500',
              index <= status
                ? done
                  ? 'bg-(--status-success)'
                  : 'bg-primary'
                : 'bg-muted',
            )}
          />
          <span
            className={cn(
              'truncate text-xs transition-colors duration-500',
              index === status
                ? 'font-medium text-foreground'
                : 'text-muted-foreground',
            )}
          >
            {t(`loginActivity.statuses.${key}`)}
          </span>
        </li>
      ))}
    </ol>
  );
}

// The ticket the card shows: its number and channel, title and customer; its priority once triaged, and its SLA,
// met once it is resolved.
function TicketHead({
  triaged,
  status,
}: {
  readonly triaged: boolean;
  readonly status: number;
}): ReactElement {
  const { t } = useTranslation();
  const resolved = status === STATUSES.length - 1;
  return (
    <div>
      <div className='flex items-start justify-between gap-4'>
        <div className='min-w-0'>
          <p className='flex items-center gap-1.5 text-xs text-muted-foreground'>
            {t('loginActivity.ticket.number')}
            <span aria-hidden>·</span>
            <TicketChannelIcon source='discord' colored />
            {t('loginActivity.ticket.channel')}
          </p>
          <h3 className='mt-1 truncate text-lg font-semibold'>
            {t('loginActivity.ticket.title')}
          </h3>
          <p className='mt-0.5 truncate text-sm text-muted-foreground'>
            {t('loginActivity.ticket.customer')}
          </p>
        </div>
        <div className='flex shrink-0 flex-col items-end gap-1'>
          {triaged ? (
            <span className='inline-flex h-5 animate-in items-center rounded-full bg-destructive/10 px-2 text-xs font-medium text-destructive duration-500 fade-in zoom-in-75 motion-reduce:animate-none'>
              {t('loginActivity.ticket.priority')}
            </span>
          ) : null}
          <span
            className={cn(
              'inline-flex h-5 items-center gap-1 rounded-full px-2 text-xs font-medium transition-colors duration-500',
              resolved
                ? 'bg-(--status-success-background) text-(--status-success)'
                : 'bg-muted text-muted-foreground',
            )}
          >
            {resolved ? (
              <Check className='size-3' />
            ) : (
              <Clock className='size-3' />
            )}
            {t(
              resolved
                ? 'loginActivity.ticket.slaMet'
                : 'loginActivity.ticket.slaLeft',
            )}
          </span>
        </div>
      </div>
      <div className='mt-5'>
        <StatusBar status={status} />
      </div>
    </div>
  );
}

function StepRow({ step }: { readonly step: Step }): ReactElement {
  const { t } = useTranslation();
  const Icon = step.icon;
  return (
    <li className='flex animate-in items-start gap-2.5 duration-500 fade-in slide-in-from-bottom-2 motion-reduce:animate-none'>
      <span
        className={cn(
          'grid size-6 shrink-0 place-items-center rounded-full',
          WHO_STYLE[step.who],
        )}
      >
        <Icon className='size-3.5' />
      </span>
      <span className='min-w-0 pt-0.5 text-sm leading-5'>
        <span className='font-medium'>
          {t(`loginActivity.participants.${step.by}`)}
        </span>
        <span className='text-muted-foreground'>
          {' '}
          {t(`loginActivity.steps.${step.id}`)}
        </span>
      </span>
    </li>
  );
}

// Everyone taking part, the one doing the current step lit and named, the others faded.
function Participants({
  active,
}: {
  readonly active: Participant;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className='flex items-center gap-3'>
      <div className='flex -space-x-1'>
        {PARTICIPANTS.map((key) => {
          const name = t(`loginActivity.participants.${key}`);
          const on = key === active;
          return (
            <span
              className={cn(
                'relative grid size-7 place-items-center border-2 whitespace-nowrap border-card text-[0.6875rem] font-medium transition-all duration-500',
                key === 'agent'
                  ? 'rounded-lg bg-(--ai)/10 text-(--ai)'
                  : key === 'customer'
                    ? 'rounded-full bg-primary/10 text-primary'
                    : 'rounded-full bg-muted text-muted-foreground',
                on ? 'z-10 scale-110 ring-2 ring-primary' : 'opacity-45',
              )}
              key={key}
            >
              {key === 'agent' ? (
                <Bot className='size-3.5' />
              ) : (
                // The family name of a Chinese name, the initials of another: a 28px circle holds one character.
                (/[㐀-鿿]/u.test(name)
                  ? name.slice(0, 1)
                  : name
                      .split(/\s+/u)
                      .map((part) => part.slice(0, 1))
                      .join('')
                ).slice(0, 2)
              )}
            </span>
          );
        })}
      </div>
      <span
        className='min-w-0 animate-in truncate text-xs font-medium duration-300 fade-in motion-reduce:animate-none'
        key={active}
      >
        {t(`loginActivity.participants.${active}`)}
      </span>
    </div>
  );
}

// What NocoSupport does, the capability the current step uses lit.
function Capabilities({
  active,
}: {
  readonly active: Capability;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <ul className='flex flex-wrap gap-2'>
      {CAPABILITIES.map(({ key, icon: Icon }) => (
        <li
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors duration-500',
            key === active
              ? 'border-primary/30 bg-primary/10 text-primary'
              : 'border-border bg-card text-muted-foreground',
          )}
          key={key}
        >
          <Icon className='size-3.5' />
          {t(`loginActivity.capabilities.${key}`)}
        </li>
      ))}
    </ul>
  );
}

/** The sign-in page's aside: a ticket's way from a customer's question to resolved, looping. */
export function ActivityPanel(): ReactElement {
  const { t } = useTranslation();
  const step = useStory();
  const current = STEPS[step];
  const shown = STEPS.slice(Math.max(0, step + 1 - SHOWN), step + 1);
  return (
    // Laid over the aside rather than in its flow, so the page keeps the form's height whatever the card holds.
    <div className='absolute inset-0 flex flex-col justify-center gap-8 p-12'>
      <header className='max-w-md space-y-2'>
        <h2 className='text-2xl leading-tight font-semibold tracking-tight'>
          {t('loginActivity.heading')}
        </h2>
        <p className='text-sm text-muted-foreground'>
          {t('loginActivity.description')}
        </p>
      </header>
      {/* The story is decoration: the heading above says what it shows. */}
      <div aria-hidden='true' className='grid w-full max-w-md gap-4'>
        <Journey phase={current.phase} />
        <article className='rounded-2xl border border-border bg-card p-6 shadow-sm'>
          {/* A fixed height for the head, so the card never jumps. */}
          <div className='h-28'>
            <TicketHead triaged={step >= 2} status={current.status} />
          </div>
          <div className='mt-4 border-t border-border pt-4'>
            <p className='mb-3 text-xs font-medium text-muted-foreground'>
              {t('loginActivity.timeline')}
            </p>
            <ol className='grid h-40 content-start gap-3 overflow-hidden'>
              {shown.map((item) => (
                <StepRow key={item.id} step={item} />
              ))}
            </ol>
          </div>
          <div className='mt-4 border-t border-border pt-4'>
            <Participants active={current.by} />
          </div>
        </article>
        <Capabilities active={current.with} />
      </div>
    </div>
  );
}
