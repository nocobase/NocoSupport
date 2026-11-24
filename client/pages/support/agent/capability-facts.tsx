import { useTranslation } from '@nocobase/i18n/client';
import {
  ArrowUpRightIcon,
  ClipboardCheckIcon,
  LanguagesIcon,
  LayersIcon,
  ListChecksIcon,
  type LucideIcon,
  MessageSquareReplyIcon,
  MessagesSquareIcon,
  PenLineIcon,
  ScanSearchIcon,
  TagsIcon,
  TrendingUpIcon,
} from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import {
  type ActionStats,
  RESULT_PAGES,
  acceptanceOf,
} from './results-types.js';

/**
 * How each thing the agents do is carried out, as the server does it (`server/providers/support-agents/service.ts`):
 * the skills it follows, and whether it is one call to the model (`call`) or a run that looks things up first and then
 * answers (`run`: search terms from the model, the searches, then the answer). When it runs is copy, under
 * `agentSettings.facts.when`. A capability that changes its skill or its way of running changes here too.
 */
const CAPABILITY_FACTS = {
  triage: { skills: ['ticket-triage'], mode: 'call' },
  translate: {
    skills: ['message-translation', 'reply-translation'],
    mode: 'call',
  },
  nextStep: { skills: ['ticket-brief'], mode: 'call' },
  // Asked for by a colleague on a ticket: it has no setting of its own, and works whenever the agent is on.
  draft: { skills: ['reply-draft'], mode: 'run' },
  investigation: { skills: ['ticket-investigation'], mode: 'run' },
  followUp: { skills: ['follow-up'], mode: 'call' },
  // The second writes what a group's tickets share again when one joins or leaves it.
  grouping: { skills: ['ticket-grouping', 'group-description'], mode: 'call' },
  customerAgent: { skills: ['customer-reply'], mode: 'run' },
  review: { skills: ['reply-review'], mode: 'call' },
  insights: { skills: ['weekly-insight'], mode: 'call' },
} as const;
export type Capability = keyof typeof CAPABILITY_FACTS;

/**
 * The figures `GET /supportAgentStats` counts for each capability, in the order its card says them: what people made
 * of what it proposed or set. A capability nobody answers (an investigation, a translation, a review, the insights)
 * has none. An approval is asked for by the reply to the customer, when what the customer wants takes one.
 */
const CAPABILITY_ACTIONS: Partial<
  Record<Capability, readonly ActionStats['action'][]>
> = {
  triage: ['addTag', 'setPriority'],
  grouping: ['linkTask'],
  nextStep: ['nextStep'],
  draft: ['draftReply'],
  followUp: ['followUpReply'],
  customerAgent: ['customerReply', 'requestApproval'],
};

/**
 * The mark of each capability, before its name on its card: what it handles, drawn. Reply review and the weekly insights
 * have the marks of their pages in the sidebar.
 */
const CAPABILITY_ICONS: Record<Capability, LucideIcon> = {
  triage: TagsIcon,
  grouping: LayersIcon,
  investigation: ScanSearchIcon,
  translate: LanguagesIcon,
  nextStep: ListChecksIcon,
  draft: PenLineIcon,
  followUp: MessageSquareReplyIcon,
  customerAgent: MessagesSquareIcon,
  review: ClipboardCheckIcon,
  insights: TrendingUpIcon,
};

/** A capability's mark on a tinted square, decoration beside its name. */
export function CapabilityIcon({
  capability,
}: {
  readonly capability: Capability;
}): ReactElement {
  const Icon = CAPABILITY_ICONS[capability];
  return (
    <span
      aria-hidden='true'
      data-capability-icon={capability}
      className='flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/8 text-primary'
    >
      <Icon className='size-4' />
    </span>
  );
}

/** A skill or an eval set on a capability's card: its name as a link, weightier than the words around it. */
const NAMED_LINK =
  'inline-flex items-center gap-0.5 font-medium hover:text-primary';

/** `GET /supportAgentSkills`: where each skill is in the skill library, and the name it has there. */
export interface SkillPlace {
  readonly slug: string;
  readonly skillId: string;
  readonly name: string;
}

/** `GET /supportEvalSets`, as much of a set as a capability's card says: which skill it evaluates, and its size. */
export interface SkillEvalSet {
  readonly evalSet: string;
  readonly skill: string;
  readonly cases: number;
}

/**
 * A capability's card under its name, on the card's white ground with its own room around it, as rows whose names
 * line up from card to card: what it does; the skills it follows, a line to each, by the name the skill library shows
 * it under and opening as the library shows it, in a drawer over the page, so the name here is the name found on the
 * other side of the link (one the library has no place for is named as it was shipped, without a link), and after
 * each the eval sets that check it, by their number of cases and opening in a drawer over the page, or that it has
 * none: a set follows its skill, so it has no row of its own; the version followed is not said here, a run always
 * following the library's current one; how it is carried out, by its name alone; and when it runs.
 *
 * For a capability whose work people answer, the list's last row is how they have answered it (`stats`): one rate
 * for the capability, its actions counted together, then how many the look for the same problem was not sure of,
 * and right after them the way to the page that says the figures in full and lists what they are made of, where there
 * is one. This row is where the page's acceptance figures are: it has no table of them.
 */
