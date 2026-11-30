import { useTranslation } from '@nocobase/i18n/client';
import {
  ArrowUpRightIcon,
  CircleHelpIcon,
  LanguagesIcon,
  LayersIcon,
  ListChecksIcon,
  type LucideIcon,
  MessagesSquareIcon,
  PenLineIcon,
  ScanSearchIcon,
  SparklesIcon,
  TagsIcon,
  TrendingUpIcon,
} from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';

import {
  CAPABILITY_FACTS,
  type Capability,
  SHARED_SKILLS,
} from './capabilities.js';
import {
  type ActionStats,
  RESULT_PAGE_OF,
  acceptanceOf,
} from './results-types.js';

export type { Capability };

/**
 * The figures `GET /supportAgentStats` counts for each capability, in the order its card says them: what people made
 * of what it proposed or set. A capability nobody answers (an investigation, a translation, the insights, a
 * ticket's summary, which says the next step in words) has none.
 */
const CAPABILITY_ACTIONS: Partial<
  Record<Capability, readonly ActionStats['action'][]>
> = {
  triage: ['addTag', 'setPriority'],
  grouping: ['linkTask'],
  draft: ['draftReply'],
  customerAgent: ['customerReply'],
};

/**
 * The mark of each capability, before its name on its card: what it handles, drawn. The weekly insights have the mark
 * of their page in the sidebar.
 */
const CAPABILITY_ICONS: Record<Capability, LucideIcon> = {
  triage: TagsIcon,
  grouping: LayersIcon,
  investigation: ScanSearchIcon,
  translate: LanguagesIcon,
  nextStep: ListChecksIcon,
  draft: PenLineIcon,
  // As the Knowledge gaps page has it in the sidebar.
  gapAdvice: CircleHelpIcon,
  // As the Ask assistant button has it on a ticket.
  assistant: SparklesIcon,
  customerAgent: MessagesSquareIcon,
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
  // The card's own page: its runs, under its figures where it has them. The assistant's has none.
  const page =
    capability in RESULT_PAGE_OF
      ? RESULT_PAGE_OF[capability as keyof typeof RESULT_PAGE_OF]
      : undefined;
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
                    // A span of its own, so it stands a gap from the label as a set does. A skill read after the
                    // reply's own is checked by that skill's sets, so it has none and says so.
                    <span>
                      {t(
                        SHARED_SKILLS.has(slug)
                          ? 'agentSettings.facts.evalWithReply'
                          : 'agentSettings.facts.noEvalSet',
                      )}
                    </span>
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
      {/* The list's last row, on every card with a page: how people answered its work where they answer it, then
          the way to its runs, on its own page with the figures in full. */}
      {page ? (
        <>
          <dt>{t('agentSettings.facts.labels.runs')}</dt>
          <dd
            data-capability-runs={capability}
            className='flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums'
          >
            {actions && (total || stats?.length) ? (
              <span
                data-capability-acceptance={capability}
                className='flex items-baseline gap-x-1.5'
              >
                <span className='text-muted-foreground'>
                  {t('agentSettings.facts.labels.acceptance')}
                </span>
                {total ? (
                  // The rate alone: of how many, what became of each, and what a look was not sure of are on its page.
                  <span>{Math.round((held / total) * 100)}%</span>
                ) : (
                  <span className='text-muted-foreground'>
                    {t('agentSettings.noDecisions')}
                  </span>
                )}
              </span>
            ) : null}
            <PageLink to={`results/${page}`}>
              {t('agentSettings.facts.runs')}
            </PageLink>
          </dd>
        </>
      ) : null}
    </dl>
  );
}

/** The way from a card to its capability's page, named, with the mark of a page that opens. */
function PageLink({
  to,
  children,
}: {
  readonly to: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <Link to={to} className={`${NAMED_LINK} shrink-0`}>
      {children}
      <ArrowUpRightIcon
        className='size-3 text-muted-foreground'
        aria-hidden='true'
      />
    </Link>
  );
}
