import { useTranslation } from '@nocobase/i18n/client';

import { useListData } from '#hooks/use-list-data';

import { useTicketFormat } from '../../tickets/format.js';
import type { EvalRunDetail } from './types.js';

export interface EvalRunRequest {
  readonly request: ReturnType<typeof useListData<{ data: EvalRunDetail }>>;
  /** Its name, by the skill its set evaluates (as the set's card is headed) and when it started, once loaded. */
  readonly title: string;
}

/** One evaluation (`GET /supportEvalRuns/:runId`), read once for the page or the drawer and what names it. */
export function useEvalRun(runId: string): EvalRunRequest {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const request = useListData<{ data: EvalRunDetail }>(
    `supportEvalRuns/${encodeURIComponent(runId)}`,
  );
  const run = request.data?.data;
  const title = run
    ? t('agentEvals.detailTitle', {
        // A set is named for its skill: its name is the skill's slug.
        skill: run.evalSet,
        time: format.dateTime(run.startedAt),
      })
    : t('agentEvals.detail');
  return { request, title };
}
