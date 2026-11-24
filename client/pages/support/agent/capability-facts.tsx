import { useTranslation } from '@nocobase/i18n/client';
import { ArrowUpRightIcon } from 'lucide-react';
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

/** `GET /supportAgentSkills`: where each skill is in the skill library, and the name it has there. */
export interface SkillPlace {
  readonly slug: string;
  readonly skillId: string;
  readonly name: string;
  /** The library's current version of it (`v6`), the one a run started now follows; absent from an older server. */
  readonly version?: string;
}

/** `GET /supportEvalSets`, as much of a set as a capability's card says: which skill it evaluates, and its size. */
export interface SkillEvalSet {
  readonly evalSet: string;
  readonly skill: string;
  readonly cases: number;
}

/**
 * What a capability rests on, as four rows whose names line up from card to card: the skills it follows, each by the
 * name the skill library shows it under and opening as the library shows it, in a drawer over the page, so the name
 * here is the name found on the other side of the link, and with the library's current version of it, which is the
 * one followed now (one the library has no place for is named as it was shipped, without a link or a version);
 * the eval sets that check those skills, each by its number of cases and opening in a drawer over the page, named
 * when there are two, and said to be none when no set checks the capability; how it is carried out, by its name alone;
 * and when it runs.
 */
export function CapabilityFacts({
  capability,
  places,
  sets,
}: {
  readonly capability: Capability;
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
      className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs'
    >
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
              {/* Two skills are told apart by a dot between them: each has a version after its name, and without
                  one the version read as the next skill's. */}
              {index ? (
                <span aria-hidden='true' className='text-muted-foreground'>
                  ·
                </span>
              ) : null}
              {place ? (
                // With the version a run started now follows: the library's current one, so it needs no mark.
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
                  {place.version ? (
                    <span className='whitespace-nowrap text-muted-foreground tabular-nums'>
                      {place.version}
                    </span>
                  ) : null}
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
