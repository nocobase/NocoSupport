import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { useListData } from '#hooks/use-list-data';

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
  /** Who started it on this page; null for the command line and the startup evaluation. */
  readonly startedBy: { readonly id: string; readonly name: string } | null;
}

/** One eval set as `GET /supportEvalSets` lists it: what an evaluation started now would be recorded with. */
export interface EvalSetInfo {
  readonly evalSet: string;
  readonly file: string;
  readonly skill: string;
  readonly cases: number;
  readonly evalSetHash: string;
  readonly skillHash: string;
  readonly skillVersion: string;
  /** Skills read after it and evaluated with it (`customer-voice`): absent from an older server. */
  readonly withSkills?: readonly {
    readonly skill: string;
    readonly version: string;
  }[];
}

export type EvalCaseState = 'passed' | 'failed' | 'notRun';

/** `GET /supportEvalSets/:evalSet`. */
export interface EvalSetDetail extends EvalSetInfo {
  readonly shared: Readonly<Record<string, unknown>>;
  readonly recentRuns: readonly EvalRunSummary[];
  readonly items: readonly {
    readonly id: string;
    readonly input: Readonly<Record<string, unknown>>;
    readonly expect: Readonly<Record<string, unknown>>;
    /** In `recentRuns`' order; null where that evaluation did not have the case. */
    readonly results: readonly (EvalCaseState | null)[];
  }[];
}

export type EvalJobState = 'queued' | 'running' | 'cancelling' | 'interrupted';

/** An evaluation started on this page, queued or running (`GET /supportEvalJobs`). */
export interface EvalJob {
  readonly evalSet: string;
  readonly id: string;
  readonly batchId: string;
  readonly model: string;
  readonly runs: number;
  readonly startedBy: { readonly id: string; readonly name: string } | null;
  readonly createdAt: string;
  readonly startedAt: string | null;
  readonly done: number;
  readonly total: number;
  readonly state: EvalJobState;
}

/**
 * The ground of every tag on the evaluation pages (an identifier, a tag a set may propose, a word a case expects): a
 * translucent darkening of whatever is under it, so it reads the same on a white row and on the grey ground of a
 * set's or an evaluation's facts, where the muted grey vanished and a white one with an edge stood out.
 */
export const TAG_GROUND =
  'rounded bg-foreground/8 px-1.5 py-0.5 font-mono text-xs';

/**
 * A skill's version or an eval set's hash, drawn as a tag wherever a set's facts or a row of its evaluations names
 * one: an identifier to match against another, not a word to read. As the words of a case's expectations are drawn.
 * The one an evaluation started now would use is in the primary tint (`LATEST_IDENTIFIER_TAG`), so a row on an older
 * skill or set is told from one on the current at a glance; `agentEvals.latest` is its tooltip.
 */
export const IDENTIFIER_TAG = `${TAG_GROUND} whitespace-nowrap`;
export const LATEST_IDENTIFIER_TAG =
  'rounded bg-primary/8 px-1.5 py-0.5 font-mono text-xs whitespace-nowrap text-primary';

/** How often the page reads what is under way, only while something is. */
export const JOBS_POLL_MS = 3000;

/** Whether this person may start and cancel evaluations: the Agent settings' `evaluate`, as the server checks. */
export function useCanEvaluate(): boolean {
  return useCan({
    resource: { type: 'settings', id: 'support.agent' },
    action: 'evaluate',
  }).can;
}

/**
 * The evaluations under way, read again every few seconds while there are any. `onSettled` is told when one leaves the
 * list, which is when its result is among the evaluations.
 */
export function useEvalJobs(onSettled?: () => void) {
  const request = useListData<{ data: EvalJob[] }>('supportEvalJobs', true);
  const jobs = request.data?.data ?? [];
  const active = jobs.some((job) => job.state !== 'interrupted');
  const { reload } = request;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(reload, JOBS_POLL_MS);
    return () => clearInterval(timer);
  }, [active, reload]);
  // After a start or a cancel, the results are read once what is under way has been read: read together, the results
  // may be read before an evaluation ends and what is under way after, and the page would never see it.
  const settleRef = useRef(false);
  const reloadThenSettle = useCallback(() => {
    settleRef.current = true;
    reload();
  }, [reload]);
  useEffect(() => {
    if (!settleRef.current || request.loading) return;
    settleRef.current = false;
    onSettled?.();
  }, [request.loading, onSettled]);
  const ids = jobs.map((job) => job.id).join();
  const previousRef = useRef('');
  useEffect(() => {
    const before = previousRef.current.split(',').filter(Boolean);
    previousRef.current = ids;
    if (before.some((id) => !ids.split(',').includes(id))) onSettled?.();
  }, [ids, onSettled]);
  return { jobs, reload, reloadThenSettle, error: request.error };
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
      : /^v\d+(\+|$)/u.test(version)
        ? t('agentRuns.skillVersion', {
            version: version.split('+')[0]!.slice(1),
          })
        : t('agentRuns.skillShipped');
}

/** A skill version as written (`v6`), the label beside it saying it is a skill's; one shipped without a number says so. */
export function useVersionLabel(): (version: string | null) => string {
  const { t } = useTranslation();
  const one = (part: string) =>
    /^v\d+$/u.test(part) ? part : t('agentEvals.versionShipped');
  // A skill evaluated with those read after it records each version, joined by `+` (`v8+v3`).
  return (version) =>
    !version ? '—' : version.split('+').map(one).join(' + ');
}

/** Where an evaluation ran, and who started it when that was this page. */
export function useEnvironmentLabel(): (
  run: Pick<EvalRunSummary, 'environment' | 'startedBy'>,
) => string {
  const { t } = useTranslation();
  return (run) =>
    run.environment === 'page'
      ? t('agentEvals.environmentPage', { name: run.startedBy?.name ?? '—' })
      : run.environment;
}
