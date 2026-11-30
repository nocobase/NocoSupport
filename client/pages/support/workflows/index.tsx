import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useOutlet } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';

import WorkflowDefinitions from './definitions.js';

/**
 * Route `/settings/workflows`: Workflow management, one page listing every workflow; a workflow's own page shows its
 * diagram, its parameters and its executions, and replaces the list. It had Definitions and Executions tabs until
 * 2026-11-30, when the user asked for one page (.agents/rules/workflows.md); their addresses redirect
 * (`legacy.tsx`).
 */
export default function WorkflowsPage(): ReactElement {
  const { t } = useTranslation();
  const child = useOutlet();
  return (
    <PageContainer>
      {child ?? (
        <>
          <PageHeader
            title={t('workflows.title')}
            description={t('workflows.description')}
          />
          <WorkflowDefinitions />
        </>
      )}
    </PageContainer>
  );
}