export function CapabilityFacts({
  capability,
  description,
  places,
  sets,
  stats,
}: {
  readonly capability: Capability;
  /** What the capability does, in a sentence or two: the first row. */
  readonly description: string;
  readonly places: readonly SkillPlace[];
  /** Every eval set, once they are read: until then the row says nothing rather than that there is none. */
  readonly sets?: readonly SkillEvalSet[];
  /** Every action's figures, once they are read. */
  readonly stats?: readonly ActionStats[];
}): ReactElement {
  const { t } = useTranslation();
  const { skills, mode } = CAPABILITY_FACTS[capability];
  const actions = CAPABILITY_ACTIONS[capability];
  const page = actions ? RESULT_PAGES[actions[0]] : undefined;
  // One rate for the capability: how much held, of everything its actions count together (triage's tags and
  // priorities as one, a reply to the customer and the approvals it asked for as one). Each action's own figure,
  // in full, is on the result page.
  const { total, held } = (actions ?? []).reduce(
    (sum, action) => {
      const row = stats?.find((one) => one.action === action);
      if (!row) return sum;
      const figure = acceptanceOf(row);
      return {
        total: sum.total + figure.total,
        held: sum.held + figure.held,
      };
    },
    { total: 0, held: 0 },
  );
  // What the look for the same problem was not sure of, which its figure leaves out.
  const doubts = actions?.includes('linkTask')
    ? stats?.find((one) => one.action === 'maybeSame')
    : undefined;
  const unsure = doubts
    ? doubts.accepted + doubts.rejected + doubts.pending
    : 0;
  return (
    <dl
      data-capability-facts={capability}
      // `content-start`: a card shorter than the one beside it keeps its rows together at its head, where they spread
      // down the card's height.
      className='grid grid-cols-[auto_1fr] content-start items-baseline gap-x-4 gap-y-2.5 px-4 py-3.5 text-sm [&>dt]:whitespace-nowrap [&>dt]:text-muted-foreground'
    >
      <dt>{t('agentSettings.facts.labels.description')}</dt>
      <dd className='text-pretty'>{description}</dd>
      <dt>{t('agentSettings.facts.labels.skill')}</dt>
      {/* A line to a skill, with the eval sets that check it after it: a set belongs to its skill, so it is read
          beside it and needs no name to say whose it is. */}
      <dd className='flex flex-col gap-1.5'>
        {skills.map((slug) => {
          const place = places.find((entry) => entry.slug === slug);
          // The library's own name for it, not a translated one of ours: the two would not match.
          const name = place?.name ?? slug;
          const checking = sets?.filter((set) => set.skill === slug) ?? [];
          return (
            <div
              key={slug}
              data-skill={slug}
              className='flex flex-wrap items-baseline gap-x-3 gap-y-1'
            >
              {place ? (
                <Link
                  to={`skills/${encodeURIComponent(place.skillId)}`}
                  className={NAMED_LINK}
                >
                  {name}
                  <ArrowUpRightIcon
                    className='size-3 text-muted-foreground'
                    aria-hidden='true'
                  />
                </Link>
              ) : (
                <span className='font-medium'>{name}</span>
              )}
              {/* Until the sets are read the line says nothing of them, rather than that there is none. */}
              {sets ? (
                <span
                  data-skill-eval-sets={slug}
                  className='inline-flex flex-wrap items-baseline gap-x-1.5 text-muted-foreground'
                >
                  {t('agentSettings.facts.labels.evalSet')}
                  {checking.length ? (
                    checking.map((set) => (
                      <Link
                        key={set.evalSet}
                        to={`evals/${encodeURIComponent(set.evalSet)}`}
                        className={`${NAMED_LINK} text-foreground`}
                      >
                        {t('agentEvals.caseCount', { count: set.cases })}
                        <ArrowUpRightIcon
                          className='size-3 text-muted-foreground'
                          aria-hidden='true'
                        />
                      </Link>
                    ))
                  ) : (
                    // A span of its own, so it stands a gap from the label as a set does.
                    <span>{t('agentSettings.facts.noEvalSet')}</span>
                  )}
                </span>
              ) : null}
            </div>
          );
        })}
      </dd>
      <dt>{t('agentSettings.facts.labels.mode')}</dt>
      <dd>{t(`agentSettings.facts.modes.${mode}`)}</dd>
      <dt>{t('agentSettings.facts.labels.when')}</dt>
      <dd>{t(`agentSettings.facts.when.${capability}`)}</dd>
      {actions ? (
        // The list's last row: how it has done, and right after it the way to the figures' page.
        <>
          <dt>{t('agentSettings.facts.labels.acceptance')}</dt>
          <dd
            data-capability-acceptance={capability}
            className='flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums'
          >
            {total || unsure ? (
              <>
                <span className='flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1'>
                  {total ? (
                    // The rate alone: of how many, and what became of each, is on the figures' page.
                    <span>{Math.round((held / total) * 100)}%</span>
                  ) : null}
                  {unsure ? (
                    <span className='text-muted-foreground'>
                      {t('agentSettings.facts.unsure', { total: unsure })}
                    </span>
                  ) : null}
                </span>
                {page ? (
                  // The figures in full and one by one: what was set or found, and how people answered it.
                  <Link
                    to={`results/${page}`}
                    className={`${NAMED_LINK} shrink-0`}
                  >
                    {t('agentSettings.facts.details')}
                    <ArrowUpRightIcon
                      className='size-3 text-muted-foreground'
                      aria-hidden='true'
                    />
                  </Link>
                ) : null}
              </>
            ) : stats?.length ? (
              <span className='text-muted-foreground'>
                {t('agentSettings.noDecisions')}
              </span>
            ) : null}
          </dd>
        </>
      ) : null}
    </dl>
  );
}
