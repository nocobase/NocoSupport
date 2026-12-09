import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, SVGProps } from 'react';
import {
  ArchiveIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotDashedIcon,
  CircleSlashIcon,
  CircleXIcon,
  ClockIcon,
  type LucideIcon,
  MessageCircleQuestionIcon,
  StarIcon,
  TagIcon,
} from 'lucide-react';

import { StatusBadge } from '#components/status-badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { cn } from 'cn';

import type { CustomerStatus } from '../portal/types.js';
import type { ApprovalState } from './approvals/types.js';
import type { TaskState } from './tasks/types.js';
import type { ContactPortalSummary } from './types.js';
import { useTicketFormat } from './tickets/format.js';
import {
  isPresetTagColor,
  type PresetTagColor,
  type SlaStatus,
  type SubstatusRef,
  type TagColor,
  type TagRef,
  type TicketState,
} from './tickets/types.js';
import type { CompanyStatus, Priority, ServiceTermStatus } from './values.js';

// Enumerated values as text in a Badge, the tone only an aid (guideline T1.4). Every value of each family needs its
// key in both locale files.

const COMPANY_STATUS_TONE = {
  active: 'success',
  inactive: 'neutral',
} as const satisfies Record<CompanyStatus, string>;

export function CompanyStatusBadge({
  status,
}: {
  readonly status: CompanyStatus;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <StatusBadge tone={COMPANY_STATUS_TONE[status]}>
      {t(`companies.status.${status}`)}
    </StatusBadge>
  );
}

const TERM_TONE = {
  notStarted: 'info',
  active: 'success',
  expiring: 'warning',
  expired: 'neutral',
} as const satisfies Record<ServiceTermStatus, string>;

export function ServiceTermBadge({
  status,
}: {
  readonly status: ServiceTermStatus;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <StatusBadge tone={TERM_TONE[status]}>
      {t(`companyServices.status.${status}`)}
    </StatusBadge>
  );
}

/** A contact's flags in a list: "Primary contact" and "Left". */
/**
 * "Can sign in" for a contact whose customer portal access is on, with the latest sign-in in its tooltip; nothing to
 * see for one whose access is off, so the lists show who can reach the portal (and a departed contact still able to).
 */
