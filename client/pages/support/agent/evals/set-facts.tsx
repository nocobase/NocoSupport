import { useTranslation } from '@nocobase/i18n/client';
import { ArrowUpRightIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { capabilityOfSkill } from '../capabilities.js';
import type { SkillPlace } from '../capability-facts.js';
import {
  LATEST_IDENTIFIER_TAG,
  useVersionLabel,
  type EvalSetInfo,
} from './types.js';
import { Hint } from '#components/hint';

/**
 * What a set rests on, as a set's card and its own page both show it: the skill it follows, first since a set is one
 * skill's, opening in a drawer as the skill library shows it, with the version an evaluation started now would use;
 * the capability that skill belongs to, by the name Agent settings gives it; what it checks; and the set itself, by how many cases it has and the hash an evaluation started now would
 * be recorded with.
 */
export function EvalSetFacts({
  info,
  place,
  places,
  casesTo,
  skillRow = true,
}: {
  readonly info: EvalSetInfo;
  /** Where the skill is in the skill library; absent when the library has no place for it. */
  readonly place: SkillPlace | undefined;
  /** Every skill's place in the library, for the skills evaluated with it. */
  readonly places?: readonly SkillPlace[];
  /** Where the cases are read, for the card: their number links there. */
  readonly casesTo?: string;
  /** False on a set's card, whose heading is the skill (`EvalSetSkill`), so the facts do not say it again. */
  readonly skillRow?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const capability = capabilityOfSkill(info.skill);
  const latest = <Latest />;
  return (
    <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg bg-muted/50 px-3 py-2 text-sm'>
      {skillRow ? (
        <>
          <dt className='whitespace-nowrap text-muted-foreground'>
            {t('agentEvals.skill')}
          </dt>
          <Hint
            text={info.skillHash}
            render={<dd className='flex flex-wrap items-center gap-x-2' />}
          >
            <EvalSetSkill info={info} place={place} places={places} />
          </Hint>
        </>
      ) : null}
      <dt className='whitespace-nowrap text-muted-foreground'>
        {t('agentEvals.capability')}
      </dt>
      <dd>
        {capability ? (
          t(`agentSettings.${capability}`)
        ) : (
          <span className='text-muted-foreground'>
            {t('agentEvals.noCapability')}
          </span>
        )}
      </dd>
      <dt className='whitespace-nowrap text-muted-foreground'>
        {t('agentEvals.checks')}
      </dt>
      <dd>
        {t(`agentEvals.setTexts.${info.evalSet}.checks`, {
          defaultValue: '—',
        })}
      </dd>
      <dt className='whitespace-nowrap text-muted-foreground'>
        {t('agentEvals.evalSetHash')}
      </dt>
      <dd className='flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums'>
        {casesTo ? (
          <Link
            className='inline-flex items-center gap-0.5 font-medium hover:text-primary'
            to={casesTo}
          >
            {t('agentEvals.caseCount', { count: info.cases })}
            <ArrowUpRightIcon
              className='size-3 text-muted-foreground'
              aria-hidden='true'
            />
          </Link>
        ) : (
          t('agentEvals.caseCount', { count: info.cases })
        )}
        <Hint
          text={info.evalSetHash}
          render={<span className={LATEST_IDENTIFIER_TAG} />}
        >
          {latest}
          {info.evalSetHash.slice(0, 12)}
        </Hint>
      </dd>
    </dl>
  );
}

/**
 * Said in the tag itself, where the version and the hash are the current ones by definition; a row of the set's
 * evaluations on the same ones has the tint alone.
 */
function Latest(): ReactElement {
  const { t } = useTranslation();
  return <span className='mr-1.5 font-sans'>{t('agentEvals.latest')}</span>;
}

/**
 * The skill a set evaluates, by the name the skill library shows it under and opening there in a drawer, with the
 * version an evaluation started now would use: the heading of the set's card, and a row of its facts on the set's own
 * page. A skill the library has no place for is named by its shipped slug.
 */
export function EvalSetSkill({
  info,
  place,
  places,
}: {
  readonly info: EvalSetInfo;
  readonly place: SkillPlace | undefined;
  /** Every skill's place in the library, for the skills evaluated with it (`withSkills`). */
  readonly places?: readonly SkillPlace[];
}): ReactElement {
  const version = useVersionLabel();
  return (
    <>
      <SkillName slug={info.skill} place={place} />
      {/* The skills' latest versions are left to wider screens (2026-11-30): on a phone they took a line of their own
          under the name, and the set's facts and its runs say which version was evaluated. */}
      <span className={`${LATEST_IDENTIFIER_TAG} max-sm:hidden`}>
        <Latest />
        {/* Its own: the versions of those read after it stand beside each of them. */}
        {version(info.skillVersion.split('+')[0] ?? null)}
      </span>
      {/* A skill read after it is evaluated with it, so the set says both: the rules for writing to a customer after
          a skill that writes to one, each at the version an evaluation started now would use. */}
      {(info.withSkills ?? []).map((other) => (
        <span
          key={other.skill}
          data-eval-with-skill={other.skill}
          className='inline-flex flex-wrap items-center gap-x-2 gap-y-1'
        >
          <span className='text-muted-foreground'>+</span>
          <SkillName
            slug={other.skill}
            place={places?.find((entry) => entry.slug === other.skill)}
          />
          <span className={`${LATEST_IDENTIFIER_TAG} max-sm:hidden`}>
            <Latest />
            {version(other.version)}
          </span>
        </span>
      ))}
    </>
  );
}

/** A skill by the name the library shows it under, opening there in a drawer; its shipped slug where it has no place. */
function SkillName({
  slug,
  place,
}: {
  readonly slug: string;
  readonly place: SkillPlace | undefined;
}): ReactElement {
  return place ? (
    <Link
      to={`skills/${encodeURIComponent(place.skillId)}`}
      // A skill's name is never broken at its hyphen; a narrow card moves what follows it to the next line instead.
      className='inline-flex items-center gap-0.5 font-medium whitespace-nowrap hover:text-primary'
    >
      {place.name}
      <ArrowUpRightIcon
        className='size-3 text-muted-foreground'
        aria-hidden='true'
      />
    </Link>
  ) : (
    <span className='font-medium whitespace-nowrap'>{slug}</span>
  );
}
