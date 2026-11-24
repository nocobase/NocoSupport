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
  ScanSearchIcon,
  TagsIcon,
  TrendingUpIcon,
} from 'lucide-react';
import { Fragment, type ReactElement } from 'react';
import { Link } from 'react-router';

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
 * The mark of each capability, before its name on its card: what it handles, drawn. Reply review and the weekly insights
 * have the marks of their pages in the sidebar.
 */
const CAPABILITY_ICONS: Record<Capability, LucideIcon> = {
  triage: TagsIcon,
  grouping: LayersIcon,
  investigation: ScanSearchIcon,
  translate: LanguagesIcon,
  nextStep: ListChecksIcon,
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
 * A capability's card under its name, as five rows whose names line up from card to card: what it does; the skills it follows, each by the
 * name the skill library shows it under and opening as the library shows it, in a drawer over the page, so the name
 * here is the name found on the other side of the link (one the library has no place for is named as it was shipped,
 * without a link); the version followed is not said here, a run always following the library's current one;
 * the eval sets that check those skills, each by its number of cases and opening in a drawer over the page, named
 * when there are two, and said to be none when no set checks the capability; how it is carried out, by its name alone;
 * and when it runs.
 */
export function CapabilityFacts({
  capability,
  description,
  places,
  sets,
}: {
  readonly capability: Capability;
  /** What the capability does, in a sentence or two: the first row. */
  readonly description: string;
  readonly places: readonly SkillPlace[];
  /** Every eval set, once they are read: until then the row says nothing rather than that there is none. */
  readonly sets?: readonly SkillEvalSet[];
}): ReactElement {
  const { t } = useTranslation();
  const { skills, mode } = CAPABILITY_FACTS[capability];
  // In the skills' order, so the sets read as the skills above them do.
  const checked = (skills as readonly string[]).flatMap(
    (slug) => sets?.filter((set) => set.skill === slug) ?? [],
  );
  return (
    <dl
      data-capability-facts={capability}
      className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm [&>dt]:whitespace-nowrap [&>dt]:text-muted-foreground'
    >
      <dt>{t('agentSettings.facts.labels.description')}</dt>
      <dd className='text-pretty'>{description}</dd>
      <dt className='text-muted-foreground'>
        {t('agentSettings.facts.labels.skill')}
      </dt>
      <dd className='flex flex-wrap items-center gap-x-2 gap-y-1'>
        {skills.map((slug, index) => {
          const place = places.find((entry) => entry.slug === slug);
          // The library's own name for it, not a translated one of ours: the two would not match.
          const name = place?.name ?? slug;
          return (
            <Fragment key={slug}>
              {/* Two skills are told apart by a dot between them. */}
              {index ? (
                <span aria-hidden='true' className='text-muted-foreground'>
                  ·
                </span>
              ) : null}
              {place ? (
                <span className='inline-flex flex-wrap items-center gap-x-1.5'>
                  <Link
                    to={`skills/${encodeURIComponent(place.skillId)}`}
                    className='inline-flex items-center gap-0.5 font-medium hover:text-primary'
                  >
                    {name}
                    <ArrowUpRightIcon
                      className='size-3 text-muted-foreground'
                      aria-hidden='true'
                    />
                  </Link>
                </span>
              ) : (
                <span className='font-medium'>{name}</span>
              )}
            </Fragment>
          );
        })}
      </dd>
      <dt className='text-muted-foreground'>
        {t('agentSettings.facts.labels.evalSet')}
      </dt>
      <dd className='flex flex-wrap items-center gap-x-2 gap-y-1'>
        {checked.map((set, index) => (
          <Fragment key={set.evalSet}>
            {index ? (
              <span aria-hidden='true' className='text-muted-foreground'>
                ·
              </span>
            ) : null}
            <Link
              to={`evals/${encodeURIComponent(set.evalSet)}`}
              className='inline-flex items-center gap-0.5 font-medium hover:text-primary'
            >
              {/* Two sets are told apart by their names; one needs none, being the capability's own. */}
              {checked.length > 1
                ? `${t(`agentEvals.sets.${set.evalSet}`, { defaultValue: set.evalSet })} `
                : null}
              {t('agentEvals.caseCount', { count: set.cases })}
              <ArrowUpRightIcon
                className='size-3 text-muted-foreground'
                aria-hidden='true'
              />
            </Link>
          </Fragment>
        ))}
        {sets && !checked.length ? (
          <span className='text-muted-foreground'>
            {t('agentSettings.facts.noEvalSet')}
          </span>
        ) : null}
      </dd>
      <dt className='text-muted-foreground'>
        {t('agentSettings.facts.labels.mode')}
      </dt>
      <dd>{t(`agentSettings.facts.modes.${mode}`)}</dd>
      <dt className='text-muted-foreground'>
        {t('agentSettings.facts.labels.when')}
      </dt>
      <dd>{t(`agentSettings.facts.when.${capability}`)}</dd>
    </dl>
  );
}
