import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

export type EvalStatus = 'passed' | 'belowGate' | 'unverified';

/** One evaluation as `GET /supportEvalRuns` lists it, without its cases. */
export interface EvalRunSummary {
  readonly id: string;
  readonly evalSet: string;
  readonly environment: string;
  readonly sourceCommit: string | null;
  readonly model: string | null;
  readonly skillVersion: string | null;
  readonly skillHash: string | null;
  readonly evalSetHash: string | null;
  readonly runs: number;
  readonly cases: number;
  readonly minPass: number;
  readonly passOnce: number | null;
  readonly passAll: number | null;
  readonly passedGate: boolean;
  readonly status: EvalStatus;
  readonly failureCode: string | null;
  readonly startedAt: string;
  readonly finishedAt: string;
}

export interface EvalAttempt {
  readonly attempt: number;
  readonly problems: readonly string[];
  readonly notRun?: true;
}

/** `GET /supportEvalRuns/:runId`. */
export interface EvalRunDetail extends EvalRunSummary {
  readonly outcomes: readonly {
    readonly id: string;
    readonly passed: number;
    readonly runs: number;
    readonly problems: readonly string[];
    readonly attempts: readonly EvalAttempt[];
  }[];
  readonly comparison: {
    readonly previous: EvalRunSummary;
    readonly comparable: boolean;
    readonly differences: readonly (
      'model' | 'skillVersion' | 'skillHash' | 'evalSetHash'
    )[];
    readonly passAllChange: number | null;
    readonly passOnceChange: number | null;
    readonly newlyFailing: readonly string[];
    readonly fixed: readonly string[];
  } | null;
}

export const STATUS_TONES: Readonly<
  Record<EvalStatus, 'success' | 'danger' | 'warning'>
> = {
  passed: 'success',
  belowGate: 'danger',
  unverified: 'warning',
};

/** The set's name people read, or its file name for a set this version does not know. */
export function useEvalSetName(): (evalSet: string) => string {
  const { t } = useTranslation();
  return (evalSet) =>
    t(`agentEvals.sets.${evalSet}`, { defaultValue: evalSet });
}

/** A rate as a whole percentage, "—" without one; a change in percentage points, with its sign. */
export function useRateFormat() {
  const { t } = useTranslation();
  const { locale } = useLocale();
  return useMemo(() => {
    const percent = new Intl.NumberFormat(locale, {
      style: 'percent',
      maximumFractionDigits: 0,
    });
    const points = new Intl.NumberFormat(locale, {
      maximumFractionDigits: 0,
      signDisplay: 'exceptZero',
    });
    return {
      rate: (value: number | null) =>
        value === null ? '—' : percent.format(value),
      change: (value: number | null) =>
        value === null
          ? '—'
          : t('agentEvals.points', {
              value: points.format(Math.round(value * 100)),
            }),
    };
  }, [locale, t]);
}

/** The skill's version as the runs page says it: a library version, or the method as shipped. */
export function useSkillVersionLabel(): (version: string | null) => string {
  const { t } = useTranslation();
  return (version) =>
    !version
      ? '—'
      : /^v\d+$/u.test(version)
        ? t('agentRuns.skillVersion', { version: version.slice(1) })
        : t('agentRuns.skillShipped');
}
