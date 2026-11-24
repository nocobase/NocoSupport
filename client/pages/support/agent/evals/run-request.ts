import { useTranslation } from '@nocobase/i18n/client';

import { useListData } from '#hooks/use-list-data';

import { useTicketFormat } from '../../tickets/format.js';
import { useEvalSetName, type EvalRunDetail } from './types.js';

export interface EvalRunRequest {
  readonly request: ReturnType<typeof useListData<{ data: EvalRunDetail }>>;
  /** Its name, by its set and when it started, once it has loaded. */
  readonly title: string;
}

/** One evaluation (`GET /supportEvalRuns/:runId`), read once for the page or the drawer and what names it. */
export function useEvalRun(runId: string): EvalRunRequest {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const setName = useEvalSetName();
  const request = useListData<{ data: EvalRunDetail }>(
    `supportEvalRuns/${encodeURIComponent(runId)}`,
  );
  const run = request.data?.data;
  const title = run
    ? t('agentEvals.detailTitle', {
        set: setName(run.evalSet),
        time: format.dateTime(run.startedAt),
      })
    : t('agentEvals.detail');
  return { request, title };
}
