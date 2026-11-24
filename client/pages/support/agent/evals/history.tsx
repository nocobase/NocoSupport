import { usePageBreadcrumb } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { type ReactElement, useState } from 'react';
import {
  Link,
  Outlet,
  useOutletContext,
  useParams,
  useResolvedPath,
} from 'react-router';

import { BackButton } from '#components/back-button';
import { DataTablePagination } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../../load-error.js';
import { settingsPage } from '../../settings-layout.js';
import { DetailSkeleton } from '../../skeletons.js';
import type { EvalsOutletContext } from './index.js';
import { EvalRunsTable } from './runs-table.js';
import type { EvalRunSummary } from './types.js';

const PAGE_SIZES = [20, 50, 100] as const;

/**
 * Route `/agent-evals/sets/:evalSet/history`: every evaluation of one eval set, covering the list, a page at a time.
 * The set's card keeps to its latest few (`GET /supportEvalRuns`); the rest are read here
 * (`GET /supportEvalSets/:evalSet/runs`), so the Evaluations page reads the same however many there are.
 */
export default function EvalSetHistoryPage(): ReactElement {
  const { t } = useTranslation();
  const { evalSet = '' } = useParams();
  const list = useResolvedPath('../../..', { relative: 'path' }).pathname;
  usePageBreadcrumb([
    { label: t('agentEvals.title'), to: list },
    { label: t('agentEvals.history.title', { skill: evalSet }) },
  ]);
  return (
    <>
      <RouteChildPage>
        <EvalSetHistoryView evalSet={evalSet} backTo={list} />
      </RouteChildPage>
      <Outlet />
    </>
  );
}

/** A set's history as its page shows it, on the page or in the drawer, where the drawer's close takes Back's place. */
export function EvalSetHistoryView({
  evalSet,
  className,
  backTo,
}: {
  readonly evalSet: string;
  /** The container's classes in a drawer. */
  readonly className?: string;
  /** Where Back leads when the history cannot be read, on its own page. */
  readonly backTo?: string;
}): ReactElement {
  const { t } = useTranslation();
  // The set as an evaluation started now would run it, from the page behind: which rows are on the current skill and
  // set. A set this version no longer ships has none.
  const { sets } = useOutletContext<EvalsOutletContext>();
  const info = sets.find((set) => set.evalSet === evalSet) ?? null;
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const request = useListData<{
    data: EvalRunSummary[];
    meta: { page: number; pageSize: number; total: number };
  }>(
    `supportEvalSets/${encodeURIComponent(evalSet)}/runs?page=${pagination.pageIndex + 1}&pageSize=${pagination.pageSize}`,
    true,
  );
  const runs = request.data?.data;
  const total = request.data?.meta.total ?? 0;
  // No table instance draws the rows: this one only drives the pages below them.
  // eslint-disable-next-line react-hooks/incompatible-library
  const pager = useReactTable<EvalRunSummary>({
    data: runs ?? [],
    columns: [],
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    autoResetPageIndex: false,
    rowCount: total,
    state: { pagination },
    onPaginationChange: setPagination,
  });
  return (
    <PageContainer className={className ?? settingsPage}>
      <PageHeader
        // Back on its own page; in a drawer, which closes, none.
        back={backTo ? <BackButton to={backTo} /> : undefined}
        title={t('agentEvals.history.title', { skill: evalSet })}
        description={
          runs ? t('agentEvals.history.count', { count: total }) : undefined
        }
      />
      {request.error && !runs ? (
        <LoadError
          error={request.error}
          onRetry={request.reload}
          notFoundAction={
            backTo ? (
              <Button
                variant='outline'
                size='sm'
                nativeButton={false}
                render={<Link replace to={backTo} />}
              >
                {t('navigation.back')}
              </Button>
            ) : undefined
          }
        />
      ) : !runs ? (
        <DetailSkeleton />
      ) : runs.length ? (
        <div className='flex flex-col gap-3 text-sm'>
          <EvalRunsTable runs={runs} info={info} />
          <DataTablePagination
            table={pager}
            pageSizeOptions={PAGE_SIZES}
            showSelectedCount={false}
            disabled={request.loading}
          />
        </div>
      ) : (
        <p className='text-sm text-muted-foreground'>
          {t('agentEvals.notEvaluated')}
        </p>
      )}
    </PageContainer>
  );
}