export function ContactPortalBadge({
  portal,
  size,
}: {
  readonly portal: ContactPortalSummary;
  /** `sm` beside a name, as in the company's address book. */
  readonly size?: 'sm';
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  // Without access the cell stays empty, so the few who can sign in stand out; a screen reader still hears why.
  if (!portal.enabled)
    return <span className='sr-only'>{t('contacts.portalBadge.off')}</span>;
  const signedIn = portal.lastSignInAt
    ? t('contacts.portalBadge.lastSignIn', {
        time: new Intl.DateTimeFormat(locale, {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(portal.lastSignInAt)),
      })
    : t('contacts.portalBadge.neverSignedIn');
  return (
    <Tooltip>
      <TooltipTrigger
        // The trigger renders the badge and would mark it `tooltip-trigger`; it stays a `badge`, so the application's
        // badge shape (`client/styles.css`) applies, as on every other badge.
        data-slot='badge'
        render={
          <StatusBadge
            tone='success'
            size={size}
            aria-label={`${t('contacts.fields.portalAccess')} · ${signedIn}`}
          />
        }
      >
        {t('contacts.portalBadge.on')}
      </TooltipTrigger>
      {/* Says in full what the short badge means, then when the contact last signed in. */}
      <TooltipContent>
        {/* Two lines, one under the other: the tooltip lays its children out in a row. */}
        <span className='flex flex-col items-start gap-0.5 text-left'>
          <span>{t('contacts.fields.portalAccess')}</span>
          <span className='opacity-70'>{signedIn}</span>
        </span>
      </TooltipContent>
    </Tooltip>
  );
}

export function ContactFlagBadge({
  kind,
  size,
}: {
  readonly kind: 'primary' | 'left';
  /** `sm` beside a name, as in the company's address book. */
  readonly size?: 'sm';
}): ReactElement {
  const { t } = useTranslation();
  if (kind === 'primary') {
    // A star beside the name rather than a word, which takes the name's room; its tooltip names it.
    const label = t('contacts.badge.primary');
    return (
      <Tooltip>
        <TooltipTrigger
          render={<span className='relative z-10 flex shrink-0' />}
        >
          <StarIcon
            role='img'
            aria-label={label}
            className='size-3.5 fill-current text-primary'
          />
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    );
  }
  return <StatusBadge size={size}>{t('contacts.badge.left')}</StatusBadge>;
}

export function ServiceEnabledBadge({
  enabled,
}: {
  readonly enabled: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return enabled ? (
    <StatusBadge tone='success'>{t('services.status.enabled')}</StatusBadge>
  ) : (
    <StatusBadge>{t('services.status.disabled')}</StatusBadge>
  );
}

// Tickets.

const TICKET_STATE_TONE = {
  open: 'info',
  paused: 'neutral',
  done: 'success',
} as const satisfies Record<TicketState, string>;

/** A ticket's status, with its sub-status after it when given: "Open · New". */
export function TicketStatusBadge({
  status,
  substatus,
  size,
  wrap = false,
}: {
  readonly status: TicketState;
  readonly substatus?: Pick<SubstatusRef, 'key' | 'name'> | null;
  readonly size?: 'sm';
  /** Lets a long status wrap inside a narrow column instead of overflowing it. */
  readonly wrap?: boolean;
}): ReactElement {
  const format = useTicketFormat();
  return (
    <StatusBadge
      tone={TICKET_STATE_TONE[status]}
      size={size}
      className={
        wrap ? 'h-auto w-fit max-w-full text-left whitespace-normal' : undefined
      }
    >
      {substatus === undefined
        ? format.statusLine(status, null)
        : format.statusLine(status, substatus)}
    </StatusBadge>
  );
}

// A priority reads by the bars filled and their colour, beside its name; not as another filled badge among the status's.
const PRIORITY_ICON = {
  urgent: { level: 4, colour: 'text-destructive' },
  high: { level: 3, colour: 'text-(--status-warning)' },
  normal: { level: 2, colour: 'text-muted-foreground' },
  low: { level: 1, colour: 'text-muted-foreground' },
} as const satisfies Record<Priority, unknown>;

/**
 * Four rising bars, as many filled as the priority's level and the rest faint, so every priority is the same width and
 * reads by how many are filled. Lucide's signal icons drop their unreached bars, which left low a narrow mark.
 */
function PriorityBars({
  level,
  className,
  ...rest
}: {
  readonly level: number;
  readonly className?: string;
} & Omit<SVGProps<SVGSVGElement>, 'className'>): ReactElement {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth={2.5}
      strokeLinecap='round'
      className={className}
      {...rest}
    >
      {[6, 10, 14, 18].map((height, index) => (
        <line
          key={height}
          x1={4 + index * 5.33}
          x2={4 + index * 5.33}
          y1={20}
          y2={20 - height}
          strokeOpacity={index < level ? 1 : 0.25}
        />
      ))}
    </svg>
  );
}

/** A priority's bars alone, named for whoever cannot see them, where a column has no room for the word. */
export function PriorityIcon({
  priority,
  className,
}: {
  readonly priority: Priority;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const { level, colour } = PRIORITY_ICON[priority];
  const label = t('tickets.priorityLine', {
    priority: t(`services.priority.${priority}`),
  });
  return (
    <Tooltip>
      <TooltipTrigger render={<span className='flex shrink-0' />}>
        <PriorityBars
          level={level}
          role='img'
          aria-label={label}
          className={cn('size-4', colour, className)}
        />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** A priority's bars beside its word, which says it for whoever cannot see them. */
export function PriorityMark({
  priority,
  className,
}: {
  readonly priority: Priority;
  readonly className?: string;
}): ReactElement {
  const { level, colour } = PRIORITY_ICON[priority];
  return (
    <PriorityBars
      level={level}
      aria-hidden='true'
      className={cn('size-4 shrink-0', colour, className)}
    />
  );
}

export function PriorityBadge({
  priority,
  inline = false,
}: {
  readonly priority: Priority;
  /** Among the words of a sentence: closer to its word, as words are to each other. */
  readonly inline?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <span
      className={cn('inline-flex items-center', inline ? 'gap-1' : 'gap-1.5')}
    >
      {/* Among words, the height of their letters, so it never stands over them; elsewhere the size of the status's
          icon beside it, which the letters' height made smaller. */}
      <PriorityMark
        priority={priority}
        className={inline ? 'size-[1em]' : undefined}
      />
      {t(`services.priority.${priority}`)}
    </span>
  );
}

const SLA_TONE = {
  none: 'neutral',
  ok: 'success',
  warning: 'warning',
  breached: 'danger',
} as const satisfies Record<SlaStatus, string>;

/** The overall SLA state. */
export function SlaBadge({
  status,
  size,
}: {
  readonly status: SlaStatus;
  readonly size?: 'sm';
}): ReactElement {
  const { t } = useTranslation();
  return (
    <StatusBadge tone={SLA_TONE[status]} size={size}>
      {t(`tickets.sla.status.${status}`)}
    </StatusBadge>
  );
}

const TAG_DOT = {
  gray: 'bg-tag-gray',
  red: 'bg-tag-red',
  orange: 'bg-tag-orange',
  amber: 'bg-tag-amber',
  green: 'bg-tag-green',
  teal: 'bg-tag-teal',
  blue: 'bg-tag-blue',
  violet: 'bg-tag-violet',
  pink: 'bg-tag-pink',
} as const satisfies Record<PresetTagColor, string>;

/** A tag's colour as a dot; the name always shows beside it (guideline A2). */
export function TagDot({
  color,
  className,
}: {
  readonly color: TagColor;
  readonly className?: string;
}): ReactElement {
  // A preset is a theme colour; a colour of one's own is drawn as given.
  const preset = isPresetTagColor(color);
  return (
    <span
      aria-hidden='true'
      className={cn(
        'inline-block size-2 shrink-0 rounded-full',
        preset ? TAG_DOT[color] : null,
        className,
      )}
      style={preset ? undefined : { backgroundColor: color }}
    />
  );
}

/** A tag's icon in its colour, beside its name. */
export function TagMark({
  color,
  className,
}: {
  readonly color: TagRef['color'];
  readonly className?: string;
}): ReactElement {
  return (
    <TagIcon
      aria-hidden='true'
      className={cn('size-3.5 shrink-0', className)}
      style={{ color: isPresetTagColor(color) ? `var(--tag-${color})` : color }}
    />
  );
}

export function TagBadge({
  tag,
  inline = false,
}: {
  readonly tag: Pick<TagRef, 'name' | 'color'>;
  /** Among the words of a sentence: at their size, whatever it is, in place of a label's own. */
  readonly inline?: boolean;
}): ReactElement {
  return (
    // A tag icon in its colour and the name, no fill: beside the status badges a tag reads as a label, not one more
    // status. Wide enough for a whole name at the limit, twenty characters; past that it is cut off.
    // In a menu it is an option like any other, at their size.
    <span
      className={cn(
        'inline-flex max-w-[22em] min-w-0 items-center gap-1',
        // In a ticket's properties too, at the size of the status and the priority above it.
        !inline &&
          'text-xs in-data-[slot=combobox-item]:text-sm in-data-[slot=property-card]:text-[length:inherit]',
      )}
    >
      {/* Among words, the height of their letters, so it never stands over them; elsewhere a label's own size, that
          of the status's icon in a ticket's properties. */}
      <TagMark
        color={tag.color}
        className={
          inline ? 'size-[1em]' : 'in-data-[slot=property-card]:size-4'
        }
      />
      <span className='truncate'>{tag.name}</span>
    </span>
  );
}

// Tasks.

const TASK_STATE_TONE = {
  todo: 'info',
  done: 'success',
} as const satisfies Record<TaskState, string>;

/** A task's status: To do, Done or Cancelled. */
export function TaskStatusBadge({
  status,
  size,
  id,
  tabIndex,
  className,
}: {
  readonly status: TaskState;
  readonly size?: 'sm';
  readonly id?: string;
  /** `-1` makes it a focus target, such as after a status change (design §3.4). */
  readonly tabIndex?: number;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <StatusBadge
      id={id}
      tabIndex={tabIndex}
      tone={TASK_STATE_TONE[status]}
      size={size}
      className={className}
    >
      {t(`tasks.status.${status}`)}
    </StatusBadge>
  );
}

// Approvals.

const APPROVAL_STATE_TONE = {
  draft: 'neutral',
  pending: 'info',
  approved: 'success',
  rejected: 'danger',
  withdrawn: 'neutral',
} as const satisfies Record<ApprovalState, string>;

/** An approval's status as text (T1.4): Draft, Pending, Approved, Rejected or Withdrawn. */
export function ApprovalStatusBadge({
  status,
  size,
  id,
  tabIndex,
  className,
}: {
  readonly status: ApprovalState;
  readonly size?: 'sm';
  readonly id?: string;
  /** `-1` makes it a focus target, such as after a decision (approvals design §3.4). */
  readonly tabIndex?: number;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <StatusBadge
      id={id}
      tabIndex={tabIndex}
      tone={APPROVAL_STATE_TONE[status]}
      size={size}
      className={className}
    >
      {t(`approvals.status.${status}`)}
    </StatusBadge>
  );
}

/** Each status's mark, in its badge's colour: a list row shows it before the number, as a task's row its circle. */
const APPROVAL_STATE_MARK = {
  draft: { icon: CircleDashedIcon, className: 'text-muted-foreground' },
  pending: { icon: ClockIcon, className: 'text-primary' },
  approved: { icon: CircleCheckIcon, className: 'text-(--status-success)' },
  rejected: { icon: CircleXIcon, className: 'text-destructive' },
  withdrawn: { icon: CircleSlashIcon, className: 'text-muted-foreground' },
} as const satisfies Record<
  ApprovalState,
  { icon: LucideIcon; className: string }
>;

/** An approval's status as its mark alone, named for screen readers; the caller names it on hover. */
export function ApprovalStatusMark({
  status,
  decorative = false,
  className,
}: {
  readonly status: ApprovalState;
  /** Beside the status in words: hidden from screen readers, which read the words. */
  readonly decorative?: boolean;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const { icon: Icon, className: tone } = APPROVAL_STATE_MARK[status];
  return (
    <Icon
      {...(decorative
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': t(`approvals.status.${status}`) })}
      className={cn('size-4 shrink-0', tone, className)}
    />
  );
}

/** Overdue: a task still to do past its due time (design §3.11). The caller decides when it shows. */
export function OverdueBadge({ size }: { readonly size?: 'sm' }): ReactElement {
  const { t } = useTranslation();
  return (
    <StatusBadge tone='danger' size={size}>
      {t('tasks.due.overdue')}
    </StatusBadge>
  );
}

// The customer portal.

const PORTAL_STATUS_TONE = {
  inProgress: 'info',
  waitingForYou: 'warning',
  resolved: 'success',
  closed: 'neutral',
} as const satisfies Record<CustomerStatus, string>;

const PORTAL_STATUS_ICON: Readonly<Record<CustomerStatus, LucideIcon>> = {
  waitingForYou: MessageCircleQuestionIcon,
  inProgress: CircleDotDashedIcon,
  resolved: CircleCheckIcon,
  closed: ArchiveIcon,
};

/** The mark of a status as the customer is told it, in its badge and wherever else it stands. */
export function PortalStatusIcon({
  status,
  className,
}: {
  readonly status: CustomerStatus;
  readonly className?: string;
}): ReactElement {
  const Icon = PORTAL_STATUS_ICON[status];
  return <Icon aria-hidden='true' className={className} />;
}

/** A ticket's status as the customer is told it: In progress, Waiting for you, Resolved or Closed. */
export function PortalStatusBadge({
  status,
  size,
}: {
  readonly status: CustomerStatus;
  readonly size?: 'sm';
}): ReactElement {
  const { t } = useTranslation();
  return (
    <StatusBadge tone={PORTAL_STATUS_TONE[status]} size={size}>
      <PortalStatusIcon status={status} />
      {t(`portal.status.${status}`)}
    </StatusBadge>
  );
}
