import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link, useNavigate } from 'react-router';

import { StatusBadge } from '#components/status-badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { useTicketFormat } from '../../tickets/format.js';
import {
  IDENTIFIER_TAG,
  LATEST_IDENTIFIER_TAG,
  STATUS_TONES,
  useEnvironmentLabel,
  useRateFormat,
  useSkillVersionLabel,
  useVersionLabel,
  type EvalRunSummary,
  type EvalSetInfo,
} from './types.js';

/**
 * A set's evaluations as rows, newest first: the latest few on the set's card and every one, a page at a time, in its
 * history. An evaluation opens in a drawer over whichever of the two lists it (`runs/:runId` under that route).
 */
export function EvalRunsTable({
  runs,
  info,
}: {
  readonly runs: readonly EvalRunSummary[];
  /** The set as an evaluation started now would run it; null for a set this version no longer ships. */
  readonly info: EvalSetInfo | null | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const rates = useRateFormat();
  const skillVersion = useSkillVersionLabel();
  const environment = useEnvironmentLabel();
  const version = useVersionLabel();
  const navigate = useNavigate();
  const [latest] = runs;
  return (
    <Table>
      {/* Where an evaluation ran is the tooltip of when it started and in its details, not a column: the page
          keeps to the settings pages' width, which these columns fill. Of the two rates only the one that
          decides the result is a column; the single-attempt rate, read to see why, is in the details. */}
      <TableHeader>
        <TableRow>
          <TableHead>{t('agentEvals.startedAt')}</TableHead>
          <TableHead>
            <HeadHint
              label={t('agentEvals.status')}
              hint={t('agentEvals.gateHint', {
                minPass: latest?.minPass,
              })}
            />
          </TableHead>
          <TableHead className='text-right'>
            {t('agentEvals.attemptsHead')}
          </TableHead>
          <TableHead className='text-right'>
            <HeadHint
              label={t('agentEvals.passRate')}
              hint={t('agentEvals.passAllHint')}
            />
          </TableHead>
          <TableHead>{t('agentEvals.model')}</TableHead>
          <TableHead>{t('agentEvals.skill')}</TableHead>
          <TableHead>{t('agentEvals.evalSetHash')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {runs.map((run) => (
          // The whole row opens the evaluation, as the time in it does: the link stays for the keyboard and for
          // opening in a new tab, and a click on it is its own.
          <TableRow
            key={run.id}
            className='cursor-pointer'
            onClick={(event) => {
              if ((event.target as HTMLElement).closest('a, button')) return;
              void navigate(`runs/${encodeURIComponent(run.id)}`);
            }}
          >
            <TableCell>
              <Link
                className='font-medium tabular-nums hover:text-primary'
                to={`runs/${encodeURIComponent(run.id)}`}
                title={`${format.fullDateTime(run.startedAt)} · ${environment(run)}`}
              >
                {format.dateTime(run.startedAt)}
              </Link>
            </TableCell>
            <TableCell>
              <StatusBadge tone={STATUS_TONES[run.status]} size='sm'>
                {t(`agentEvals.statuses.${run.status}`)}
              </StatusBadge>
              {run.status === 'unverified' && run.failureCode ? (
                <span className='ml-2 text-xs text-muted-foreground'>
                  {t(`agentEvals.failureReasons.${run.failureCode}`, {
                    defaultValue: run.failureCode,
                  })}
                </span>
              ) : null}
            </TableCell>
            <TableCell className='text-right text-muted-foreground tabular-nums'>
              {run.runs}
            </TableCell>
            <TableCell className='text-right font-medium tabular-nums'>
              {rates.rate(run.passAll)}
            </TableCell>
            <TableCell className='font-mono text-xs'>
              {run.model ?? t('agentEvals.noModel')}
            </TableCell>
            {/* A row on the skill or the set an evaluation started now would use has its tag in the tint the
                set's facts above draw theirs in; one on an older is grey. */}
            <TableCell title={skillVersion(run.skillVersion)}>
              {!run.skillVersion ? (
                version(run.skillVersion)
              ) : run.skillVersion === info?.skillVersion ? (
                <span
                  className={LATEST_IDENTIFIER_TAG}
                  title={t('agentEvals.latest')}
                >
                  {version(run.skillVersion)}
                </span>
              ) : (
                <span className={IDENTIFIER_TAG}>
                  {version(run.skillVersion)}
                </span>
              )}
            </TableCell>
            <TableCell title={run.evalSetHash ?? undefined}>
              {!run.evalSetHash ? (
                '—'
              ) : run.evalSetHash === info?.evalSetHash ? (
                <span
                  className={LATEST_IDENTIFIER_TAG}
                  title={`${t('agentEvals.latest')} ${run.evalSetHash}`}
                >
                  {run.evalSetHash.slice(0, 12)}
                </span>
              ) : (
                <span className={IDENTIFIER_TAG}>
                  {run.evalSetHash.slice(0, 12)}
                </span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/**
 * A column's name with what it means a pointer away, for a name too short to say it alone: the name itself is what is
 * pointed at, with no mark beside it, at the user's request. The name stays the button's name and the hint is its
 * description.
 */
function HeadHint({
  label,
  hint,
}: {
  readonly label: string;
  readonly hint: string;
}): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type='button'
            className='cursor-help'
            aria-description={hint}
          />
        }
      >
        {label}
      </TooltipTrigger>
      <TooltipContent className='max-w-xs'>{hint}</TooltipContent>
    </Tooltip>
  );
}
