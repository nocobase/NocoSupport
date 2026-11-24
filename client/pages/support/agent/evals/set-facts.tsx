import { useTranslation } from '@nocobase/i18n/client';
import { ArrowUpRightIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';

import type { SkillPlace } from '../capability-facts.js';
import { useVersionLabel, type EvalSetInfo } from './types.js';

/**
 * What a set rests on, as a set's card and its own page both show it: what the capability it evaluates does; the skill
 * it follows, opening in a drawer as the skill library shows it, with the version an evaluation started now
 * would use; what it checks; and the set itself, by how many cases it has and the hash an evaluation started now would
 * be recorded with.
 */
export function EvalSetFacts({
  info,
  place,
  casesTo,
  cases,
}: {
  readonly info: EvalSetInfo;
  /** Where the skill is in the skill library; absent when the library has no place for it. */
  readonly place: SkillPlace | undefined;
  /** Where the cases are read, for the card: their number links there. */
  readonly casesTo?: string;
  /** What follows the set's hash, such as the file it is on its own page. */
  readonly cases?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const version = useVersionLabel();
  return (
    <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg bg-muted/50 px-3 py-2 text-sm'>
      <dt className='whitespace-nowrap text-muted-foreground'>
        {t('agentEvals.capability')}
      </dt>
      <dd>
        {t(`agentEvals.setTexts.${info.evalSet}.capability`, {
          defaultValue: '—',
        })}
      </dd>
      <dt className='whitespace-nowrap text-muted-foreground'>
        {t('agentEvals.skill')}
      </dt>
      <dd
        className='flex flex-wrap items-center gap-x-2'
        title={info.skillHash}
      >
        {place ? (
          <Link
            to={`skills/${encodeURIComponent(place.skillId)}`}
            className='inline-flex items-center gap-0.5 font-medium hover:text-primary'
          >
            {place.name}
            <ArrowUpRightIcon
              className='size-3 text-muted-foreground'
              aria-hidden='true'
            />
          </Link>
        ) : (
          <span className='font-medium'>{info.skill}</span>
        )}
        <span className='inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums'>
          {version(info.skillVersion)}
          <span className='text-xs text-muted-foreground'>
            {t('agentEvals.latestSkill')}
          </span>
        </span>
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
        <span aria-hidden className='text-muted-foreground'>
          ·
        </span>
        <span className='inline-flex items-center gap-1.5 whitespace-nowrap'>
          <span className='font-mono text-xs' title={info.evalSetHash}>
            {info.evalSetHash.slice(0, 12)}
          </span>
          <span className='text-xs text-muted-foreground'>
            {t('agentEvals.latestSkill')}
          </span>
        </span>
        {cases}
      </dd>
    </dl>
  );
}
